// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'

/** Provides board geometry and deliberately private source data. */
function createBoardState() {
    return new AppState({
        board: {
            bounds: { minX: 2, minY: 3, maxX: 12, maxY: 13 },
            footprints: [{ id: 'a', reference: 'R1', side: 'back' }]
        },
        sourceFormat: 'kicad',
        sourceFileName: 'board.kicad_pcb',
        boardSource: 'private source',
        sourceBytes: new Uint8Array([0, 1, 2]),
        modelAssets: [{ name: 'private.step', bytes: new Uint8Array([3]) }]
    })
}

test('public state follows the current view and uses source drawing units without exposing file data', () => {
    const state = createBoardState()
    const controller = new AppController({ state, view: {} })
    const flat = controller.getPublicState()
    assert.equal(flat.sourceFormat, 'kicad')
    assert.equal(flat.coordinateUnit, 'mm')
    assert.equal(flat.activeView, '2d')
    assert.equal(flat.visibleSide, 'front')
    assert.doesNotMatch(
        JSON.stringify(flat),
        /boardSource|sourceBytes|modelAssets|private/
    )
    let camera = 'back'
    controller.setStudioPlane(() => camera)
    state.setValue('studio', { brightness: 142 })
    const scene = controller.getPublicState()
    assert.equal(scene.activeView, '3d')
    assert.equal(scene.side, 'front')
    assert.equal(scene.visibleSide, 'back')
    assert.equal(scene.studio.brightness, 142)
    camera = 'front'
    assert.equal(controller.getPublicState().visibleSide, 'front')
    controller.setStudioPlane(null)
    assert.equal(controller.getPublicState().activeView, '2d')
})

test('an empty session rejects board annotations and image exports without changing state', async () => {
    const state = new AppState()
    const controller = new AppController({ state, view: {} })
    const empty = controller.getPublicState()
    assert.equal(empty.loaded, false)
    assert.equal(empty.sourceFormat, '')
    assert.equal(empty.coordinateUnit, null)
    assert.throws(() => controller.toggleFootprintHighlight('a'), /board/i)
    assert.throws(() => controller.clearHighlights(), /board/i)
    assert.throws(() => controller.addBadge(), /board/i)
    assert.throws(() => controller.updateBadge('a', { text: 'X' }), /board/i)
    assert.throws(() => controller.removeBadge('a'), /board/i)
    assert.throws(() => controller.exportSvgForAgent(), /board/i)
    await assert.rejects(controller.exportPngForAgent(), /board/i)
    assert.deepEqual(controller.getPublicState(), empty)
})

test('annotation commands reject stale targets after a board switch and accept the current ids', () => {
    const state = createBoardState()
    const controller = new AppController({ state, view: {} })
    const { badge } = controller.addBadge()
    controller.toggleFootprintHighlight('a')
    state.patch({
        sourceFormat: 'altium',
        board: {
            kind: 'pcb',
            fileType: 'PcbDoc',
            pcb: {
                components: [
                    { componentKey: 'b', designator: 'R1', layer: 'Bottom' }
                ]
            }
        }
    })
    const current = controller.getPublicState()
    assert.equal(current.sourceFormat, 'altium')
    assert.equal(current.coordinateUnit, 'mil')
    assert.throws(() => controller.toggleFootprintHighlight('a'), /footprint/i)
    assert.throws(() => controller.updateBadge(badge.id, { x: 2 }), /badge/i)
    assert.throws(() => controller.removeBadge(badge.id), /badge/i)
    assert.deepEqual(controller.getPublicState(), current)
    const { id } = current.footprints[0]
    assert.deepEqual(
        controller.toggleFootprintHighlight(id).highlightedFootprints,
        [id]
    )
    assert.deepEqual(controller.clearHighlights().highlightedFootprints, [])
})
