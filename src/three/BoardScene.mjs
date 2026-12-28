// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { PcbScene3dModelMaterialFiles } from 'pcb-scene3d-viewer/scene3d'
import { PcbScene3dScenePreparator as AltiumScene } from 'altium-toolkit/extensions'
import {
    KicadParser,
    PcbScene3dScenePreparator as KicadScene
} from 'kicad-toolkit/extensions'

const milPerMm = 1000 / 25.4

/** Converts the editor's parsed board to the viewer's native scene in mils. */
export class BoardScene {
    /**
     * Reuse the board that drives the 2D view. Altium's document contains its
     * embedded models. KiCad's local model paths must never become fetch URLs.
     * @param {{board: object, sourceFormat: string, sourceFileName?: string, modelAssets?: {name: string, bytes: Uint8Array}[]}} snapshot
     * @returns {Promise<object>}
     */
    static async create({
        board,
        sourceFormat,
        sourceFileName,
        modelAssets = []
    }) {
        const sessionAssets = modelAssets.map(({ name, bytes }) => {
            const extension = name.split('.').pop().toLowerCase()
            return {
                name: name.split('/').pop(),
                relativePath: name,
                format: { stp: 'step', vrml: 'wrl' }[extension] || extension,
                origin: 'session',
                file: new Blob([bytes])
            }
        })
        if (sourceFormat === 'altium' && board?.pcb) {
            return PcbScene3dModelMaterialFiles.attach(
                await AltiumScene.prepare(board, { sessionAssets }),
                sessionAssets
            )
        }
        if (sourceFormat !== 'kicad' || !board) {
            throw new Error('Expected a KiCad or Altium board.')
        }

        const document = KicadParser.wrapBoard(board, sourceFileName)
        const thickness = board.general?.thickness
        const scene = await KicadScene.prepare(document, {
            sessionAssets,
            boardThicknessMil: thickness > 0 ? thickness * milPerMm : undefined
        })
        BoardScene.#fitBodies(scene, board.footprints)
        return PcbScene3dModelMaterialFiles.attach(scene, sessionAssets)
    }

    /**
     * Fit fallback bodies to the fabrication drawings. In particular a header
     * is often anchored at its first pin, far away from its physical centre.
     * Leave duplicate references alone to avoid confusing unrelated footprints.
     * @param {object} scene
     * @param {object[]} footprints
     */
    static #fitBodies(scene, footprints = []) {
        const byReference = new Map()
        for (const footprint of footprints) {
            const key = footprint.reference
            byReference.set(key, byReference.has(key) ? null : footprint)
        }
        // Older KiCad projects use DNF/DNP in the value instead of a flag.
        const omitted = new Set()
        for (const part of scene.components) {
            const footprint = byReference.get(part.designator)
            if (!footprint) continue
            if (
                footprint.doNotPopulate ||
                /^(DNF|DNP)$/i.test(footprint.value?.trim())
            ) {
                omitted.add(part.designator)
                part.externalModel = null
                part.renderFallbackBody = false
                continue
            }
            if (part.externalModel) continue
            if (!footprint.pads?.length) {
                part.renderFallbackBody = false
                continue
            }
            const bounds = BoardScene.#fabBounds(footprint)
            if (!bounds) continue
            const { x, y, width, depth } = bounds
            const body = part.body
            body.sizeMil = { ...body.sizeMil, width, depth }
            part.positionMil.x += x
            part.positionMil.y += y
            // Selection markers use board-space coordinates, also Y up.
            part.boardPositionMil.x = scene.board.centerX + part.positionMil.x
            part.boardPositionMil.y = scene.board.centerY + part.positionMil.y
            if (body.family === 'chip' && footprint.pads.length === 2) {
                body.footprintModel = { style: 'passive-chip' }
            }
            const header = BoardScene.#pinHeader(footprint, bounds)
            if (header) {
                body.family = 'header'
                body.footprintModel = header
                // Keep the procedural pins visible above the insulating strip.
                body.sizeMil.height = header.pinPitchMil * 0.45
                const lift =
                    (scene.board.thicknessMil + body.sizeMil.height) / 2
                part.positionMil.z = part.mountSide === 'bottom' ? -lift : lift
            }
        }
        if (omitted.size)
            scene.externalPlacements = scene.externalPlacements.filter(
                (part) => !omitted.has(part.designator)
            )
    }

    /**
     * Project KiCad's absolute drawing coordinates onto the package axes.
     * Return the size in those axes and the centre offset in scene axes (Y up).
     * @param {object} footprint
     * @returns {{x:number,y:number,width:number,depth:number}|null}
     */
    static #fabBounds(footprint) {
        const layer = footprint.side === 'back' ? 'B.Fab' : 'F.Fab'
        const angle = (footprint.rotation * Math.PI) / 180
        const cos = Math.cos(angle)
        const sin = Math.sin(angle)
        let left = Infinity
        let right = -Infinity
        let bottom = Infinity
        let top = -Infinity
        for (const drawing of footprint.drawings || []) {
            if (drawing.layer !== layer) continue
            const points =
                drawing.type === 'line'
                    ? [drawing.start, drawing.end]
                    : drawing.points || []
            for (const point of points) {
                const dx = (point.x - footprint.x) * milPerMm
                const dy = (footprint.y - point.y) * milPerMm
                const x = dx * cos + dy * sin
                const y = dy * cos - dx * sin
                left = Math.min(left, x)
                right = Math.max(right, x)
                bottom = Math.min(bottom, y)
                top = Math.max(top, y)
            }
        }
        if (!(right - left > 1 && top - bottom > 1)) return null
        const x = (left + right) / 2
        const y = (bottom + top) / 2
        return {
            x: x * cos - y * sin,
            y: x * sin + y * cos,
            width: right - left,
            depth: top - bottom
        }
    }

    /**
     * Supply the viewer with the grid of a standard vertical KiCad pin header.
     * Only use pitches and row counts supported by its procedural pin generator.
     * @param {object} footprint
     * @param {{width:number, depth:number}} bounds
     * @returns {object|null}
     */
    static #pinHeader(footprint, bounds) {
        const grid =
            /PinHeader_([12])x(\d{1,3})_P(\d+(?:\.\d+)?)mm_Vertical$/iu.exec(
                footprint.libraryName
            )
        if (!grid) return null
        const rowCount = Number(grid[1])
        const pinCount = rowCount * Number(grid[2])
        const pinPitchMil = Number(grid[3]) * milPerMm
        if (
            pinCount !== footprint.pads.length ||
            pinCount > 160 ||
            pinPitchMil < 40 ||
            rowCount * pinPitchMil > bounds.width + 1 ||
            Number(grid[2]) * pinPitchMil > bounds.depth + 1 ||
            !footprint.pads.every((pad) => pad.drill > 0)
        ) {
            return null
        }
        return { style: 'pin-header', rowCount, pinCount, pinPitchMil }
    }
}
