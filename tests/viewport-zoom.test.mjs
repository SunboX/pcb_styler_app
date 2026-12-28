// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { BadgeControls } from '../src/ui/BadgeControls.mjs'
import { ViewportZoom } from '../src/ui/ViewportZoom.mjs'

const root = new URL('../', import.meta.url)

test('a pinch zooms the board around the fingers', () => {
    const { frame, zoom, reports } = createViewport()
    const middle = { x: 250, y: 220 }
    const before = frame.boardSpot(middle)

    const start = frame.touch('touchstart', [finger(0, 200, 220)])
    assert.equal(start.defaultPrevented, false)
    const second = frame.touch(
        'touchstart',
        [finger(0, 200, 220), finger(1, 300, 220)],
        [1]
    )
    const move = frame.touch('touchmove', [
        finger(0, 150, 220),
        finger(1, 350, 220)
    ])

    assert.equal(second.defaultPrevented, true)
    assert.equal(move.defaultPrevented, true)
    assert.equal(zoom.value, 200)
    assert.deepEqual(reports.at(-1), {
        percent: 200,
        canZoomIn: true,
        canZoomOut: true
    })
    assertClose(frame.boardSpot(middle), before)
    const moving = frame.canvas.getBoundingClientRect()

    frame.touch('touchend', [finger(1, 350, 220)], [0])
    assert.equal(frame.canvas.style.transform, '')
    assert.equal(Number(frame.style.getPropertyValue('--scale')), 2)
    assertClose(frame.canvas.getBoundingClientRect(), moving)
})

test('moving both fingers moves the board with them', () => {
    const { frame } = createViewport()
    pinch(frame, 100, 200)
    const before = frame.boardSpot({ x: 250, y: 250 })
    frame.touch(
        'touchstart',
        [finger(0, 200, 250), finger(1, 300, 250)],
        [0, 1]
    )
    frame.touch('touchmove', [finger(0, 230, 220), finger(1, 330, 220)])
    frame.touch('touchend', [], [0, 1])
    assertClose(frame.boardSpot({ x: 280, y: 220 }), before)
})

test('pinching respects both limits and centers a small board', () => {
    const { frame, zoom, reports } = createViewport()
    pinch(frame, 20, 380)
    assert.equal(zoom.value, 400)
    assert.equal(reports.at(-1).canZoomIn, false)

    pinch(frame, 380, 10)
    assert.equal(zoom.value, 50)
    assert.equal(reports.at(-1).canZoomOut, false)
    assertClose(frame.canvas.getBoundingClientRect(), {
        left: 150,
        top: 125,
        width: 200,
        height: 150
    })
})

test('a pinch continues after the touched SVG was replaced', () => {
    const { frame, zoom } = createViewport()
    const detached = new FakeNode()
    frame.touch('touchstart', [finger(0, 200, 200, detached)])
    frame.touch(
        'touchstart',
        [finger(0, 200, 200, detached), finger(1, 300, 200, detached)],
        [1]
    )
    // These events reach only the old node, not the frame.
    detached.touch('touchmove', [finger(0, 200, 200), finger(1, 350, 200)])
    assert.equal(zoom.value, 150)
    detached.touch('touchend', [], [0, 1])
    assert.equal(frame.canvas.style.transform, '')
    assert.equal(detached.listenerCount, 0)
})

test('one finger and fingers outside the frame leave the zoom alone', () => {
    const { frame, zoom } = createViewport()
    frame.touch('touchstart', [finger(7, 10, 10), finger(0, 200, 200)], [0])
    const move = frame.touch('touchmove', [
        finger(7, 10, 10),
        finger(0, 320, 200)
    ])
    assert.equal(move.defaultPrevented, false)
    assert.equal(zoom.value, 100)
})

test('Ctrl plus wheel zooms at the pointer while plain scrolling stays native', (t) => {
    t.mock.timers.enable({ apis: ['setTimeout'] })
    const { frame, zoom } = createViewport()
    const point = { x: 180, y: 160 }
    const before = frame.boardSpot(point)
    const wheel = (options) =>
        frame.dispatch('wheel', {
            clientX: point.x,
            clientY: point.y,
            deltaMode: 0,
            ...options
        })

    assert.equal(wheel({ deltaY: -40 }).defaultPrevented, false)
    assert.equal(zoom.value, 100)

    for (let i = 0; i < 10; i++) {
        const event = wheel({ deltaY: -5, ctrlKey: true })
        assert.equal(event.defaultPrevented, true)
    }
    assert.equal(Math.round(zoom.value), 165)
    assertClose(frame.boardSpot(point), before)
    t.mock.timers.tick(500)
    assert.equal(frame.canvas.style.transform, '')
    assertClose(frame.boardSpot(point), before)
})

test('Safari trackpad gestures zoom at the pointer', () => {
    const { frame, zoom } = createViewport()
    const point = { clientX: 200, clientY: 200 }
    frame.dispatch('gesturestart', { ...point, scale: 1 })
    const change = frame.dispatch('gesturechange', { ...point, scale: 1.6 })
    frame.dispatch('gestureend', { ...point, scale: 1.6 })
    assert.equal(change.defaultPrevented, true)
    assert.equal(zoom.value, 160)
    assert.equal(frame.canvas.style.transform, '')
})

test('zoom buttons use 25 percent steps and continue from a pinch', () => {
    const { frame, zoom } = createViewport()
    zoom.zoomIn()
    assert.equal(zoom.value, 125)
    assertClose(frame.boardSpot({ x: 250, y: 200 }), { x: 0.5, y: 0.5 })
    zoom.fit()
    pinch(frame, 100, 137)
    zoom.zoomIn()
    assert.equal(zoom.value, 150)
    zoom.fit()
    pinch(frame, 100, 137)
    zoom.zoomOut()
    assert.equal(zoom.value, 125)
    zoom.fit()
    assert.equal(zoom.value, 100)
    assert.deepEqual([frame.scrollLeft, frame.scrollTop], [0, 0])
})

test('a second finger or a cancelled pointer releases a dragged badge', () => {
    globalThis.Element = FakeNode
    const canvas = new FakeNode()
    const documentRef = new FakeNode()
    documentRef.querySelector = () => null
    const scene = { getScreenCTM: () => ({ inverse: () => null }) }
    const svg = {
        createSVGPoint: () => ({
            matrixTransform() {
                return { x: this.x, y: this.y }
            }
        })
    }
    canvas.querySelector = (selector) => (selector === 'svg' ? svg : scene)
    const badge = new FakeNode()
    badge.closest = () => ({ getAttribute: () => 'badge-1' })
    const elsewhere = new FakeNode()
    elsewhere.closest = () => null
    const moves = []
    new BadgeControls(documentRef, { canvasNode: canvas }).bindBadgeMove(
        (id, point) => moves.push([id, point.x])
    )
    const send = (type, pointerId, clientX, target = badge) => {
        const event = { pointerId, clientX, clientY: 0, target }
        if (type === 'pointerdown') canvas.dispatch(type, event)
        documentRef.dispatch(type, event)
    }

    send('pointerdown', 1, 0)
    send('pointermove', 1, 5)
    assert.deepEqual(moves, [['badge-1', 5]])

    send('pointerdown', 2, 50, elsewhere)
    send('pointermove', 1, 9)
    send('pointermove', 2, 60)
    assert.equal(moves.length, 1)

    send('pointerdown', 3, 0)
    send('pointercancel', 3, 0)
    send('pointermove', 3, 8)
    assert.equal(moves.length, 1)
})

test('the viewport leaves pinching to the app and keeps touch scrolling', async () => {
    const css = await readFile(
        new URL('src/styles/15-editor.css', root),
        'utf8'
    )
    const viewport = css.match(/\n\.viewport \{[^}]*\}/)?.[0] || ''
    assert.match(viewport, /touch-action:\s*pan-x pan-y/)
    const shell = await readFile(
        new URL('src/ui/StylerShell.mjs', root),
        'utf8'
    )
    assert.match(shell, /\.bindGestures\(\)/)
})

/**
 * Creates a bound zoom controller with a 400 by 300 pixel frame.
 * @returns {{ frame: FakeFrame, zoom: ViewportZoom, reports: object[] }}
 */
function createViewport() {
    const frame = new FakeFrame()
    const reports = []
    const zoom = new ViewportZoom({
        frame,
        canvas: frame.canvas,
        onChange: (state) => reports.push(state)
    })
    zoom.bindGestures()
    zoom.fit()
    return { frame, zoom, reports }
}

/**
 * Performs a complete horizontal pinch in the middle of the frame.
 * @param {FakeFrame} frame
 * @param {number} from
 * @param {number} to
 * @returns {void}
 */
function pinch(frame, from, to) {
    const pair = (distance) => [
        finger(0, 250 - distance / 2, 200),
        finger(1, 250 + distance / 2, 200)
    ]
    frame.touch('touchstart', pair(from), [0, 1])
    frame.touch('touchmove', pair(to))
    frame.touch('touchend', [], [0, 1])
}

/**
 * Creates one touch point.
 * @param {number} identifier
 * @param {number} clientX
 * @param {number} clientY
 * @param {FakeNode | null} target
 * @returns {object}
 */
function finger(identifier, clientX, clientY, target = null) {
    return { identifier, clientX, clientY, target }
}

/**
 * Compares numeric properties with room for floating-point rounding.
 * @param {object} actual
 * @param {object} expected
 * @returns {void}
 */
function assertClose(actual, expected) {
    for (const [key, value] of Object.entries(expected)) {
        assert.ok(
            Math.abs(actual[key] - value) < 0.001,
            `${key}: ${actual[key]} should be ${value}`
        )
    }
}

/** Event target that supports the listener options used by the gestures. */
class FakeNode {
    #listeners = []

    /** Number of registered listeners. */
    get listenerCount() {
        return this.#listeners.length
    }

    /** Registers a listener once and removes it when its signal aborts. */
    addEventListener(type, listener, { signal } = {}) {
        const matches = (entry) =>
            entry.type === type && entry.listener === listener
        if (this.#listeners.some(matches)) return

        this.#listeners.push({ type, listener })
        signal?.addEventListener('abort', () => {
            this.#listeners = this.#listeners.filter((entry) => !matches(entry))
        })
    }

    /** Sends an event to this node and returns it. */
    dispatch(type, init = {}) {
        const event = {
            type,
            cancelable: true,
            defaultPrevented: false,
            preventDefault() {
                this.defaultPrevented = true
            },
            ...init
        }
        for (const entry of [...this.#listeners])
            if (entry.type === type) entry.listener(event)
        return event
    }

    /** Sends the active touches together with the ids that changed. */
    touch(type, touches, changed = touches.map((item) => item.identifier)) {
        const active = touches.map((item) => ({
            ...item,
            target: item.target || this
        }))
        return this.dispatch(type, {
            touches: active,
            changedTouches: changed.map(
                (identifier) =>
                    active.find((item) => item.identifier === identifier) || {
                        identifier,
                        target: this
                    }
            )
        })
    }
}

/** Frame with the grid layout, scroll limits and transforms of the editor. */
class FakeFrame extends FakeNode {
    clientWidth = 400
    clientHeight = 300
    #scroll = { x: 0, y: 0 }
    #properties = new Map()

    /** Creates the frame and its canvas. */
    constructor() {
        super()
        this.style = {
            setProperty: (name, value) => this.#properties.set(name, value),
            getPropertyValue: (name) => this.#properties.get(name) || ''
        }
        this.canvas = new FakeNode()
        this.canvas.style = { transform: '' }
        this.canvas.getBoundingClientRect = () => this.#boardRect()
    }

    /** Layout scale from the custom property. */
    get #scale() {
        return Number(this.#properties.get('--scale') || 1)
    }

    /** Horizontal scroll position. */
    get scrollLeft() {
        return this.#scroll.x
    }

    set scrollLeft(value) {
        this.#scroll.x = this.#limit(value, this.clientWidth)
    }

    /** Vertical scroll position. */
    get scrollTop() {
        return this.#scroll.y
    }

    set scrollTop(value) {
        this.#scroll.y = this.#limit(value, this.clientHeight)
    }

    /** Limits a scroll position to the available range. */
    #limit(value, size) {
        const end = Math.max(0, size * (this.#scale - 1))
        return Math.min(end, Math.max(0, value))
    }

    /** Position of the frame on the screen. */
    getBoundingClientRect() {
        return { left: 50, top: 50, width: 400, height: 300 }
    }

    /** Relative board position below a screen point. */
    boardSpot({ x, y }) {
        const rect = this.#boardRect()
        return {
            x: (x - rect.left) / rect.width,
            y: (y - rect.top) / rect.height
        }
    }

    /** Screen position of the board including scroll and transform. */
    #boardRect() {
        const [x, y, factor] = this.canvas.style.transform
            ? this.canvas.style.transform
                  .match(/-?[\d.]+(?:e-?\d+)?/g)
                  .map(Number)
            : [0, 0, 1]
        const free = Math.max(0, 1 - this.#scale) / 2
        return {
            left: 50 + this.clientWidth * free - this.#scroll.x + x,
            top: 50 + this.clientHeight * free - this.#scroll.y + y,
            width: this.clientWidth * this.#scale * factor,
            height: this.clientHeight * this.#scale * factor
        }
    }
}
