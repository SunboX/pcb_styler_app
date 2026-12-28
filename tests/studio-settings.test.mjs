// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8, zipSync } from 'fflate'
import { AppState } from '../src/core/AppState.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { StylePresets } from '../src/ui/StylePresets.mjs'

test('3D starts with a readable copper palette and maps the 2D zone opacity', () => {
    const state = new AppState()
    const snapshot = state.getSnapshot()
    assert.deepEqual(snapshot.studio, {
        surface: '#142738',
        tracks: '#fa6849',
        edge: '#0c1722',
        renderPreset: 'manual',
        fills: '#2b2e3a',
        background: '',
        brightness: 100,
        angle: 123,
        elevation: 67,
        warmth: 0,
        shadow: 55,
        softness: 48,
        components: true,
        solder: true,
        coveredTracks: false,
        exportAnnotations: true,
        shadows: true,
        linked: true
    })
    state.patch({ layerStyles: { pads: { fillColor: '#112233' } } })
    assert.deepEqual(state.getSnapshot().studio, snapshot.studio)
    assert.deepEqual(
        StudioSettings.fromLayers({
            board: { fillColor: '#123' },
            traces: { borderColor: '#AAbbcc' },
            edgeCuts: { borderColor: '#fed' },
            zones: { fillColor: '#ffffff', fillOpacity: 0.5 }
        }),
        {
            surface: '#112233',
            tracks: '#aabbcc',
            edge: '#ffeedd',
            fills: '#889199'
        }
    )
})

test('Linked schemes shade their own substrate while explicit edge and file colors survive', () => {
    const state = new AppState()
    const edges = new Set()
    for (const name of ['copper', 'jade', 'blue', 'graphite']) {
        const layerStyles = StylePresets.create(name)
        const { studio } = state.patch({ layerStyles })
        assert.equal(
            studio.edge,
            StudioSettings.substrate(layerStyles.board.fillColor)
        )
        edges.add(studio.edge)
        assert.equal(StylePresets.identify(layerStyles), name)
    }
    assert.equal(edges.size, 4)
    const custom = state.patch({
        layerStyles: { edgeCuts: { borderColor: '#fab123' } }
    })
    assert.equal(custom.studio.edge, '#fab123')
    const original = StudioSettings.fromAltium({
        solderMaskTopColor: 1,
        copperColor: 2,
        boardCoreColor: 0x526680
    })
    assert.equal(original.edge, '#526680')
})

test('3D accepts only hex colors, booleans and bounded finite numbers', () => {
    const previous = StudioSettings.normalize({
        surface: '#EEF',
        background: '#FEDCBA',
        components: false,
        warmth: 12
    })
    const patched = StudioSettings.normalize(
        {
            surface: ['#ABCDEF'],
            tracks: 'url(https://example.test/)',
            fills: 'red',
            edge: '#12345678',
            brightness: 900,
            angle: -2,
            elevation: 0,
            warmth: '87',
            shadow: Infinity,
            softness: NaN,
            components: 1,
            solder: 'false',
            coveredTracks: 'true',
            exportAnnotations: 'false',
            shadows: 'false',
            linked: 'true',
            background: '',
            camera: { x: 1 }
        },
        previous
    )
    assert.equal(previous.surface, '#eeeeff')
    assert.equal(previous.background, '#fedcba')
    assert.equal(previous.linked, false)
    assert.deepEqual(patched, {
        ...previous,
        background: '',
        brightness: 200,
        angle: 0,
        elevation: 15
    })
    assert.ok(Object.isFrozen(patched))
    assert.deepEqual(StudioSettings.normalize(null), StudioSettings.normalize())
})

test('3D follows 2D until customized and can re-link without resetting the light', () => {
    const state = new AppState({
        board: {},
        layerStyles: StylePresets.create('jade')
    })
    const changes = []
    state.subscribe((snapshot, keys) => changes.push(keys))
    const initial = state.getSnapshot()
    assert.equal(initial.studio.surface, '#0e302b')
    state.patch({ studio: { angle: 180 } })
    const blue = state.patch({ layerStyles: StylePresets.create('blue') })
    assert.equal(blue.studio.surface, '#102845')
    assert.equal(blue.studio.angle, 180)
    assert.equal(initial.studio.angle, 123)
    assert.deepEqual(changes, [[], ['studio'], ['layerStyles']])
    const custom = state.setValue('studio', {
        tracks: '#e3421b',
        linked: false
    })
    assert.deepEqual(custom.layerStyles, blue.layerStyles)
    const updated = state.patch({
        layerStyles: StylePresets.create('graphite')
    })
    assert.equal(updated.studio, custom.studio)
    assert.equal(updated.studio.tracks, '#e3421b')
    const linked = state.patch({ studio: { linked: true } })
    assert.equal(linked.studio.tracks, '#aaafbc')
    assert.equal(linked.studio.angle, 180)
    const next = state.patch({
        board: {},
        layerStyles: StylePresets.create('copper')
    })
    assert.deepEqual(next.studio, StudioSettings.normalize())
})

test('3D material, lighting and visibility overrides survive project ZIP round trips', () => {
    const state = new AppState({
        board: {},
        sourceFileName: 'sample.PcbDoc',
        sourceBytes: new Uint8Array([5, 6, 7]),
        layerStyles: StylePresets.create('blue')
    })
    const snapshot = state.patch({
        studio: {
            surface: '#004433',
            background: '#111827',
            brightness: 128,
            elevation: 39,
            angle: 290,
            warmth: -8,
            shadows: false,
            shadow: 81,
            softness: 15,
            components: false,
            solder: false,
            exportAnnotations: false
        }
    })
    const archive = ProjectArchive.create(snapshot)
    const result = ProjectArchive.find([{ name: 'board.zip', bytes: archive }])
    const restored = state.patch({ board: {}, ...result.settings })
    assert.deepEqual(restored.studio, snapshot.studio)
    assert.equal(restored.studio.solder, false)
    assert.equal(restored.studio.exportAnnotations, false)
    assert.equal(
        state.patch({ studio: { components: true } }).studio.solder,
        false
    )
    assert.equal(restored.studio.linked, false)
    assert.equal(restored.studio.surface, '#004433')
    assert.deepEqual(restored.layerStyles, snapshot.layerStyles)
    assert.deepEqual([...result.boardEntry.bytes], [5, 6, 7])
})

test('Independent 3D editor profiles preserve the manual materials and survive a project ZIP', () => {
    const state = new AppState({
        boardSource: '(kicad_pcb)',
        sourceFileName: 'test.kicad_pcb',
        renderPreset: 'kicad',
        studio: {
            linked: false,
            edge: '#113344',
            surface: '#112255',
            brightness: 123
        }
    })
    const manual = state.getSnapshot().studio
    const selected = state.patch({ studio: { renderPreset: 'altium' } })
    assert.equal(selected.renderPreset, 'kicad')
    assert.equal(selected.studio.renderPreset, 'altium')
    const bytes = ProjectArchive.create(selected)
    const restored = ProjectArchive.find([
        { name: 'board.zip', bytes }
    ]).settings
    assert.deepEqual(restored.studio, selected.studio)
    assert.equal(restored.renderPreset, 'kicad')
    state.patch({ board: {}, ...restored })
    assert.deepEqual(
        state.patch({ studio: { renderPreset: 'manual' } }).studio,
        manual
    )
    assert.equal(
        StudioSettings.normalize({ renderPreset: '__proto__' }).renderPreset,
        'manual'
    )
})

test('old project ZIP files derive linked 3D colors without inheriting the last board', () => {
    const settings = { layerStyles: StylePresets.create('jade') }
    const bytes = zipSync({
        'sample.kicad_pcb': strToU8('(kicad_pcb)'),
        'settings.json': strToU8(
            JSON.stringify({
                format: 'pcb-styler-project',
                formatVersion: 1,
                settings
            })
        )
    })
    const archive = ProjectArchive.find([{ name: 'old.zip', bytes }])
    const state = new AppState({
        board: {},
        sourceBytes: new Uint8Array([6, 7]),
        studio: { linked: false, shadow: 9, components: false, solder: false }
    })
    const oldSnapshot = state.getSnapshot()
    const restored = state.patch({ board: {}, ...archive.settings })
    assert.deepEqual(restored.studio, {
        ...StudioSettings.normalize(),
        ...StudioSettings.fromLayers(settings.layerStyles)
    })
    assert.deepEqual([...oldSnapshot.sourceBytes], [6, 7])
    assert.equal(restored.sourceBytes, null)
})
