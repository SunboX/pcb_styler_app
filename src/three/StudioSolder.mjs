// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Leave per-placement visibility to the viewer and gate only its generated solder material. */
export class StudioSolder {
    #visible = true

    /** New joints can arrive with every model. Once loaded, only a switch change needs a traversal. */
    apply(scene, style, loading) {
        const visible = style.solder && style.components
        if (this.#visible === visible) return
        this.#visible = loading && !visible ? null : visible
        StudioSolder.#visit(scene, visible)
    }

    /** Skip imported parts and assemblies, whose mesh names come from the file. */
    static #visit(node, visible) {
        if (
            node.userData.scene3dSelection ||
            node.userData.scene3dPlacementType
        )
            return
        if (node.isMesh && node.name === 'solder-joints')
            node.material.visible = visible
        for (const child of node.children) StudioSolder.#visit(child, visible)
    }
}
