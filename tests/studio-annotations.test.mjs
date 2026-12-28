// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { AppView } from '../src/ui/AppView.mjs'

const kicad = {
    bounds: { minX: 10, minY: 20, maxX: 50, maxY: 60 },
    footprints: [{ id: 'C1', reference: 'C1', side: 'front' }]
}

test('Badges use the live camera face and preserve 2D and explicit placement', () => {
    const state = new AppState({ board: kicad, side: 'back' })
    const controller = new AppController({ state, view: {} })
    let camera = 'front'
    controller.setStudioPlane(() => camera)
    assert.deepEqual(controller.addBadge().badge, {
        id: 'badge-1',
        text: '1',
        x: 30,
        y: 40,
        rotation: 0,
        side: 'front'
    })
    camera = 'back'
    const second = controller.addBadge().badge
    assert.deepEqual(second, {
        id: 'badge-2',
        text: '2',
        x: 30,
        y: 40,
        rotation: 0,
        side: 'back'
    })
    assert.deepEqual(
        controller.addBadge({
            side: 'front',
            text: 'TP',
            x: 0,
            y: 12,
            rotation: 90
        }).badge,
        {
            id: 'badge-3',
            text: 'TP',
            x: 0,
            y: 12,
            rotation: 90,
            side: 'front'
        }
    )
    camera = 'front'
    controller.setStudioPlane(null)
    assert.deepEqual(controller.addBadge().badge, {
        id: 'badge-4',
        text: '3',
        x: 34,
        y: 44,
        rotation: 0,
        side: 'back'
    })
})

test('Successive Altium badges have the same physical spacing as KiCad badges', () => {
    const board = {
        kind: 'pcb',
        fileType: 'PcbDoc',
        pcb: {
            boardOutline: {
                minX: 100,
                minY: 200,
                widthMil: 1000,
                heightMil: 1500
            }
        }
    }
    const state = new AppState({ board, sourceFormat: 'altium' })
    const controller = new AppController({ state, view: {} })
    controller.setStudioPlane(() => 'front')
    const first = controller.addBadge().badge
    const second = controller.addBadge().badge
    assert.equal(first.x, 600)
    assert.equal(first.y, 950)
    assert.equal(second.x, 600 + (4 * 1000) / 25.4)
    assert.equal(second.y, 950 + (4 * 1000) / 25.4)
})

/** Detect accidental reads of the lazy source file during frequent pointer events. */
class ObservedState extends AppState {
    reads = 0

    /** Count accesses while keeping the real snapshot and its byte getter intact. */
    getSnapshot() {
        return new Proxy(super.getSnapshot(), {
            get: (target, key) => {
                if (key === 'sourceBytes') this.reads++
                return target[key]
            }
        })
    }
}

/** Minimal text container for the hover panel and component info rows. */
class TextNode {
    textContent = ''
    /** Register child text like a DOM node. */
    append(...children) {
        this.textContent += children.map((node) => node.textContent).join(' ')
    }
    /** Replace the hover panel's previous contents. */
    replaceChildren(node) {
        this.textContent = node.textContent
    }
}

test('Studio edits refresh shared controls and defer SVG work until returning to 2D', async () => {
    const state = new ObservedState({
        board: kicad,
        sourceBytes: new Uint8Array([0, 1])
    })
    const hover = new TextNode()
    const highlights = new TextNode()
    const nodes = {
        '#highlightSummary': highlights,
        '#hoveredComponentInfo': hover
    }
    const view = new AppView({
        documentElement: { lang: 'en', dataset: {} },
        querySelector: (key) => nodes[key] ?? null,
        querySelectorAll: () => [],
        addEventListener: () => {},
        createElement: () => new TextNode()
    })
    const requests = []
    const renderer = {
        /** Delay the worker response until the tab and annotations have changed. */
        renderAsync(board, options) {
            const { promise, resolve } = Promise.withResolvers()
            requests.push({ options, resolve })
            return promise
        }
    }
    const controller = new AppController({ state, view, renderer })
    await controller.init()
    assert.equal(requests.length, 1)
    const reads = state.reads
    controller.setStudioPlane(() => 'front')
    const { badge } = controller.addBadge()
    controller.moveBadge(badge.id, { x: 25, y: 30 })
    controller.moveBadge(badge.id, { x: NaN, y: 20 })
    controller.toggleFootprintHighlight('C1')
    state.setValue('hoveredFootprintId', 'C1')
    state.setValue('highlightColor', '#112233')

    requests[0].resolve('<svg>stale</svg>')
    await new Promise((resolve) => setImmediate(resolve))
    assert.match(hover.textContent, /C1/)
    assert.equal(highlights.textContent, '1 highlighted component')
    assert.equal(state.reads, reads)
    assert.equal(requests.length, 1)

    controller.setStudioPlane(null)
    controller.setStudioPlane(null)
    assert.equal(requests.length, 2)
    const { options, resolve } = requests[1]
    assert.equal(options.hoveredFootprintId, '')
    assert.deepEqual(options.highlightedFootprints, ['C1'])
    assert.equal(options.highlightColor, '#112233')
    assert.deepEqual(options.badges, [{ ...badge, x: 25, y: 30 }])
    resolve('<svg/>')
    await new Promise((resolve) => setImmediate(resolve))
    assert.doesNotMatch(hover.textContent, /C1/)
})
