// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as THREE from 'three'
import {
    PcbScene3dDetailCoordinateNormalizer,
    PcbScene3dSelectionMarkerFactory
} from 'pcb-scene3d-viewer/scene3d'
import { componentFootprintId } from '../ui/AltiumComponentOwnership.mjs'

/** Relate the renderer's model roots and bare footprints to the IDs in the SVG and project. */
export class StudioFootprints {
    #byKey = new Map()
    #byId = new Map()

    /** Prefer the original footprint index. A measured package center can be far from its anchor. */
    constructor(description, board) {
        const { centerX, centerY } = description.board
        const byReference = new Map()
        const byIndex = new Map()
        const altium = board.pcb?.components
        const footprints = altium || board.footprints || []
        footprints.forEach((source, index) => {
            const id = altium ? componentFootprintId(source, index) : source.id
            if (!id) return
            const key = String(
                (altium
                    ? source.componentKey || source.designator
                    : source.reference) || ''
            ).trim()
            const entries = byReference.get(key) || []
            const entry = {
                id,
                x: altium ? source.x - centerX : source.x / 0.0254 - centerX,
                y: altium
                    ? source.y - centerY
                    : (description.yAxis === 'down' ? 1 : -1) *
                      (source.y / 0.0254 - centerY)
            }
            byIndex.set(
                altium ? (source.componentIndex ?? index) : index,
                entry
            )
            entries.push(entry)
            byReference.set(key, entries)
        })
        for (const component of description.components) {
            const ref = String(component.designator || '').trim()
            const source =
                byIndex.get(component.componentIndex) ||
                StudioFootprints.#closest(
                    byReference.get(component.componentKey) ||
                        byReference.get(ref),
                    component.positionMil
                )
            if (!source) continue
            const key = String(
                component.componentKey || ref || 'component'
            ).trim()
            const entries = this.#byKey.get(key) || []
            entries.push(source)
            this.#byKey.set(key, entries)
            this.#byId.set(source.id, component)
        }
        // A static solid may have a separate key but still belongs to the displayed owner.
        for (const item of description.staticBodyPlacements || []) {
            if (!item.selectionKey) continue
            const key = item.componentKey || item.designator
            const owner = this.#byKey.get(key)
            if (owner) this.#byKey.set(item.selectionKey, owner)
        }
    }

    /** Choose the correct pad origin for duplicate references without guessing on ties. */
    static #closest(entries, point) {
        if (!entries || entries.length === 1) return entries?.[0]
        if (!point) return
        let closest
        let distance = Infinity
        for (const entry of entries) {
            const delta = Math.hypot(entry.x - point.x, entry.y - point.y)
            if (delta < distance) {
                closest = entry
                distance = delta
            } else if (delta === distance && entry.id !== closest?.id) {
                closest = undefined
            }
        }
        return closest
    }

    /** Find the 2D ID of a static body, procedural package or individual piece of a STEP model. */
    owner(root) {
        const selection = root.userData.scene3dSelection
        const entries =
            this.#byKey.get(selection.designator) ||
            this.#byKey.get(selection.displayDesignator)
        return StudioFootprints.#closest(entries, root.position)?.id || ''
    }

    /** Share pad ownership with the viewer and assembly overlays. */
    static padIndex(description) {
        return PcbScene3dSelectionMarkerFactory.indexPads(description)
    }

    /** Hidden components have an outline at the board surface. */
    static marker(description, component, pads = []) {
        return PcbScene3dSelectionMarkerFactory.build(
            THREE,
            description,
            component,
            PcbScene3dDetailCoordinateNormalizer.create(description),
            { boardSurface: true, pads }
        )
    }

    /** Derive pick and export extents from the same four vertices the viewer displays. */
    static bounds(marker) {
        const geometry = marker.children[0].geometry
        if (!geometry.boundingBox) geometry.computeBoundingBox()
        return geometry.boundingBox
    }

    /** Release the temporary line, whether attached to the live scene or used only for bounds. */
    static disposeMarker(marker) {
        marker.removeFromParent()
        marker.children[0].geometry.dispose()
        marker.children[0].material.dispose()
    }

    /** Component dimensions also exist when bodies are hidden or a component is unfitted. */
    get components() {
        return this.#byId.entries()
    }
}
