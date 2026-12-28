// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { StudioPointer } from '../src/three/StudioPointer.mjs'

/** Simulate the stable mount after its badge DOM has been redrawn. */
function viewport(badgeId) {
    const node = new EventTarget()
    const toggles = [],
        moves = [],
        picks = []
    let capture
    node.getBoundingClientRect = () => ({
        left: 100,
        top: 50,
        width: 200,
        height: 100
    })
    node.closest = () => (badgeId ? { dataset: { badgeId } } : null)
    node.setPointerCapture = (id) => {
        capture = id
    }
    node.hasPointerCapture = (id) => capture === id
    node.releasePointerCapture = () => {
        capture = undefined
    }
    const pointer = new StudioPointer(node, {
        pick(position) {
            picks.push(position)
            return 'U1'
        },
        toggle(id) {
            toggles.push(id)
        },
        badge(id) {
            return { id, x: 8, y: 7, side: 'back' }
        },
        point({ x, y }, side) {
            assert.equal(side, 'back')
            return { x: x * 100, y: y * 50 }
        },
        move(id, position) {
            moves.push({ id, position })
        }
    })
    /** Press the primary finger near the center, optionally adding another one. */
    function fire(type, clientX = 200, clientY = 100, pointerId = 1) {
        node.dispatchEvent(
            Object.assign(new Event(type), {
                pointerId,
                isPrimary: pointerId === 1,
                pointerType: 'touch',
                button: 0,
                clientX,
                clientY
            })
        )
    }
    return { pointer, node, toggles, moves, picks, fire }
}

test('A tap selects once. An orbit, pinch, cancellation or disposed view cannot toggle a component', () => {
    const { pointer, toggles, picks, fire } = viewport()
    fire('pointerdown', 149, 75)
    fire('pointerup', 150, 75)
    fire('pointerdown')
    fire('pointermove', 220)
    fire('pointerup')
    fire('pointerdown')
    fire('pointerdown', 155, 102, 2)
    fire('pointerup', 155, 102, 2)
    fire('pointerup')
    fire('pointerdown')
    fire('pointercancel')
    fire('pointerup')
    pointer.dispose()
    fire('pointerdown')
    fire('pointerup')
    assert.deepEqual(toggles, ['U1'])
    assert.deepEqual(picks, [{ x: -0.5, y: 0.5 }])
})

test('A badge drag keeps the original grab offset and releases capture on cancellation', () => {
    const { node, pointer, moves, picks, fire } = viewport('B')
    fire('pointerdown', 150, 75)
    assert.equal(node.hasPointerCapture(1), true)
    fire('pointermove', 175, 100)
    fire('pointercancel')
    assert.equal(node.hasPointerCapture(1), false)
    fire('pointermove', 250, 125)
    fire('pointerup')
    assert.deepEqual(moves, [{ id: 'B', position: { x: 33, y: -18 } }])
    assert.deepEqual(picks, [])
    pointer.dispose()
})
