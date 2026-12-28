// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readdir, readFile } from 'node:fs/promises'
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
        /class="board-outline(?: [^"]*)?"[^>]*data-element-key="pcb-board-outline"[^>]*fill="#001023"/u
    )
    assert.match(kicad, /class="[^"]*pcb-track[^"]*"[^>]*stroke="#c83434"/u)
    assert.match(kicad, /class="[^"]*pcb-fill[^"]*"[^>]*fill="#c83434"/u)
    assert.match(kicad, /class="pcb-via__pad"[^>]*fill="#c83434"/u)
    assert.match(kicad, /class="pcb-pad__ring"[^>]*fill="#c83434"/u)
    assert.match(kicad, /class="pcb-pad__hole"[^>]*fill="#001023"/u)
})

test('Altium preset shows native signal, overlay and multilayer colors on both sides', () => {
    const board = createTwoSidedAltiumBoard()
    for (const side of ['front', 'back']) {
        const svg = AltiumPcbSvgRenderer.render(board, {
            side,
            renderPreset: 'altium',
            layerStyles: {
                traces: { visible: false },
                pads: { visible: false },
                silkscreen: { borderWidth: 3 }
            }
        })
        assert.match(svg, /pcb-svg--altium-preview/u)
        assert.match(svg, /class="board-outline [^"]*"[^>]*fill="#000000"/u)
        assert.match(
            svg,
            /class="pcb-track [^"]+"[^>]*data-layer-id="1"[^>]*stroke="#ff0000"/u
        )
        assert.match(
            svg,
            /class="pcb-track [^"]+"[^>]*data-layer-id="32"[^>]*stroke="#0000ff"/u
        )
        const rings = [
            ...svg.matchAll(/class="pcb-pad__ring"[^>]*fill="([^"]+)"/gu)
        ]
        assert.deepEqual(
            rings.map((ring) => ring[1]).sort(),
            [side === 'front' ? '#ff0000' : '#0000ff', '#c0c0c0'].sort()
        )
        assert.match(svg, /class="pcb-via__pad"[^>]*fill="#c0c0c0"/u)
        assert.match(svg, /class="pcb-pad__hole"[^>]*fill="#00908c"/u)
        assert.match(svg, /class="pcb-via__hole"[^>]*fill="#816100"/u)
        assert.equal(
            svg.match(/class="pcb-footprint-track"[^>]*stroke="([^"]+)"/u)?.[1],
            side === 'front' ? '#ffff00' : '#808000'
        )
        assert.match(
            svg,
            /class="pcb-pad-layers" clip-path="url\(#pcb-board-clip\)"/u
        )
        assert.ok(
            svg.indexOf('class="pcb-pad__hole"') >
                svg.indexOf('class="pcb-footprints"')
        )
    }
})

test('Altium copper keeps its real colors after mirroring and ignores manual alpha and widths', () => {
    const board = createTwoSidedAltiumBoard()
    for (const side of ['front', 'back']) {
        const options = { side, renderPreset: 'kicad' }
        const svg = AltiumPcbSvgRenderer.render(board, options)
        const custom = AltiumPcbSvgRenderer.render(board, {
            ...options,
            layerStyles: {
                board: { visible: false, fillOpacity: 0.1 },
                pads: { fillOpacity: 0.25, borderWidth: 0.9 },
                traces: { visible: false, borderWidth: 2 },
                zones: { fillOpacity: 0 }
            }
        })
        assert.equal(custom, svg)
        assert.match(
            svg,
            /class="pcb-track [^"]+"[^>]*data-layer-id="1"[^>]*stroke="#c83434"/u
        )
        assert.match(
            svg,
            /class="pcb-track [^"]+"[^>]*data-layer-id="32"[^>]*stroke="#4d7fc4"/u
        )
        assert.match(
            svg,
            /class="board-outline board-outline--stroke [^"]+"[^>]*stroke="#d0d2cd"/u
        )
        assert.match(svg, /class="pcb-via__hole"[^>]*fill="#e3b72e"/u)
        const copper = side === 'front' ? '#c83434' : '#4d7fc4'
        for (const pad of svg.matchAll(
            /class="pcb-pad__ring"[^>]*fill="([^"]+)"/gu
        )) {
            assert.equal(pad[1], copper)
        }
    }
})

test('A bottom-only Altium track keeps its layer color even if classified as surface', () => {
    const board = createAltiumBoard()
    Object.assign(board.pcb.tracks[0], { layerId: 32, layerCode: 32 })
    board.pcb.fills.push({ ...board.pcb.fills[0], layerId: 2, layerCode: 2 })
    for (const side of ['front', 'back']) {
        const svg = AltiumPcbSvgRenderer.render(board, {
            side,
            renderPreset: 'kicad'
        })
        assert.match(
            svg,
            /class="pcb-track pcb-track--surface"[^>]+stroke="#4d7fc4"/u
        )
        assert.match(
            svg,
            /class="pcb-fill [^"]+"[^>]+data-layer-id="1"[^>]+fill="#c83434"/u
        )
        assert.match(
            svg,
            /class="pcb-fill [^"]+"[^>]+data-layer-id="2"[^>]+fill="#7fc87f"/u
        )
    }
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
        /class="pcb-footprint-track"[^>]*data-layer-id="34"[^>]*stroke="#e8b2a7"/u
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

test('Altium legends keep the font of the board file in every 2D profile', async () => {
    const board = createAltiumBoard()
    board.pcb.primitiveLayers = [{ layerId: 33, name: 'Top Overlay' }]
    board.pcb.texts = [
        {
            layerId: 33,
            x: 100,
            y: 120,
            height: 70,
            text: 'connect.theWorld()',
            fontType: 1,
            fontFamily: 'Consolas',
            fontWeight: 700,
            fontMetrics: { emScaleFromPcbHeight: 0.854 }
        }
    ]
    for (const renderPreset of ['manual', 'kicad', 'altium']) {
        const tag = AltiumPcbSvgRenderer.render(board, { renderPreset }).match(
            /<text class="pcb-text [^>]*>(?=connect\.theWorld\(\)<)/u
        )?.[0]
        assert.ok(tag, renderPreset)
        assert.match(tag, /font-size="59\.78"/u)
        assert.match(tag, /font-family="Consolas"/u)
    }

    // Any stylesheet rule wins over these attributes and would resize or
    // replace the legend in the app while the exported SVG stays correct.
    const styles = new URL('../src/styles/', import.meta.url)
    for (const file of await readdir(styles)) {
        const css = await readFile(new URL(file, styles), 'utf8')
        const rules = css
            .replace(/\/\*[\s\S]*?\*\//gu, '')
            .matchAll(/([^{}]+)\{([^{}]*)\}/gu)
        for (const [, selector, declarations] of rules) {
            if (!/\.pcb-text(?![\w-])/u.test(selector)) continue
            assert.doesNotMatch(declarations, /(?:^|[;\s])font(?:-|:)/u, file)
        }
    }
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
