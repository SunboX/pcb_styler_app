// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbAssemblyColor,
    PcbAssemblyMeshUtils
} from 'pcb-scene3d-viewer/scene3d'
import { BadgeStyle } from '../ui/BadgeStyle.mjs'
import { RenderPalette } from '../ui/RenderPalette.mjs'
import { BadgeGlyphs } from './BadgeGlyphs.mjs'

const milPerMm = 1000 / 25.4

/** Turn editor badges into closed, individually named solids for both assembly writers. */
export class AssemblyBadges {
    /**
     * @param {object} description Prepared scene, with the board origin in mils.
     * @param {object} annotations Editor snapshot with badge coordinates in the source drawing units.
     * @param {object[]} meshes Existing assembly in the export frame, with +Y up.
     * @returns {object[]} Additional meshes only.
     */
    static build(description, annotations, meshes) {
        if (!annotations?.badges?.length) return []
        const style = BadgeStyle.normalize(annotations.badgeStyle)
        const fill = RenderPalette.normalizeColor(
            annotations.highlightColor,
            '#ff3b2b'
        )
        const format = annotations.sourceFormat || description.sourceFormat
        const options = {
            board: description.board,
            units: format === 'altium' ? 1 : milPerMm,
            scale: style.scale * milPerMm,
            ink: AssemblyBadges.#color(style.foregroundColor),
            fill: AssemblyBadges.#color(fill),
            bounds: meshes.map(AssemblyBadges.#bounds),
            glyphs: new Map()
        }
        return annotations.badges.flatMap((badge, index) =>
            AssemblyBadges.#solids(badge, index, options)
        )
    }

    /** Compute the clearance of each physical part only once per export. */
    static #bounds(mesh) {
        let left = Infinity,
            bottom = Infinity,
            low = Infinity
        let right = -Infinity,
            top = -Infinity,
            high = -Infinity
        for (const [x, y, z] of mesh.vertices) {
            left = Math.min(left, x)
            right = Math.max(right, x)
            bottom = Math.min(bottom, y)
            top = Math.max(top, y)
            low = Math.min(low, z)
            high = Math.max(high, z)
        }
        return { left, right, bottom, top, low, high }
    }

    /** Lift the badge above nearby parts only. A distant connector should not lift every label. */
    static #clearance({ board, bounds }, side, x, y, dx, dy) {
        let height = (board.thicknessMil || 0) / 2
        for (const part of bounds) {
            if (
                part.left > x + dx ||
                part.right < x - dx ||
                part.bottom > y + dy ||
                part.top < y - dy
            )
                continue
            height = Math.max(height, side > 0 ? part.high : -part.low)
        }
        return height + 0.1 * milPerMm
    }

    /** Match BadgeRenderer's 4.4 mm circle, variable-length pill and 0.12 mm outline. */
    static #solids(badge, index, options) {
        const { board, units, scale, ink, fill, glyphs } = options
        const text = String(badge.text ?? '')
        const side = badge.side === 'back' ? -1 : 1
        const name = 'badge-' + (index + 1) + (side < 0 ? '-back-' : '-front-')
        const width =
            text.length > 2 ? Math.max(4.4, text.length * 1.05 + 2.4) : 4.4
        const halfRun = width / 2 - 2.2
        const x = badge.x * units - board.centerX
        const y = board.centerY - badge.y * units
        const angle = (-(badge.rotation || 0) * Math.PI) / 180
        const cos = Math.cos(angle) * scale
        const sin = Math.sin(angle) * scale
        const level = AssemblyBadges.#clearance(
            options,
            side,
            x,
            y,
            halfRun * Math.abs(cos) + 2.26 * scale,
            halfRun * Math.abs(sin) + 2.26 * scale
        )
        // The back-side SVG mirrors the glyphs before rotating. Reverse X in
        // local space here too, so lettering is readable from below.
        const place = ([u, v]) => [
            x + side * u * cos - v * sin,
            y + side * u * sin + v * cos
        ]
        const plate = (radius) =>
            PcbAssemblyMeshUtils.capsulePoints(
                -halfRun,
                0,
                halfRun,
                0,
                radius,
                20
            ).map(place)
        const result = [
            PcbAssemblyMeshUtils.prism(
                name + 'outline',
                plate(2.26),
                side * (level + 0.05 * milPerMm),
                0.1 * milPerMm,
                ink
            ),
            PcbAssemblyMeshUtils.prism(
                name + 'fill',
                plate(2.14),
                side * (level + 0.12 * milPerMm),
                0.04 * milPerMm,
                fill
            )
        ]
        if (!text.trim()) return result
        const size = text.length === 1 ? 3.2 : text.length === 2 ? 2.6 : 1.8
        if (!glyphs.has(text))
            glyphs.set(text, BadgeGlyphs.outlines(text, size, width - 0.8))
        for (const [i, shape] of glyphs.get(text).entries()) {
            const glyph = PcbAssemblyMeshUtils.triangulatedPrism(
                name + 'text-' + (i + 1),
                shape.outer.map(place),
                shape.holes.map((loop) => loop.map(place)),
                side * (level + 0.16 * milPerMm),
                0.04 * milPerMm,
                ink
            )
            if (glyph) result.push(glyph)
        }
        return result
    }

    /** Assembly colors are linear sRGB. */
    static #color(hex) {
        return PcbAssemblyColor.fromDisplay(
            [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        )
    }
}
