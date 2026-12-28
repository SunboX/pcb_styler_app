// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

// Same limits and wheel step as the drawing views of ECAD Forge.
const MIN_ZOOM = 25
const MAX_ZOOM = 2000
const WHEEL_FACTOR = 1 / 0.97
const ZOOM_STEP = 25
const LARGE_STEPS = [400, 500, 600, 800, 1000, 1200, 1600, MAX_ZOOM]
const WHEEL_IDLE_MS = 160
const DRAG_THRESHOLD_PX = 4
const TOUCH_THRESHOLD_PX = 8

/**
 * Free camera for the board view. Buttons, scrolling, touch and trackpad
 * gestures zoom, the mouse or one finger moves the board.
 *
 * Like in ECAD Forge, the spot below the pointer stays in place at every size.
 * The board is never centered or held at an edge, because switching between
 * such rules makes it slide away while zooming.
 *
 * The position is stored relative to the frame, so the visible middle stays in
 * the middle when the frame changes its size. A running gesture only transforms
 * the canvas. Afterwards the result moves into its layout through the custom
 * properties `--scale`, `--board-x` and `--board-y`. The exported SVG never
 * changes.
 */
export class ViewportZoom {
    #frame
    #canvas
    #onChange
    #camera = { zoom: 100, x: 0, y: 0 }
    #settled = { zoom: 100, x: 0, y: 0 }
    #anchor = null
    #fingers = new Set()
    #fingerListeners = null
    #grip = null
    #trackpadZoom = 0
    #wheelTimer = 0
    #drag = null
    #suppressClick = false

    /**
     * Creates the camera for one frame.
     * @param {{ frame: HTMLElement, canvas: HTMLElement, onChange?: (state: { percent: number, canZoomIn: boolean, canZoomOut: boolean }) => void }} options
     */
    constructor({ frame, canvas, onChange = () => {} }) {
        this.#frame = frame
        this.#canvas = canvas
        this.#onChange = onChange
    }

    /**
     * Current zoom in percent of the fitted board.
     * @returns {number}
     */
    get value() {
        return this.#camera.zoom
    }

    /**
     * Registers the gestures. The frame gets the class `can-pan` as soon as one
     * finger moves the board instead of the page.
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
        this.#frame.addEventListener('click', this.#click, true)
    }

    /**
     * Returns the board to its initial framing.
     * @returns {void}
     */
    fit() {
        this.#grip = null
        this.#anchor = null
        this.#camera = { zoom: 100, x: 0, y: 0 }
        this.#settle()
        this.#report()
    }

    /**
     * Advances to the next larger step.
     * @returns {void}
     */
    zoomIn() {
        const percent = Math.round(this.#camera.zoom)
        const next = (Math.floor(percent / ZOOM_STEP) + 1) * ZOOM_STEP
        this.#zoomCenter(
            next < LARGE_STEPS[0]
                ? next
                : (LARGE_STEPS.find((step) => step > percent) ?? MAX_ZOOM)
        )
    }

    /**
     * Goes back to the next smaller step.
     * @returns {void}
     */
    zoomOut() {
        const percent = Math.round(this.#camera.zoom)
        this.#zoomCenter(
            percent > LARGE_STEPS[0]
                ? LARGE_STEPS.findLast((step) => step < percent)
                : (Math.ceil(percent / ZOOM_STEP) - 1) * ZOOM_STEP
        )
    }

    /**
     * Zooms around the middle of the frame and ends a running gesture.
     * @param {number} zoom
     * @returns {void}
     */
    #zoomCenter(zoom) {
        const { left, top, width, height } = this.#frame.getBoundingClientRect()
        const center = { x: left + width / 2, y: top + height / 2 }
        this.#grip = null
        this.#hold(center)
        this.#move(zoom, center)
        this.#settle()
    }

    /**
     * Attaches the board spot below a screen point to that point.
     * @param {{ x: number, y: number }} point
     * @returns {void}
     */
    #hold(point) {
        const { zoom, x, y } = this.#camera
        const position = this.#framePosition(point)
        this.#anchor = {
            point,
            x: ((position.x - x) * 100) / zoom,
            y: ((position.y - y) * 100) / zoom
        }
    }

    /**
     * Shows a zoom level with the held spot below the given screen point.
     * @param {number} zoom
     * @param {{ x: number, y: number }} point
     * @returns {void}
     */
    #move(zoom, point) {
        const limited = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom))
        const position = this.#framePosition(point)
        this.#anchor.point = point
        this.#camera = {
            zoom: limited,
            x: position.x - (this.#anchor.x * limited) / 100,
            y: position.y - (this.#anchor.y * limited) / 100
        }
        this.#transform()
        this.#report()
    }

    /**
     * Converts a screen point into a share of the frame size.
     * @param {{ x: number, y: number }} point
     * @returns {{ x: number, y: number }}
     */
    #framePosition(point) {
        const { left, top, width, height } = this.#frame.getBoundingClientRect()
        // The frame has no size while the 3D view covers it.
        return {
            x: width ? (point.x - left) / width : 0.5,
            y: height ? (point.y - top) / height : 0.5
        }
    }

    /**
     * Shows the camera as a transform of the last settled layout.
     * @returns {void}
     */
    #transform() {
        const { width, height } = this.#frame.getBoundingClientRect()
        const { zoom, x, y } = this.#camera
        const x0 = this.#settled.x
        const y0 = this.#settled.y
        const style = this.#canvas.style
        style.transformOrigin = '0 0'
        style.willChange = 'transform'
        style.transform = `translate(${(x - x0) * width}px, ${(y - y0) * height}px) scale(${zoom / this.#settled.zoom})`
    }

    /**
     * Replaces the gesture transform with the equivalent layout.
     * @returns {void}
     */
    #settle() {
        clearTimeout(this.#wheelTimer)
        this.#wheelTimer = 0
        this.#anchor = null
        this.#settled = this.#camera

        const { zoom, x, y } = this.#camera
        this.#canvas.style.transform = ''
        this.#canvas.style.transformOrigin = ''
        this.#canvas.style.willChange = ''
        this.#frame.style.setProperty('--scale', String(zoom / 100))
        this.#frame.style.setProperty('--board-x', String(x))
        this.#frame.style.setProperty('--board-y', String(y))
        this.#frame.classList.toggle('can-pan', !this.#isFitted)
    }

    /**
     * Whether the board still has its initial framing. One finger then scrolls
     * the page, so the controls below the board stay reachable.
     * @returns {boolean}
     */
    get #isFitted() {
        const { zoom, x, y } = this.#camera
        return zoom === 100 && x === 0 && y === 0
    }

    /**
     * Publishes the rounded zoom and the available button directions.
     * @returns {void}
     */
    #report() {
        const percent = Math.round(this.#camera.zoom)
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
     * Tracks new fingers and starts moving or pinching the board.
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
        this.#takeGrip(event)
    }

    /**
     * Follows the fingers. Their distance zooms, their center moves the board.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #touchMove = (event) => {
        const grip = this.#grip
        const hand = grip && this.#hand(event)
        if (!hand) return

        ViewportZoom.#claim(event)
        if (!grip.active) {
            const { x, y } = grip.start
            const distance = Math.hypot(hand.point.x - x, hand.point.y - y)
            // A tap that trembles still marks a component.
            if (distance < TOUCH_THRESHOLD_PX) return

            grip.active = true
            this.#suppressClick = true
        }
        // The zoom buttons can finish the gesture below the finger.
        if (!this.#anchor) this.#hold(hand.point)
        this.#move((grip.zoom * hand.distance) / grip.distance, hand.point)
    }

    /**
     * Finishes the gesture or continues it with the remaining fingers.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #touchEnd = (event) => {
        for (const touch of event.changedTouches)
            this.#fingers.delete(touch.identifier)
        if (this.#grip) this.#takeGrip(event)
        if (this.#fingers.size) return

        this.#fingerListeners?.abort()
        this.#fingerListeners = null
    }

    /**
     * Takes the current finger positions as the new reference.
     * @param {TouchEvent} event
     * @returns {void}
     */
    #takeGrip(event) {
        const hand = this.#hand(event)
        const pinching = hand?.count === 2
        if (!hand || (!pinching && this.#isFitted)) {
            this.#grip = null
            if (this.#anchor) this.#settle()
            return
        }

        if (pinching) ViewportZoom.#claim(event)
        if (this.#anchor) this.#settle()
        this.#hold(hand.point)
        this.#grip = {
            start: hand.point,
            distance: hand.distance,
            zoom: this.#camera.zoom,
            active: pinching
        }
    }

    /**
     * Measures up to two fingers that started inside the frame.
     * @param {TouchEvent} event
     * @returns {{ count: number, distance: number, point: { x: number, y: number } } | null}
     */
    #hand(event) {
        const [a, b] = Array.from(event.touches).filter((touch) =>
            this.#fingers.has(touch.identifier)
        )
        if (!a) return null
        if (!b)
            return {
                count: 1,
                distance: 1,
                point: { x: a.clientX, y: a.clientY }
            }

        return {
            count: 2,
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
     * Zooms one step at the pointer for every wheel event, like ECAD Forge.
     * Chromium and Firefox report trackpad pinches as a wheel with Ctrl.
     * @param {WheelEvent} event
     * @returns {void}
     */
    #wheel = (event) => {
        // Sideways movement must not reach the page or the browser history.
        ViewportZoom.#claim(event)
        if (this.#grip || !event.deltaY) return

        const point = { x: event.clientX, y: event.clientY }
        const factor = event.deltaY < 0 ? WHEEL_FACTOR : 1 / WHEEL_FACTOR
        this.#hold(point)
        this.#move(this.#camera.zoom * factor, point)
        clearTimeout(this.#wheelTimer)
        this.#wheelTimer = 0
        if (this.#drag?.active) return
        this.#wheelTimer = setTimeout(() => this.#settle(), WHEEL_IDLE_MS)
    }

    /**
     * Remembers a mouse press that may become a drag. Badges have already
     * claimed their own press, and fingers use the touch events.
     * @param {PointerEvent} event
     * @returns {void}
     */
    #dragStart = (event) => {
        this.#suppressClick = false
        if (event.pointerType !== 'mouse' || event.button !== 0) return
        if (event.defaultPrevented) return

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
        } else if (!this.#anchor) {
            // The zoom buttons can finish the gesture during a drag.
            this.#hold(point)
        }
        this.#move(this.#camera.zoom, point)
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
     * Keeps the click after a movement from marking a component.
     * @param {MouseEvent} event
     * @returns {void}
     */
    #click = (event) => {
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
            this.#trackpadZoom = this.#camera.zoom
        } else if (event.type === 'gestureend') {
            this.#settle()
        } else if (this.#anchor) {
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
