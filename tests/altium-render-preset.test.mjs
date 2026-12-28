// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { AltiumPcbSvgRenderer } from '../src/ui/AltiumPcbSvgRenderer.mjs'
import {
    createAltiumBoard,
    createTwoSidedAltiumBoard
} from './altium-board-fixtures.mjs'

test('AltiumPcbSvgRenderer applies the KiCad preview render preset', () => {
    const renderer = new AltiumPcbSvgRenderer()
    const manual = renderer.render(createAltiumBoard(), {
        layerStyles: {
            traces: { visible: false },
            zones: { visible: false },
            vias: { visible: false }
        },
        renderPreset: 'manual'
    })
    const kicad = renderer.render(createAltiumBoard(), {
        layerStyles: {
            traces: { visible: false },
            zones: { visible: false },
            vias: { visible: false }
        },
        renderPreset: 'kicad'
    })

    assert.doesNotMatch(manual, /pcb-svg--kicad-preview/u)
    assert.match(kicad, /pcb-svg--kicad-preview/u)
    assert.doesNotMatch(kicad, /class="pcb-render-background"/u)
    assert.match(
        kicad,
        /class="board-outline(?: [^"]*)?"[^>]*data-element-key="pcb-board-outline"[^>]*fill="#df8060"/u
    )
    assert.match(kicad, /class="[^"]*pcb-track[^"]*"[^>]*stroke="#fff0a2"/u)
    assert.match(kicad, /class="[^"]*pcb-fill[^"]*"[^>]*fill="#df8060"/u)
    assert.match(kicad, /class="pcb-via__pad"[^>]*fill="#f2c843"/u)
    assert.match(kicad, /class="pcb-pad__ring"[^>]*fill="#fff0a2"/u)
    assert.match(kicad, /class="pcb-pad__hole"[^>]*fill="#061326"/u)
})

test('Altium assembly excludes auxiliary layers and keeps the selected silkscreen independent of routed copper', () => {
    const board = createTwoSidedAltiumBoard()
    board.pcb.pads[0].hasTopPasteMaskOpening = true
    board.pcb.pads[0].hasTopSolderMaskOpening = true
    const front = AltiumPcbSvgRenderer.render(board, {
        layerStyles: {
            traces: { visible: false },
            silkscreen: { borderColor: '#566778' }
        }
    })
    const back = AltiumPcbSvgRenderer.render(board, {
        side: 'back',
        renderPreset: 'kicad'
    })
    const hidden = AltiumPcbSvgRenderer.render(board, {
        layerStyles: { silkscreen: { visible: false } }
    })
    for (const markup of [front, back]) {
        assert.doesNotMatch(
            markup,
            /pcb-detail-layers|pcb-pad-mask-layers|pcb-semantic-metadata/u
        )
        assert.doesNotMatch(
            markup,
            /class="pcb-footprint-track"[^>]*display="none"/u
        )
    }
    assert.match(
        front,
        /class="pcb-footprint-track"[^>]*data-layer-id="33"[^>]*stroke="#566778"/u
    )
    assert.match(front, /class="pcb-track [^"]+"[^>]*display="none"/u)
    assert.doesNotMatch(front, /data-layer-id="34"/u)
    assert.match(
        back,
        /class="pcb-footprint-track"[^>]*data-layer-id="34"[^>]*stroke="#f26b6b"/u
    )
    assert.doesNotMatch(back, /data-layer-id="33"/u)
    assert.match(hidden, /class="pcb-footprint-track"[^>]*display="none"/u)
})

test('Altium inverted legends retain black mask glyphs even when they match a designator', () => {
    const board = createAltiumBoard()
    board.pcb.primitiveLayers = [{ layerId: 33, name: 'Top Overlay' }]
    board.pcb.texts = [
        {
            layerId: 33,
            x: 100,
            y: 120,
            height: 24,
            text: 'U1',
            isInverted: true
        }
    ]
    const markup = AltiumPcbSvgRenderer.render(board, {
        layerStyles: { silkscreen: { fillColor: '#aa9900' } }
    })
    assert.match(
        markup,
        /<g class="pcb-text [^"]*pcb-text--inverted"[^>]*fill="#aa9900"/u
    )
    assert.match(
        markup,
        /class="pcb-text__knockout-glyphs"[^>]*fill="#000"[^>]*>U1<\/text>/u
    )
})

test('Altium silkscreen regions render once even without any copper regions', () => {
    const board = createAltiumBoard()
    board.pcb.primitiveLayers = [{ layerId: 33, name: 'Top Overlay' }]
    board.pcb.regions = [
        {
            layerId: 33,
            layerCode: 33,
            points: [
                { x: 100, y: 100 },
                { x: 110, y: 100 },
                { x: 110, y: 110 }
            ],
            holes: []
        }
    ]
    const markup = AltiumPcbSvgRenderer.render(board, {
        layerStyles: { silkscreen: { fillColor: '#765432' } }
    })
    assert.equal(markup.match(/class="pcb-footprint-region"/gu)?.length, 1)
    assert.match(markup, /class="pcb-footprint-region"[^>]*fill="#765432"/u)
})

test('Altium assembly excludes off-board mechanical captions without dropping edge legends', () => {
    const board = createAltiumBoard()
    board.pcb.primitiveLayers = [
        { layerId: 33, name: 'Top Overlay' },
        { layerId: 71, name: 'Mechanical 15' },
        { layerId: 73, name: 'Drill Drawing' }
    ]
    board.pcb.texts = [
        { layerId: 33, x: -2, y: 120, height: 24, text: 'USB' },
        { layerId: 71, x: 100, y: 180, height: 24, text: 'Header' },
        { layerId: 71, x: 100, y: 700, height: 24, text: 'Assembly drawing' },
        { layerId: 73, x: 1200, y: 20, height: 24, text: '.Legend' }
    ]
    const markup = AltiumPcbSvgRenderer.render(board)
    assert.match(markup, />USB<\/text>/u)
    assert.match(markup, />Header<\/text>/u)
    assert.doesNotMatch(markup, /Assembly drawing|\.Legend/u)
})
