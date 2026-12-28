// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbScene3dCircuitJsonAdapter,
    PcbScene3dModelMaterialFiles
} from 'pcb-scene3d-viewer/scene3d'
import { PcbScene3dScenePreparator as AltiumScene } from 'altium-toolkit/extensions'
import { CircuitJsonModelAdapter, KicadParser } from 'kicad-toolkit/extensions'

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

        // Use the same KiCad projection as ECAD Forge. Paste apertures are
        // separate from copper, and the board already holds the parsed data.
        const document = CircuitJsonModelAdapter.fromRendererModel(
            KicadParser.wrapBoard(board, sourceFileName)
        )
        const scene = PcbScene3dCircuitJsonAdapter.build(document, {
            sessionAssets,
            // Only project files can supply a model in the offline editor.
            modelUrlResolver: () => ({})
        })
        scene.externalPlacements = scene.externalPlacements.filter(
            (placement) => placement.externalModel?.file
        )
        for (const component of scene.components) {
            if (!component.externalModel?.file) component.externalModel = null
        }
        return PcbScene3dModelMaterialFiles.attach(scene, sessionAssets)
    }
}
