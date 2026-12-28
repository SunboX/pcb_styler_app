// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Separate component taps and badge drags from Three.js camera gestures. */
export class StudioPointer {
    #node
    #actions
    #press
    #abort = new AbortController()
    #frame
    #lastHover = ''

    /** Keep pointer capture on the stable viewport while badge SVG nodes change. */
    constructor(node, actions) {
        this.#node = node
        this.#actions = actions
        const options = { signal: this.#abort.signal }
        node.addEventListener('pointerdown', (e) => this.#start(e), options)
        node.addEventListener('pointermove', (e) => this.#move(e), options)
        node.addEventListener('pointerup', (e) => this.#end(e), options)
        node.addEventListener(
            'pointercancel',
            (e) => {
                if (e.pointerId === this.#press?.id) this.cancel()
            },
            options
        )
        node.addEventListener(
            'lostpointercapture',
            (e) => {
                if (e.target === node && this.#press?.id === e.pointerId)
                    this.cancel()
            },
            options
        )
        node.addEventListener('pointerleave', () => this.#clearHover(), options)
    }

    /** Normalize against CSS pixels, independent of canvas resolution or page scroll. */
    #ndc(event) {
        const { left, top, width, height } = this.#node.getBoundingClientRect()
        return {
            x: ((event.clientX - left) * 2) / width - 1,
            y: 1 - ((event.clientY - top) * 2) / height
        }
    }

    /** A second finger invalidates a tap. Ordinary presses still go to OrbitControls. */
    #start(event) {
        this.#clearHover()
        if (event.button !== 0 || !event.isPrimary) {
            if (this.#press) this.#press.moved = true
            return
        }
        const id = event.target.closest?.('.pcb-badge')?.dataset.badgeId
        const press = {
            id: event.pointerId,
            x: event.clientX,
            y: event.clientY
        }
        if (id) {
            event.preventDefault()
            const badge = this.#actions.badge(id)
            if (!badge) return
            const point = this.#actions.point(this.#ndc(event), badge.side)
            if (!point) return
            this.#node.setPointerCapture(event.pointerId)
            press.drag = { badge, dx: badge.x - point.x, dy: badge.y - point.y }
        }
        this.#press = press
    }

    /** Preserve the point under the finger even on rotated labels and tilted boards. */
    #move(event) {
        const press = this.#press
        if (!press) {
            if (event.buttons || event.pointerType === 'touch') return
            if (event.target.closest?.('.pcb-badge')) return this.#clearHover()
            if (this.#frame) cancelAnimationFrame(this.#frame)
            this.#frame = requestAnimationFrame(() => {
                this.#frame = null
                this.#hover(this.#actions.pick(this.#ndc(event)))
            })
            return
        }
        if (event.pointerId !== press.id) return
        if (!press.drag) {
            if (
                Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4
            )
                press.moved = true
            return
        }
        const { badge, dx, dy } = press.drag
        const point = this.#actions.point(this.#ndc(event), badge.side)
        if (point)
            this.#actions.move(badge.id, { x: point.x + dx, y: point.y + dy })
    }

    /** A drag ending where it began is still an orbit, never a component selection. */
    #end(event) {
        const press = this.#press
        if (event.pointerId !== press?.id) return
        this.#press = null
        if (
            press.drag ||
            press.moved ||
            event.button !== 0 ||
            Math.hypot(event.clientX - press.x, event.clientY - press.y) > 4
        )
            return
        const id = this.#actions.pick(this.#ndc(event))
        if (id) this.#actions.toggle(id)
    }

    /** Only notify the UI when the component under the cursor actually changes. */
    #hover(id) {
        if (id === this.#lastHover) return
        this.#lastHover = id
        this.#actions.hover(id)
    }

    /** Do not allow a queued pick to leave a transient highlight behind. */
    #clearHover() {
        if (this.#frame) cancelAnimationFrame(this.#frame)
        this.#frame = null
        this.#hover('')
    }

    /** End an interaction before changing tabs or resetting the camera. */
    cancel() {
        const press = this.#press
        this.#press = null
        if (press?.drag && this.#node.hasPointerCapture(press.id))
            this.#node.releasePointerCapture(press.id)
        this.#clearHover()
    }

    /** Release listeners and pending work without changing a replacement board's state. */
    dispose() {
        this.#abort.abort()
        this.#lastHover = ''
        this.cancel()
    }
}
