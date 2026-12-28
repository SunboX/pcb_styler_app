// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { access } from 'node:fs/promises'
import test from 'node:test'
import { deflateSync, strToU8 } from 'fflate'
import { AppState } from '../src/core/AppState.mjs'
import { BoardSources } from '../src/core/BoardSources.mjs'
import { ViewLink } from '../src/core/ViewLink.mjs'
import { StylePresets } from '../src/ui/StylePresets.mjs'

const origin = 'https://pcb-styler.app/'
const footprints = [
    { id: 'footprint:U1:0', reference: 'U1' },
    { id: 'footprint:R1:1', reference: 'R1' },
    { id: 'footprint:R1:2', reference: 'R1' }
]
const place = { view: '2d', panel: 'colors', camera: 'isometric' }

/** Write a link for the given state. */
function write(patch, source = { demo: 'kicad' }, where = place) {
    const state = new AppState()
    const snapshot = state.patch({ board: {}, ...patch })
    const href = ViewLink.write(origin, {
        source,
        place: where,
        snapshot,
        footprints
    })
    return { href, snapshot }
}

/** Open a link the way the editor does. */
function open(href) {
    const link = ViewLink.read(href)
    return new AppState().patch({
        ...ViewLink.settings(link, footprints),
        board: {}
    })
}

/** Build a link with arbitrary packed edits. */
function pack(value) {
    const text = Buffer.from(
        deflateSync(strToU8(JSON.stringify(value)))
    ).toString('base64url')
    return origin + '?demo=kicad#edits=' + text
}

test('the query names the example, tab, panel, side and selection as in ECAD Forge', () => {
    const { href } = write(
        {
            side: 'back',
            renderPreset: 'altium',
            layerStyles: StylePresets.create('jade'),
            highlightedFootprints: ['footprint:U1:0', 'footprint:R1:2']
        },
        { demo: 'kicad' },
        { view: '3d', panel: 'lights', camera: 'bottom' }
    )
    const url = new URL(href)
    assert.deepEqual(
        [...url.searchParams],
        [
            ['demo', 'kicad'],
            ['view', '3d'],
            ['panel', 'lights'],
            ['camera', 'bottom'],
            ['side', 'back'],
            ['profile', 'altium'],
            ['scheme', 'jade'],
            ['component', 'U1'],
            // Two parts are called R1, so the id tells them apart.
            ['component', 'footprint:R1:2']
        ]
    )
    assert.equal(url.hash, '')
    assert.deepEqual(ViewLink.read(href).place, {
        view: '3d',
        panel: 'lights',
        camera: 'bottom'
    })
})

test('an untouched example has a short address', () => {
    const { href } = write({ layerStyles: StylePresets.create('copper') })
    assert.equal(href, origin + '?demo=kicad&view=2d&scheme=copper')
})

test('a link restores every setting that a project ZIP would keep', () => {
    const variants = [
        {},
        { layerStyles: StylePresets.create('graphite') },
        { studio: { linked: false, renderPreset: 'kicad' } },
        { studio: { surface: '#123456', background: '#ffffff', angle: 20 } },
        {
            studio: {
                coveredTracks: true,
                components: false,
                solder: false,
                shadows: false,
                exportAnnotations: false
            }
        },
        {
            side: 'back',
            renderPreset: 'kicad',
            layerStyles: {
                traces: { visible: true, borderWidth: 0.4 },
                zones: { fillOpacity: 0.35 }
            },
            highlightedFootprints: ['footprint:R1:1', 'footprint:U1:0'],
            highlightColor: '#00ff00',
            badgeStyle: { scale: 1.5, shadowOpacity: 0.4 },
            badges: [
                { id: 'badge-1', text: '1', x: 12.5, y: -3.125, side: 'back' },
                {
                    id: 'badge-2',
                    text: 'Größe <b>&"',
                    x: 0,
                    y: 4,
                    rotation: 90
                }
            ]
        }
    ]
    for (const patch of variants) {
        const { href, snapshot } = write(patch)
        const restored = open(href)
        for (const key of [
            'side',
            'renderPreset',
            'layerStyles',
            'studio',
            'highlightedFootprints',
            'highlightColor',
            'badgeStyle',
            'badges'
        ])
            assert.deepEqual(restored[key], snapshot[key], key)
    }
})

test('file names, badge texts and large selections stay out of the query', () => {
    const { href } = write(
        {
            badges: [{ id: 'a', text: 'Secret', x: 1, y: 2 }]
        },
        { document: 'customer board.kicad_pcb' }
    )
    const url = new URL(href)
    assert.doesNotMatch(url.search, /customer|edits|Secret/)
    assert.equal(
        ViewLink.read(href).source.document,
        'customer board.kicad_pcb'
    )

    const parts = Array.from({ length: 900 }, (_, index) => ({
        id: 'footprint:C' + index,
        reference: 'C' + index
    }))
    const snapshot = new AppState().patch({
        board: {},
        highlightedFootprints: parts.map(({ id }) => id)
    })
    const large = ViewLink.write(origin, {
        source: { demo: 'altium' },
        place,
        snapshot,
        footprints: parts
    })
    assert.ok(new URL(large).search.length < 200)
    assert.deepEqual(
        ViewLink.settings(ViewLink.read(large), parts).highlightedFootprints,
        snapshot.highlightedFootprints
    )
})

test('writing replaces the old view and keeps unrelated parameters', () => {
    const snapshot = new AppState().patch({ board: {} })
    const href = ViewLink.write(
        origin +
            '?utm_source=mail&privacy=analytics&github=a/b/c.kicad_pcb&ref=x&component=U9&panel=lights#edits=old',
        { source: { demo: 'altium' }, place, snapshot, footprints }
    )
    assert.equal(
        href,
        origin + '?utm_source=mail&demo=altium&view=2d&scheme=default'
    )
    assert.equal(ViewLink.clear(href), origin + '?utm_source=mail')
})

test('damaged or hostile links fall back to safe values', () => {
    assert.equal(ViewLink.read(origin), null)
    assert.equal(ViewLink.read(origin + '?demo=constructor&view=3d'), null)
    assert.equal(ViewLink.read(origin + '?view=3d'), null)
    const link = ViewLink.read(
        origin +
            '?demo=KiCad&view=x&panel="]&camera="]&side=left&profile=eagle&scheme=__proto__&component=X9#edits=%%%'
    )
    assert.deepEqual(link.source, { demo: 'kicad' })
    assert.deepEqual(link.place, place)
    const plain = open(origin + '?demo=kicad&scheme=default')
    for (const edits of [
        null,
        [],
        'text',
        { layers: null, studio: null, badges: {}, badgeStyle: null },
        { layers: 'x', studio: 'x', badges: 'x', badgeStyle: 'x' },
        {
            layers: { board: { fillColor: 'url(//evil)' }, other: {} },
            studio: { surface: '"><script>', angle: '1', extra: true },
            badges: [null, 'x', ['no position'], ['x', 'a', {}]],
            badgeStyle: { foregroundColor: 'red', scale: 'x' },
            highlightColor: 'javascript:1',
            components: [null, {}, 'missing']
        }
    ]) {
        const href = pack(edits).replace('kicad#', 'kicad&scheme=default#')
        const restored = open(href)
        assert.deepEqual(restored, plain, JSON.stringify(edits))
    }
    // Ids come from the app, never from the link.
    const [badge] = open(
        pack({ badges: [['1', 1, 2, 0, 'front', 'x']] })
    ).badges
    assert.equal(badge.id, 'badge-1')
})

test('only bundled examples and boards on GitHub can be opened from a link', async () => {
    for (const demo of ['kicad', 'altium']) {
        const files = BoardSources.files({ demo })
        assert.equal(BoardSources.demo(files[0].name), demo)
        for (const { url } of files)
            await access(new URL('../src' + url, import.meta.url))
    }
    const raw =
        'https://raw.githubusercontent.com/o/r/main/hw/My%20Board.PcbDoc'
    for (const url of [
        raw,
        raw + '?token=abc',
        'https://github.com/o/r/blob/main/hw/My%20Board.PcbDoc',
        'https://github.com/o/r/raw/main/hw/My Board.PcbDoc#L1'
    ])
        assert.deepEqual(BoardSources.files({ url }), [
            { name: 'My Board.PcbDoc', url: raw }
        ])
    for (const url of [
        'http://raw.githubusercontent.com/o/r/main/a.kicad_pcb',
        'https://github.com/o/r/tree/main/a.kicad_pcb',
        'https://github.com/o/r/blob/main/readme.md',
        'https://raw.githubusercontent.com/o/a.kicad_pcb',
        'https://raw.githubusercontent.com.evil.example/o/r/main/a.kicad_pcb',
        'https://evil.example/o/r/blob/main/a.kicad_pcb',
        'https://github.com/o/r/blob/main/%E0%A4%A.kicad_pcb',
        'javascript:alert(1)',
        'a.kicad_pcb'
    ])
        assert.deepEqual(BoardSources.files({ url }), [], url)

    const link = (query) => ViewLink.read(origin + '?' + query).source
    assert.deepEqual(link('url=' + encodeURIComponent(raw)), { url: raw })
    assert.deepEqual(
        BoardSources.files(link('github=o/r/hw/a.kicad_pcb&ref=v1')),
        [
            {
                name: 'a.kicad_pcb',
                url: 'https://raw.githubusercontent.com/o/r/v1/hw/a.kicad_pcb'
            }
        ]
    )
    assert.match(
        BoardSources.files(link('github=o/r/a.kicad_pcb'))[0].url,
        /\/o\/r\/HEAD\/a\.kicad_pcb$/
    )
    assert.deepEqual(BoardSources.files(link('github=o')), [])
})
