// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { PcbScene3dRuntime } from 'pcb-scene3d-viewer/scene3d'
import { Raycaster, Vector4 } from 'three'
import { BadgeRenderer } from '../ui/BadgeRenderer.mjs'

const milPerMm = 1000 / 25.4

/** Project 2D assembly labels onto the board while keeping their text facing the reader. */
export class StudioBadges {
    #mount
    #svg
    #center
    #halfThickness
    #units
    #axis
    #bottomAxis
    #key
    #labels = []
    #caster = new Raycaster()
    #position = new Vector4()

    /** The source editors count Y down, in mm for KiCad and mils for Altium. */
    constructor(node, description, snapshot) {
        this.#mount = node
        const { centerX, centerY, thicknessMil } = description.board
        this.#center = { x: centerX, y: centerY }
        this.#halfThickness = thicknessMil / 2
        this.#units = snapshot.sourceFormat === 'altium' ? 1 : milPerMm
        // The KiCad preparator already flips Y, whereas the Altium viewer
        // mirrors its scene graph. The bottom inspection preset also changes
        // the up vector and is distinct from orbiting underneath the board.
        const orientation = PcbScene3dRuntime.resolveViewScale(
            'top',
            description
        )
        const bottom = PcbScene3dRuntime.resolveViewScale('bottom', description)
        this.#axis = { x: this.#units, y: -this.#units }
        this.#bottomAxis = {
            x: (this.#units * bottom.x) / orientation.x,
            y: (-this.#units * bottom.y) / orientation.y
        }
    }

    /** Resolve the camera-facing surface independently of the 2D editor's side. */
    side(camera) {
        const axis = camera.isOrthographicCamera ? 10 : 14
        return camera.matrixWorld.elements[axis] < 0 ? 'back' : 'front'
    }

    /** Return the signed conversion factors for the current view. */
    #axes(camera, side) {
        return camera.isOrthographicCamera && side === 'back'
            ? this.#bottomAxis
            : this.#axis
    }

    /** Intersect the actual mask plane to recover a badge's original document coordinates. */
    point(camera, ndc, side = this.side(camera)) {
        const { clientWidth, clientHeight } = this.#mount
        if (!clientWidth || !clientHeight) return null
        this.#caster.setFromCamera(ndc, camera)
        const { origin, direction } = this.#caster.ray
        if (Math.abs(direction.z) < 1e-6) return null
        const z = side === 'back' ? -this.#halfThickness : this.#halfThickness
        const t = (z - origin.z) / direction.z
        if (!Number.isFinite(t) || t < 0) return null
        const axis = this.#axes(camera, side)
        return {
            x:
                this.#center.x / this.#units +
                (origin.x + t * direction.x) / axis.x,
            y:
                this.#center.y / this.#units +
                (origin.y + t * direction.y) / axis.y
        }
    }

    /** Attach after the runtime has replaced the viewport contents with its WebGL canvas. */
    #attach() {
        const svg = this.#mount.ownerDocument.createElementNS(
            'http://www.w3.org/2000/svg',
            'svg'
        )
        svg.setAttribute('class', 'studio-badges')
        svg.setAttribute('aria-hidden', 'true')
        svg.setAttribute('width', '100%')
        svg.setAttribute('height', '100%')
        Object.assign(svg.style, {
            position: 'absolute',
            inset: '0',
            pointerEvents: 'none'
        })
        this.#mount.append(svg)
        this.#svg = svg
    }

    /** Change SVG shapes only when their contents change, keeping drag targets stable. */
    #shapes(badges, side, snapshot) {
        const { highlightColor, badgeStyle } = snapshot
        // The back-side SVG normally mirrors the entire board and then the
        // glyphs. In screen space that combination only reverses the angle.
        const labels = badges.map(({ id, text, rotation = 0 }) => ({
            id,
            text,
            side: 'front',
            x: 0,
            y: 0,
            rotation: side === 'back' ? -rotation : rotation
        }))
        const key = JSON.stringify([labels, highlightColor, badgeStyle])
        if (key === this.#key) return
        this.#key = key
        this.#svg.innerHTML = BadgeRenderer.render(
            labels,
            'front',
            highlightColor,
            badgeStyle
        )
        // Both editors stay mounted. SVG fragment identifiers are document-wide.
        const shadow = this.#svg.querySelector('filter')
        if (shadow) {
            shadow.id = 'studio-badge-shadow'
            for (const shape of this.#svg.querySelectorAll('[filter]'))
                shape.setAttribute('filter', 'url(#studio-badge-shadow)')
        }
        this.#labels = Array.from(
            this.#svg.querySelectorAll('.pcb-badge'),
            (node) => {
                node.style.pointerEvents = 'visiblePainted'
                return { node, transform: node.getAttribute('transform') }
            }
        )
    }

    /** Scale each badge at its own perspective depth, without foreshortening the text. */
    render(camera, snapshot) {
        const side = this.side(camera)
        const badges = snapshot.badges?.filter((badge) => badge.side === side)
        if (!badges?.length) {
            if (this.#svg) this.dispose()
            return
        }
        const { clientWidth: width, clientHeight: height } = this.#mount
        if (!width || !height) return
        if (!this.#svg) this.#attach()
        this.#shapes(badges, side, snapshot)
        this.#svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height)
        const axis = this.#axes(camera, side)
        const z = side === 'back' ? -this.#halfThickness : this.#halfThickness
        const size =
            (milPerMm * height * camera.projectionMatrix.elements[5]) / 2
        for (const [index, badge] of badges.entries()) {
            const { node, transform } = this.#labels[index]
            const p = this.#position
                .set(
                    (badge.x - this.#center.x / this.#units) * axis.x,
                    (badge.y - this.#center.y / this.#units) * axis.y,
                    z,
                    1
                )
                .applyMatrix4(camera.matrixWorldInverse)
                .applyMatrix4(camera.projectionMatrix)
            if (p.w <= 0 || Math.abs(p.z) > p.w) {
                node.style.display = 'none'
                continue
            }
            const x = ((1 + p.x / p.w) * width) / 2
            const y = ((1 - p.y / p.w) * height) / 2
            node.style.display = ''
            node.setAttribute(
                'transform',
                `translate(${x} ${y}) scale(${size / p.w}) ${transform}`
            )
        }
    }

    /** Rasterize the same vector overlay at the exported resolution, without the board shadow. */
    async paint(context, width, height) {
        if (!this.#svg || !width || !height) return
        const svg = this.#svg.cloneNode(true)
        svg.setAttribute('width', width)
        svg.setAttribute('height', height)
        const source = new XMLSerializer().serializeToString(svg)
        const url = URL.createObjectURL(
            new Blob([source], { type: 'image/svg+xml' })
        )
        try {
            const image = new Image()
            image.src = url
            await image.decode()
            context.save()
            try {
                context.shadowColor = 'transparent'
                context.drawImage(image, 0, 0, width, height)
            } finally {
                context.restore()
            }
        } finally {
            URL.revokeObjectURL(url)
        }
    }

    /** Drop all DOM references when switching projects or viewing an unlabelled face. */
    dispose() {
        this.#svg?.remove()
        this.#svg = null
        this.#key = null
        this.#labels = []
    }
}
