// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

const MIN_ZOOM = 50
const MAX_ZOOM = 400
const ZOOM_STEP = 25
const WHEEL_IDLE_MS = 160
// The orbit controls of the 3D view zoom by the same factor.
const SCROLL_ZOOM_BASE = 0.95
const SCROLL_ZOOM_PIXELS = 100
const DRAG_THRESHOLD_PX = 4

/**
 * Zooms the board viewport from buttons, scrolling, touch pinches and trackpad
 * gestures. Dragging with the mouse moves a zoomed board.
 *
 * A running gesture only transforms the canvas, so large boards follow the
 * fingers without a new layout per frame. Afterwards the result moves into the
 * `--scale` property and the scroll position. The exported SVG never changes.
 */
export class ViewportZoom {
    #frame
    #canvas
    #onChange
    #zoom = 100
    #gesture = null
    #fingers = new Set()
    #fingerListeners = null
    #pinch = null
    #trackpadZoom = 0
    #wheelTimer = 0
    #drag = null
    #suppressClick = false

    /**
     * Creates the zoom controller for one scrollable frame.
     * @param {{ frame: HTMLElement, canvas: HTMLElement, onChange?: (state: { percent: number, canZoomIn: boolean, canZoomOut: boolean }) => void }} options
     */
    constructor({ frame, canvas, onChange = () => {} }) {
        this.#frame = frame
        this.#canvas = canvas
        this.#onChange = onChange
    }

    /**
     * Current zoom in percent.
     * @returns {number}
     */
    get value() {
        return this.#zoom
    }

    /**
     * Registers the gestures. They need `touch-action: pan-x pan-y` on the
     * frame, which keeps native one-finger scrolling.
     * @returns {void}
     */
    bindGestures() {
        const options = { passive: false }
        for (const [type, listener] of this.#touchListeners())
            this.#frame.addEventListener(type, listener, options)
        this.#frame.addEventListener('touchstart', this.#touchStart, options)
        this.#frame.addEventListener('wheel', this.#wheel, options)
        // Safari reports trackpad pinches as its own gesture events.
        this.#frame.addEventListener('gesturestart', this.#trackpad, options)
        this.#frame.addEventListener('gesturechange', this.#trackpad, options)
        this.#frame.addEventListener('gestureend', this.#trackpad, options)
        this.#frame.addEventListener('pointerdown', this.#dragStart)
        this.#frame.addEventListener('pointermove', this.#dragMove)
        for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'])
            this.#frame.addEventListener(type, this.#dragEnd)
        this.#frame.addEventListener('click', this.#dragClick, true)
        // A scroll that began with one finger cannot be stopped by the second.
        // Compensate for it so the board stays between the fingers.
        this.#frame.addEventListener('scroll', () => {
            if (this.#gesture) this.#move(this.#zoom, this.#gesture.point)
        })
    }

    /**
     * Returns the board to its initial framing.
     * @returns {void}
     */
    fit() {
        this.#zoomCenter(100)
    }

    /**
     * Advances to the next larger step.
     * @returns {void}
     */
    zoomIn() {
        const step = Math.floor(Math.round(this.#zoom) / ZOOM_STEP) + 1
        this.#zoomCenter(step * ZOOM_STEP)
    }

    /**
     * Goes back to the next smaller step.
     * @returns {void}
     */
    zoomOut() {
        const step = Math.ceil(Math.round(this.#zoom) / ZOOM_STEP) - 1
        this.#zoomCenter(step * ZOOM_STEP)
    }

    /**
     * Zooms around the middle of the frame and ends a running gesture.
     * @param {number} zoom
     * @returns {void}
     */
    #zoomCenter(zoom) {
        const { left, top } = this.#frame.getBoundingClientRect()
        const center = {
            x: left + this.#frame.clientWidth / 2,
            y: top + this.#frame.clientHeight / 2
        }
        this.#pinch = null
        this.#hold(center)
        this.#move(zoom, center)
        this.#settle()
    }

    /**
     * Keeps the board spot below a screen point attached to that point.
     * @param {{ x: number, y: number }} point
     * @returns {void}
     */
    #hold(point) {
        const board = this.#canvas.getBoundingClientRect()
        const anchor = {
            x: board.width ? (point.x - board.left) / board.width : 0.5,
            y: board.height ? (point.y - board.top) / board.height : 0.5
        }
        if (!this.#gesture) {
            this.#gesture = { startZoom: this.#zoom }
            // The transform takes over the offset. Otherwise the browser would
            // clamp the scroll position as soon as the board gets smaller.
            this.#frame.scrollLeft = 0
            this.#frame.scrollTop = 0
            this.#canvas.style.transformOrigin = '0 0'
            this.#canvas.style.willChange = 'transform'
        }
        this.#gesture.anchor = anchor
        this.#move(this.#zoom, point)
    }

    /**
     * Shows a zoom level with the held spot below the given screen point.
     * @param {number} zoom
     * @param {{ x: number, y: number }} point
     * @returns {void}
     */
    #move(zoom, point) {
        const { startZoom } = this.#gesture
        const frame = this.#frame
        this.#zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
        this.#gesture.point = point
        const start = ViewportZoom.#restingOffset(frame, startZoom)
        const target = this.#offset()
        const x = target.x - start.x + frame.scrollLeft
        const y = target.y - start.y + frame.scrollTop
        this.#canvas.style.transform = `translate(${x}px, ${y}px) scale(${this.#zoom / startZoom})`
        this.#report()
    }

    /**
     * Replaces the gesture transform with the equivalent layout and scroll.
     * @returns {void}
     */
    #settle() {
        clearTimeout(this.#wheelTimer)
        this.#wheelTimer = 0
        if (!this.#gesture) return

        this.#canvas.style.transform = ''
        this.#canvas.style.transformOrigin = ''
        this.#canvas.style.willChange = ''
        this.#frame.style.setProperty('--scale', String(this.#zoom / 100))
        const offset = this.#offset()
        this.#gesture = null
        this.#frame.scrollLeft = -offset.x
        this.#frame.scrollTop = -offset.y
    }

    /**
     * Calculates the board offset for the held spot, limited to positions that
     * scrolling can reach. This prevents a jump at the end of a gesture.
     * @returns {{ x: number, y: number }}
     */
    #offset() {
        const { anchor, point } = this.#gesture
        const frame = this.#frame
        const { left, top } = frame.getBoundingClientRect()
        const scale = this.#zoom / 100
        const rest = ViewportZoom.#restingOffset(frame, this.#zoom)
        const place = (size, focus, spot, centered) =>
            scale <= 1
                ? centered
                : Math.min(
                      0,
                      Math.max(size - size * scale, focus - spot * size * scale)
                  )
        return {
            x: place(frame.clientWidth, point.x - left, anchor.x, rest.x),
            y: place(frame.clientHeight, point.y - top, anchor.y, rest.y)
        }
    }

    /**
     * Returns the unscrolled layout offset. Small boards sit in the center.
     * @param {HTMLElement} frame
     * @param {number} zoom
     * @returns {{ x: number, y: number }}
     */
    static #restingOffset(frame, zoom) {
        const free = Math.max(0, 1 - zoom / 100) / 2
        return { x: frame.clientWidth * free, y: frame.clientHeight * free }
    }

    /**
     * Publishes the rounded zoom and the available button directions.
     * @returns {void}
     */
    #report() {
        const percent = Math.round(this.#zoom)
        this.#frame.classList.toggle('can-pan', percent > 100)
        this.#onChange({
            percent,
            canZoomIn: percent < MAX_ZOOM,
            canZoomOut: percent > MIN_ZOOM
        })
    }

    /**
     * Lists the listeners that follow a finger after it touched the frame.
     * @returns {[string, (event: TouchEvent) => void][]}
     */
    #touchListeners() {
        return [
            ['touchmove', this.#touchMove],
            ['touchend', this.#touchEnd],
            ['touchcancel', this.#touchEnd]
        ]
    }

    /**
     * Tracks new fingers and starts pinching with the second one.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #touchStart = (event) => {
        const present = new Set(
            Array.from(event.touches, (touch) => touch.identifier)
        )
        for (const id of this.#fingers)
            if (!present.has(id)) this.#fingers.delete(id)

        this.#fingerListeners ??= new AbortController()
        for (const touch of event.changedTouches) {
            this.#fingers.add(touch.identifier)
            // Hovering a component replaces the SVG. Touch events then keep
            // going to the detached element and no longer reach the frame.
            for (const [type, listener] of this.#touchListeners())
                touch.target.addEventListener(type, listener, {
                    passive: false,
                    signal: this.#fingerListeners.signal
                })
        }
        this.#grip(event)
    }

    /**
     * Follows both fingers. Their center also moves the board.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #touchMove = (event) => {
        const pair = this.#pinch && this.#fingerPair(event)
        if (!pair) return

        ViewportZoom.#claim(event)
        const ratio = pair.distance / this.#pinch.distance
        this.#move(this.#pinch.zoom * ratio, pair.point)
    }

    /**
     * Finishes the pinch or continues it with the remaining fingers.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #touchEnd = (event) => {
        for (const touch of event.changedTouches)
            this.#fingers.delete(touch.identifier)
        if (this.#pinch) this.#grip(event)
        if (this.#fingers.size) return

        this.#fingerListeners?.abort()
        this.#fingerListeners = null
    }

    /**
     * Takes the current finger positions as the new pinch reference.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #grip(event) {
        const pair = this.#fingerPair(event)
        if (!pair) {
            this.#pinch = null
            this.#settle()
            return
        }

        ViewportZoom.#claim(event)
        clearTimeout(this.#wheelTimer)
        this.#wheelTimer = 0
        this.#hold(pair.point)
        this.#pinch = { distance: pair.distance, zoom: this.#zoom }
    }

    /**
     * Measures the first two fingers that started inside the frame.
     * @param {TouchEvent} event
     * @returns {{ distance: number, point: { x: number, y: number } } | null}
     */
    #fingerPair(event) {
        const [a, b] = Array.from(event.touches).filter((touch) =>
            this.#fingers.has(touch.identifier)
        )
        if (!b) return null

        return {
            distance: Math.max(
                1,
                Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
            ),
            point: {
                x: (a.clientX + b.clientX) / 2,
                y: (a.clientY + b.clientY) / 2
            }
        }
    }

    /**
     * Zooms at the pointer while scrolling, like the 3D view. Chromium and
     * Firefox report trackpad pinches as a wheel with Ctrl.
     * @param {WheelEvent} event
     * @returns {void}
     */
    #wheel = (event) => {
        // Sideways movement must not reach the page or the browser history.
        ViewportZoom.#claim(event)
        if (this.#pinch || !event.deltaY) return

        const point = { x: event.clientX, y: event.clientY }
        const held = this.#gesture?.point
        if (held?.x !== point.x || held?.y !== point.y) this.#hold(point)
        this.#move(this.#zoom * ViewportZoom.#wheelFactor(event), point)
        clearTimeout(this.#wheelTimer)
        this.#wheelTimer = 0
        if (this.#drag?.active) return
        this.#wheelTimer = setTimeout(() => this.#settle(), WHEEL_IDLE_MS)
    }

    /**
     * Converts one wheel event into a zoom factor.
     * @param {WheelEvent} event
     * @returns {number}
     */
    static #wheelFactor(event) {
        const pixels = event.deltaY * ([1, 16, 100][event.deltaMode] ?? 1)
        if (!event.ctrlKey && !event.metaKey)
            return SCROLL_ZOOM_BASE ** (pixels / SCROLL_ZOOM_PIXELS)
        // This rate follows the fingers. A mouse wheel sends much larger steps.
        return Math.exp(-Math.min(25, Math.max(-25, pixels)) / 100)
    }

    /**
     * Remembers a mouse press that may become a drag. Fingers scroll natively,
     * and badges have already claimed their own press.
     * @param {PointerEvent} event
     * @returns {void}
     */
    #dragStart = (event) => {
        this.#suppressClick = false
        if (event.pointerType !== 'mouse' || event.button !== 0) return
        if (event.defaultPrevented) return

        const { left, top } = this.#frame.getBoundingClientRect()
        const onScrollbar =
            event.clientX - left >= this.#frame.clientWidth ||
            event.clientY - top >= this.#frame.clientHeight
        if (onScrollbar) return

        this.#drag = {
            pointerId: event.pointerId,
            start: { x: event.clientX, y: event.clientY },
            active: false
        }
    }

    /**
     * Moves the board with the mouse once it left the click tolerance.
     * @param {PointerEvent} event
     * @returns {void}
     */
    #dragMove = (event) => {
        const drag = this.#drag
        if (!drag || event.pointerId !== drag.pointerId) return
        if (!(event.buttons & 1)) {
            this.#dragEnd(event)
            return
        }

        const point = { x: event.clientX, y: event.clientY }
        if (!drag.active) {
            const distance = Math.hypot(
                point.x - drag.start.x,
                point.y - drag.start.y
            )
            if (distance < DRAG_THRESHOLD_PX) return

            drag.active = true
            clearTimeout(this.#wheelTimer)
            this.#wheelTimer = 0
            this.#frame.classList.add('is-panning')
            // Capturing earlier would redirect plain clicks to the frame.
            this.#frame.setPointerCapture?.(event.pointerId)
            this.#hold(drag.start)
        } else if (!this.#gesture) {
            // The zoom buttons can finish the gesture during a drag.
            this.#hold(point)
        }
        this.#move(this.#zoom, point)
    }

    /**
     * Finishes a drag at its current position.
     * @param {PointerEvent} event
     * @returns {void}
     */
    #dragEnd = (event) => {
        const drag = this.#drag
        if (!drag || event.pointerId !== drag.pointerId) return

        this.#drag = null
        if (!drag.active) return

        this.#suppressClick = event.type === 'pointerup'
        this.#frame.classList.remove('is-panning')
        this.#settle()
    }

    /**
     * Keeps the click after a drag from marking a component.
     * @param {MouseEvent} event
     * @returns {void}
     */
    #dragClick = (event) => {
        if (!this.#suppressClick) return

        this.#suppressClick = false
        event.stopPropagation()
        event.preventDefault()
    }

    /**
     * Handles Safari trackpad pinches. On iOS the touch events do the work and
     * this only prevents zooming the page.
     * @param {Event & { scale: number, clientX: number, clientY: number }} event
     * @returns {void}
     */
    #trackpad = (event) => {
        ViewportZoom.#claim(event)
        if (this.#fingers.size) return

        const point = { x: event.clientX, y: event.clientY }
        if (event.type === 'gesturestart') {
            this.#hold(point)
            this.#trackpadZoom = this.#zoom
        } else if (event.type === 'gestureend') {
            this.#settle()
        } else if (this.#gesture) {
            this.#move(this.#trackpadZoom * event.scale, point)
        }
    }

    /**
     * Prevents the browser from zooming or scrolling the page as well.
     * @param {Event} event
     * @returns {void}
     */
    static #claim(event) {
        if (event.cancelable) event.preventDefault()
    }
}
