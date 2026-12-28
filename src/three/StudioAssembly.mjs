// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbAssemblyGeometryBuilder,
    PcbAssemblyGeometryBuildProgress,
    PcbAssemblyGltfWriter,
    PcbAssemblyMeshUtils,
    PcbAssemblyModelMeshLoader,
    PcbAssemblyStepWriter,
    PcbScene3dStepLoader
} from 'pcb-scene3d-viewer/scene3d'
import { StudioAppearance } from './StudioAppearance.mjs'
import { AssemblyBadges } from './AssemblyBadges.mjs'
import { AssemblyHighlights } from './AssemblyHighlights.mjs'

/** Writes physical assemblies from the same prepared scene that drives the 3D tab. */
export class StudioAssembly {
    /**
     * @param {{description: object, style: object, annotations?: object, format: 'step'|'glb', name: string, preset?: string, onProgress?: (percent: number) => void}} options
     * @returns {Promise<{bytes: Uint8Array, contentType: string, diagnostics: object[], meshCount: number}>}
     */
    static async create({
        description,
        style,
        annotations,
        format,
        name,
        preset,
        onProgress
    }) {
        if (format !== 'step' && format !== 'glb')
            throw new Error('Unsupported assembly format.')
        if (!description?.board) throw new Error('Missing PCB scene.')

        onProgress?.(0)
        const { meshes, diagnostics } = await StudioAssembly.#build(
            description,
            style,
            format,
            onProgress
        )
        if (!meshes.length) throw new Error('No geometry to export.')

        const isGlb = format === 'glb'
        const assembly = {
            name: PcbAssemblyMeshUtils.safeName(name) || 'pcb-assembly',
            meshes
        }
        if (annotations && style.exportAnnotations !== false) {
            const marked = AssemblyHighlights.apply(
                description,
                annotations,
                assembly.meshes
            )
            assembly.meshes = marked.concat(
                AssemblyBadges.build(description, annotations, marked)
            )
        }
        onProgress?.(80)
        const bytes = isGlb
            ? PcbAssemblyGltfWriter.write({
                  ...assembly,
                  format,
                  includeSceneMetadata: true,
                  sceneCameraPreset: preset
              })
            : new TextEncoder().encode(
                  PcbAssemblyStepWriter.write({
                      ...assembly,
                      producer: 'PCB Styler'
                  })
              )

        onProgress?.(100)
        return {
            bytes,
            contentType: isGlb ? 'model/gltf-binary' : 'model/step',
            diagnostics,
            meshCount: assembly.meshes.length
        }
    }

    /** Read embedded model data inside the export worker, with no external model requests. */
    static async #build(scene, style, format, onProgress) {
        const { components } = style
        const loader = new PcbAssemblyModelMeshLoader({
            allowNetworkModelFetch: false,
            stepLoader: new PcbScene3dStepLoader({
                stepWorkerFactory: null,
                importerLoader: () => import('trislate')
            })
        })
        try {
            return await PcbAssemblyGeometryBuilder.build(scene, {
                includeComponents: components,
                boardColors: StudioAppearance.palette(style),
                separateBoardEdges: format === 'glb',
                separateCopperSurfaces: format === 'glb',
                renderFallbackBodies: true,
                modelMeshLoader: (placement) => loader.loadPlacement(placement),
                progress:
                    onProgress &&
                    PcbAssemblyGeometryBuildProgress.create(
                        scene,
                        ({ value }) => onProgress(value),
                        {
                            startValue: 1,
                            endValue: 75,
                            includeComponents: components
                        }
                    )
            })
        } finally {
            loader.dispose()
        }
    }
}
