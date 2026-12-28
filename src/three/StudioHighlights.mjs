// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import * as THREE from 'three'
import { ComponentHighlight } from '../ui/ComponentHighlight.mjs'
import { StudioFootprints } from './StudioFootprints.mjs'

/** Pick physical parts and highlight each independently of the viewer's single-selection tool. */
export class StudioHighlights {
    #raycaster = new THREE.Raycaster()
    #roots = []
    #boards = []
    #owners = new Map()
    #parts = new Map()
    #pads
    #active = new Map()
    #description
    #snapshot
    #targets = new Map()

    /** Index once, after all STEP placements and procedural bodies have arrived. */
    constructor(scene, description, snapshot) {
        this.#description = description
        this.#pads = StudioFootprints.padIndex(description)
        const footprints = new StudioFootprints(description, snapshot.board)
        for (const [id, component] of footprints.components) {
            this.#parts.set(id, { component, roots: [] })
        }
        scene.traverse((node) => {
            if (node.userData.scene3dBoardFaceMaterial) this.#boards.push(node)
            if (!node.userData.scene3dSelection) return
            const id = footprints.owner(node)
            if (!id) return
            this.#roots.push(node)
            this.#parts.get(id).roots.push(node)
            this.#owners.set(node, id)
        })
    }

    /** Hidden groups still take part in normal Three.js raycasts. */
    static #visible(node) {
        for (; node; node = node.parent) if (!node.visible) return false
        return true
    }

    /** Ignore hidden material slots of a compound mesh. */
    static #drawn({ object, face }) {
        if (!object.isMesh || !StudioHighlights.#visible(object)) return false
        const material = Array.isArray(object.material)
            ? object.material[face?.materialIndex || 0]
            : object.material
        return material?.visible !== false
    }

    /** Return the 2D footprint ID at a normalized device position, respecting board occlusion. */
    pick(camera, ndc) {
        const ray = this.#raycaster
        ray.setFromCamera(ndc, camera)
        ray.far = Infinity
        const hit = ray
            .intersectObjects(
                this.#roots.filter(StudioHighlights.#visible),
                true
            )
            .find(StudioHighlights.#drawn)
        ray.far = hit?.distance ?? Infinity
        const board = ray
            .intersectObjects(this.#boards, false)
            .find(StudioHighlights.#drawn)
        if (board) return this.#bareAt(board)
        for (let node = hit?.object; node; node = node.parent) {
            if (this.#owners.has(node)) return this.#owners.get(node)
        }
        return ''
    }

    /** When packages are off, make only the footprints on the visible board face selectable. */
    #bareAt(hit) {
        if (hit.face && Math.abs(hit.face.normal.z) < 0.5) return ''
        const point = hit.object.worldToLocal(hit.point.clone())
        const underside = point.z < 0
        let owner = ''
        let area = Infinity
        for (const [id, part] of this.#parts) {
            const { component, roots } = part
            if ((component.mountSide === 'bottom') !== underside) continue
            if (roots.some(StudioHighlights.#visible)) continue
            // A connector's origin can be its first pin. Pick the actual pad span.
            if (part.bounds === undefined) {
                const marker = StudioFootprints.marker(
                    this.#description,
                    component,
                    this.#pads.get(component)
                )
                part.bounds = marker ? StudioFootprints.bounds(marker) : null
                if (marker) StudioFootprints.disposeMarker(marker)
            }
            if (!part.bounds) continue
            const { min, max } = part.bounds
            if (
                point.x < min.x ||
                point.x > max.x ||
                point.y < min.y ||
                point.y > max.y
            )
                continue
            const size = (max.x - min.x) * (max.y - min.y)
            if (size >= area) continue
            area = size
            owner = id
        }
        return owner
    }

    /** Resolve the same selected and hover colors as the SVG only when annotations change. */
    #updateTargets(snapshot) {
        this.#snapshot = snapshot
        const state = ComponentHighlight.resolve(snapshot)
        this.#targets.clear()
        for (const id of [...state.selected, state.hovered]) {
            if (!this.#parts.has(id)) continue
            const target = ComponentHighlight.stateFor(id, state)
            if (target) this.#targets.set(id, target.color)
        }
        for (const id of this.#active.keys()) {
            if (!this.#targets.has(id)) this.#restore(id)
        }
    }

    /** Visibility can change independently of annotations when the user hides all components. */
    apply(snapshot) {
        if (this.#snapshot !== snapshot) this.#updateTargets(snapshot)
        for (const [id, color] of this.#targets) {
            const part = this.#parts.get(id)
            const bare = !part.roots.some(StudioHighlights.#visible)
            const current = this.#active.get(id)
            if (current?.color === color && current.bare === bare) continue
            if (current) this.#restore(id)
            const materials = new Map()
            const originals = new Map()
            const marker = bare ? this.#outline(part.component, color) : null
            if (!bare) {
                for (const root of part.roots) {
                    root.traverse((node) => {
                        if (!node.isMesh || !node.material) return
                        originals.set(node, node.material)
                        node.material = StudioHighlights.#tinted(
                            node.material,
                            color,
                            materials
                        )
                    })
                }
            }
            this.#active.set(id, { color, bare, materials, originals, marker })
        }
    }

    /** Reuse one temporary material per original within one part, preserving array slots. */
    static #tinted(material, color, materials) {
        if (Array.isArray(material)) {
            return material.map((slot) =>
                StudioHighlights.#tinted(slot, color, materials)
            )
        }
        if (!material) return material
        if (!materials.has(material)) {
            materials.set(material, StudioHighlights.#tint(material, color))
        }
        return materials.get(material)
    }

    /** Isolate shared STEP materials and tint both dark plastic and polished metal while retaining relief. */
    static #tint(material, color) {
        const tint = material.clone()
        tint.vertexColors = false
        tint.color?.set(color)
        if (tint.emissive) {
            tint.emissive.set(color)
            tint.emissiveIntensity = 0.36
            tint.metalness = 0.12
        }
        return tint
    }

    /** Use the renderer's own board-space marker for a selected footprint without a visible body. */
    #outline(component, color) {
        const face = this.#boards[0]
        if (!face) return null
        const marker = StudioFootprints.marker(
            this.#description,
            component,
            this.#pads.get(component)
        )
        if (marker) {
            marker.children[0].material.color.set(color)
            face.add(marker)
            marker.updateMatrixWorld(true)
        }
        return marker
    }

    /** Restore the original references, including material arrays and shared textures. */
    #restore(id) {
        const { materials, originals, marker } = this.#active.get(id)
        for (const [node, original] of originals) node.material = original
        for (const material of materials.values()) material.dispose()
        if (marker) StudioFootprints.disposeMarker(marker)
        this.#active.delete(id)
    }

    /** Release temporary materials and outlines before the runtime disposes original GPU assets. */
    dispose() {
        for (const id of this.#active.keys()) this.#restore(id)
        this.#snapshot = null
        this.#description = null
        this.#owners.clear()
        this.#targets.clear()
        this.#parts.clear()
        this.#pads.clear()
        this.#boards = []
        this.#roots = []
    }
}
