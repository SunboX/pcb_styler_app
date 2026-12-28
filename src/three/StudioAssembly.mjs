// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbAssemblyColor,
    PcbAssemblyGeometryBuilder,
    PcbAssemblyGeometryBuildProgress,
    PcbAssemblyGltfWriter,
    PcbAssemblyMeshUtils,
    PcbAssemblyModelMeshLoader,
    PcbAssemblyStepWriter,
    PcbScene3dStepLoader
} from 'pcb-scene3d-viewer/scene3d'
import { AssemblyBadges } from './AssemblyBadges.mjs'
import { AssemblyHighlights } from './AssemblyHighlights.mjs'

/** Writes physical assemblies from the same prepared scene that drives the 3D tab. */
export class StudioAssembly {
    /**
     * Distance in mil between copper surfaces of different colors in a GLB file.
     * Six micrometers are too little to see, but enough for the depth buffers
     * of common viewers, whose near and far planes lie far apart.
     */
    static #SURFACE_STEP = 0.25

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
        const scene = StudioAssembly.#visibleScene(
            description,
            style.components
        )
        const { meshes, diagnostics } = await StudioAssembly.#build(
            scene,
            style.components,
            onProgress
        )
        if (!meshes.length) throw new Error('No geometry to export.')

        const isGlb = format === 'glb'
        const colored = StudioAssembly.#colorMeshes(meshes, style, format)
        const assembly = {
            name: PcbAssemblyMeshUtils.safeName(name) || 'pcb-assembly',
            // CAD programs measure a STEP file, so its dimensions stay exact.
            meshes: isGlb
                ? colored.map((mesh) => StudioAssembly.#separateSurface(mesh))
                : colored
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
            : StudioAssembly.#step(assembly)

        onProgress?.(100)
        return {
            bytes,
            contentType: isGlb ? 'model/gltf-binary' : 'model/step',
            diagnostics,
            meshCount: assembly.meshes.length
        }
    }

    /** Omitted KiCad parts require neither a fallback model nor a missing-file warning. */
    static #visibleScene(description, components) {
        if (components) {
            if (description.sourceFormat !== 'kicad') return description
            return {
                ...description,
                components: description.components?.filter(
                    (part) =>
                        part.externalModel || part.renderFallbackBody !== false
                )
            }
        }
        // The geometry builder always emits file-defined solids. Hide them
        // together with model placements and generated bodies on a bare board.
        return {
            ...description,
            components: [],
            externalPlacements: [],
            staticBodyPlacements: []
        }
    }

    /** Read embedded model data inside the export worker, with no external model requests. */
    static async #build(scene, components, onProgress) {
        const loader = new PcbAssemblyModelMeshLoader({
            allowNetworkModelFetch: false,
            stepLoader: new PcbScene3dStepLoader({
                stepWorkerFactory: null,
                importerLoader: () => import('trislate')
            })
        })
        try {
            return await PcbAssemblyGeometryBuilder.build(scene, {
                includeModels: components,
                renderFallbackBodies: components,
                modelMeshLoader: (placement) => loader.loadPlacement(placement),
                progress:
                    onProgress &&
                    PcbAssemblyGeometryBuildProgress.create(
                        scene,
                        ({ value }) => onProgress(value),
                        { startValue: 1, endValue: 75 }
                    )
            })
        } finally {
            loader.dispose()
        }
    }

    /** Match covered tracks and pours on each face. Pads, legends and parts keep their finishes. */
    static #colorMeshes(meshes, style, format) {
        const front = StudioAssembly.#palette(style)
        const back = style.back
            ? StudioAssembly.#palette({ ...style, ...style.back })
            : front
        return meshes.flatMap((mesh) => {
            if (/^board(?:-\d+)?$/u.test(mesh.name)) {
                if (format === 'glb')
                    return StudioAssembly.#boardFaces(mesh, front)
                // Keep the entire drilled board as one closed STEP body.
                return { ...mesh, color: front.surface }
            }
            const copper = /^copper-(top|bottom)-(track|arc|fill)-/u.exec(
                mesh.name
            )
            if (!copper) return mesh
            const face = copper[1] === 'bottom' ? back : front
            return {
                ...mesh,
                color: copper[2] === 'fill' ? face.fills : face.tracks
            }
        })
    }

    /**
     * Keep surfaces of different colors apart. All copper of a board has one
     * height, and the wall of a plated hole coincides with the one in the board.
     * Viewers would show jagged pieces of both colors there. From the inside
     * out, the order is pours, tracks with texts, and pads, as in 2D.
     * @param {{name: string, vertices: number[][]}} mesh Mesh in mils. The middle of the board lies at zero height.
     * @returns {object} The mesh itself, or a copy with moved vertices.
     */
    static #separateSurface(mesh) {
        const [, copper, pad, via] =
            /^(?:(copper-(?:top|bottom)-(?:track|arc|text))|(pad)|(via))-/u.exec(
                mesh.name
            ) || []
        if (via) return StudioAssembly.#insetWalls(mesh)
        if (!copper && !pad) return mesh

        const rise = StudioAssembly.#SURFACE_STEP * (pad ? 2 : 1)
        const outside = mesh.vertices.reduce(
            (height, [, , z]) => Math.max(height, Math.abs(z)),
            0
        )
        return {
            ...mesh,
            vertices: mesh.vertices.map(([x, y, z]) => [
                x,
                y,
                Math.abs(z) === outside ? z + Math.sign(z) * rise : z
            ])
        }
    }

    /** Move the plating towards the axis of its hole, in front of the drilled wall. */
    static #insetWalls(mesh) {
        const [centerX, centerY] = [0, 1].map((axis) => {
            let low = Infinity
            let high = -Infinity
            for (const vertex of mesh.vertices) {
                low = Math.min(low, vertex[axis])
                high = Math.max(high, vertex[axis])
            }
            return (low + high) / 2
        })
        return {
            ...mesh,
            vertices: mesh.vertices.map(([x, y, z]) => {
                const radius = Math.hypot(x - centerX, y - centerY)
                const scale =
                    1 - StudioAssembly.#SURFACE_STEP / Math.max(radius, 1)
                return [
                    centerX + (x - centerX) * scale,
                    centerY + (y - centerY) * scale,
                    z
                ]
            })
        }
    }

    /** GLB allows separate wall and face materials without changing any vertex or adding solids. */
    static #boardFaces(mesh, palette) {
        const walls = []
        const planes = []
        for (const face of mesh.faces) {
            const z = mesh.vertices[face[0]][2]
            if (face.every((i) => mesh.vertices[i][2] === z)) planes.push(face)
            else walls.push(face)
        }
        return [
            { ...mesh, color: palette.surface, faces: planes },
            {
                ...mesh,
                name: mesh.name + '-edge',
                color: palette.edge,
                faces: walls
            }
        ]
    }

    /** The assembly writers expect linear sRGB, the color pickers supply display hex. */
    static #palette(style) {
        const colors = {}
        for (const key of ['surface', 'edge', 'tracks', 'fills']) {
            const hex = style[key]
            colors[key] = PcbAssemblyColor.fromDisplay(
                [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
            )
        }
        return colors
    }

    /** Identify this app in the writer's fixed producer header, leaving the STEP entities alone. */
    static #step(assembly) {
        const text = PcbAssemblyStepWriter.write(assembly)
        const start = text.indexOf('\nDATA;')
        const header = text
            .slice(0, start)
            .replace(
                'ECAD Forge PCB assembly export',
                'PCB Styler assembly export'
            )
            .replaceAll('ECAD Forge', 'PCB Styler')
        return new TextEncoder().encode(header + text.slice(start))
    }
}
