// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { strToU8, unzipSync, zipSync } from 'fflate'
import { AppState } from '../src/core/AppState.mjs'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'

const source = strToU8(`(kicad_pcb (version 20241229)
    (footprint "Connector" (layer "F.Cu") (at 0 0)
        (model "\${KIPRJMOD}/models/plug.step"))
    (footprint "Connector" (layer "F.Cu") (at 1 1)
        (model "\${KIPRJMOD}/models/plug.step"))
)`)

test('Folder selection reads only the referenced model, preserves its path and isolates each snapshot', async () => {
    const reads = []
    /** Browser-like selection with a directory and an observable read. */
    const model = (path) => ({
        name: path.split('/').pop(),
        webkitRelativePath: path,
        async arrayBuffer() {
            reads.push(path)
            return Uint8Array.of(42).buffer
        }
    })
    const path = 'selected/models/plug.step'
    const result = await new BoardFileLoader().loadFiles([
        new File([source], 'test.kicad_pcb'),
        model('selected/other/plug.step'),
        model('selected/models/unused.step'),
        model(path)
    ])
    assert.deepEqual(reads, [path])
    const state = new AppState(result)
    const snapshot = state.getSnapshot()
    assert.ok(Object.isFrozen(snapshot.modelAssets))
    assert.ok(Object.isFrozen(snapshot.modelAssets[0]))
    result.modelAssets[0].bytes[0] = 9
    snapshot.modelAssets[0].bytes[0] = 9
    assert.deepEqual(snapshot.modelAssets, [
        { name: path, bytes: Uint8Array.of(42) }
    ])
    const changed = state.patch({ studio: { brightness: 111 } })
    assert.equal(changed.modelAssets, snapshot.modelAssets)
    assert.deepEqual(state.patch({ board: {} }).modelAssets, [])
    assert.deepEqual(snapshot.modelAssets[0].bytes, Uint8Array.of(42))
})

test('RP2040 models stay present across a project ZIP round-trip, without embedding bytes in JSON', async () => {
    const files = await Promise.all(
        ['RP2040_minimal.kicad_pcb', 'models.zip'].map(
            async (name) =>
                new File(
                    [
                        await readFile(
                            new URL('../src/demo/' + name, import.meta.url)
                        )
                    ],
                    name
                )
        )
    )
    const loader = new BoardFileLoader()
    const result = await loader.loadFiles(files)
    const state = new AppState(result)
    assert.equal(result.modelAssets.length, 11)
    const bytes = ProjectArchive.create(state.getSnapshot())
    const archive = unzipSync(bytes)
    assert.ok(archive['PinHeader_2x18_P2.54mm_Vertical.step'].length > 1000)
    assert.ok(archive['USB_Micro-B.step'].length > 1000)
    assert.doesNotMatch(
        new TextDecoder().decode(archive['settings.json']),
        /modelAssets|\.step/iu
    )
    const restored = await loader.loadEntries([{ name: 'board.zip', bytes }])
    assert.deepEqual(restored.modelAssets, result.modelAssets)
})

test('An archived board can resolve a sibling models.zip and use STP for STEP', async () => {
    const bytes = zipSync({
        'project/test.kicad_pcb': source,
        'project/models.zip': zipSync({
            'plug.stp': Uint8Array.of(42),
            'plug.wrl': Uint8Array.of(0),
            'unused.step': Uint8Array.of(9),
            '__MACOSX/plug.step': Uint8Array.of(1),
            '../plug.step': Uint8Array.of(2),
            '/plug.step': Uint8Array.of(3),
            'models.zip': Uint8Array.of(4)
        })
    })
    const result = await new BoardFileLoader().loadEntries([
        { name: 'nested.zip', bytes }
    ])
    assert.deepEqual(result.modelAssets, [
        { name: 'plug.stp', bytes: Uint8Array.of(42) }
    ])
})

test('Altium matches body names and footprint patterns and carries only linked OBJ material libraries', async () => {
    const loader = new BoardFileLoader({
        altiumParser: {
            parseArrayBuffer: () => ({
                kind: 'pcb',
                pcb: {
                    components: [{ pattern: 'SOT-23' }],
                    componentBodies: [{ name: 'Connector.stp' }]
                }
            })
        }
    })
    const material = strToU8('newmtl red')
    const obj = strToU8('mtllib Housing colour.mtl\n')
    const result = await loader.loadEntries([
        { name: 'file.PcbDoc', bytes: Uint8Array.of(0) },
        { name: 'parts/SOT_23.obj', bytes: obj },
        { name: 'parts/Housing colour.mtl', bytes: material },
        { name: 'parts/private.mtl', bytes: material },
        { name: 'Connector.stp', bytes: Uint8Array.of(99) }
    ])
    assert.deepEqual(result.modelAssets, [
        { name: 'parts/SOT_23.obj', bytes: obj },
        { name: 'Connector.stp', bytes: Uint8Array.of(99) },
        { name: 'parts/Housing colour.mtl', bytes: material }
    ])
})

test('Project exports reject absolute paths, traversal and non-model companions', () => {
    const modelAssets = [
        '../private.step',
        'a\\..\\private.wrl',
        '/outside.stp',
        'C:/outside.glb',
        'settings.json',
        'safe/model.obj'
    ].map((name) => ({ name, bytes: Uint8Array.of(42) }))
    const files = unzipSync(
        ProjectArchive.create({ sourceBytes: source, modelAssets })
    )
    assert.deepEqual(Object.keys(files).sort(), [
        'pcb.kicad_pcb',
        'safe/model.obj',
        'settings.json'
    ])
})

test('Project ZIP refuses more entries than the local importer can read', () => {
    const modelAssets = Array.from({ length: 9999 }, (_, index) => ({
        name: index + '.wrl',
        bytes: Uint8Array.of(0)
    }))
    assert.throws(
        () => ProjectArchive.create({ sourceBytes: source, modelAssets }),
        /10,000 files/u
    )
})
