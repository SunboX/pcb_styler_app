// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbAssemblyColor,
    PcbAssemblyGeometryBuilder,
    PcbAssemblyMeshUtils,
    PcbScene3dRuntime
} from 'pcb-scene3d-viewer/scene3d'
import { ComponentHighlight } from '../ui/ComponentHighlight.mjs'
import { StudioFootprints } from './StudioFootprints.mjs'

/** Preserve selected parts in STEP and GLB without sending a second copy of the parsed PCB. */
export class AssemblyHighlights {
    /** Resolve 2D project IDs once on the main thread. A transient hover is never exported. */
    static selection(description, snapshot) {
        const { selected } = ComponentHighlight.resolve(snapshot)
        if (!selected.size || !snapshot.board || !description?.components)
            return []
        const footprints = new StudioFootprints(description, snapshot.board)
        const parts = new Set()
        for (const [id, part] of footprints.components) {
            if (selected.has(id)) parts.add(part)
        }
        return description.components.flatMap((part, index) =>
            parts.has(part) ? [index] : []
        )
    }

    /** Color every model piece, including procedural leads and file-defined solids. */
    static apply(description, annotations, meshes) {
        if (!annotations?.selection?.length) return meshes
        const { color } = ComponentHighlight.resolve(annotations)
        const rgb = PcbAssemblyColor.fromDisplay(
            [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16) / 255)
        )
        const parts = description.components || []
        const selected = new Set(
            annotations.selection.map((i) => parts[i]).filter(Boolean)
        )
        const missing = new Set(selected)
        const componentOf =
            PcbAssemblyGeometryBuilder.componentResolver(description)
        const { y } = PcbScene3dRuntime.resolveViewScale('top', description)
        const result = meshes.map((mesh) => {
            const owner = componentOf(mesh)
            if (!selected.has(owner)) return mesh
            missing.delete(owner)
            // glTF and STEP both multiply vertex colors by the base color.
            return { ...mesh, color: rgb, vertexColors: null }
        })
        if (!missing.size) return result
        const pads = StudioFootprints.padIndex(description)
        for (const part of missing) {
            const ring = AssemblyHighlights.#outline(
                description,
                part,
                rgb,
                y,
                pads.get(part)
            )
            if (ring) result.push(ring)
        }
        return result
    }

    /** A thin closed outline keeps an unfitted or hidden footprint visible on its own board face. */
    static #outline(description, part, color, ySign, pads) {
        const marker = StudioFootprints.marker(description, part, pads)
        if (!marker) return null
        const { min, max } = StudioFootprints.bounds(marker)
        StudioFootprints.disposeMarker(marker)
        const name =
            'highlight-' + PcbAssemblyMeshUtils.safeName(part.designator)
        /** Center the four-mil-wide band on the live selection line. */
        const loop = (pad) => [
            [min.x - pad, (min.y - pad) * ySign],
            [max.x + pad, (min.y - pad) * ySign],
            [max.x + pad, (max.y + pad) * ySign],
            [min.x - pad, (max.y + pad) * ySign]
        ]
        return PcbAssemblyMeshUtils.prismWithHoles(
            name,
            loop(2),
            [loop(-2)],
            min.z,
            1,
            color
        )
    }
}
