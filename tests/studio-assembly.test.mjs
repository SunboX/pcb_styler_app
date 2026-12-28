// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { unzipSync } from 'fflate'
import { PcbAssemblyGltfValidator } from 'pcb-scene3d-viewer/scene3d'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { BoardScene } from '../src/three/BoardScene.mjs'
import { StudioAssembly } from '../src/three/StudioAssembly.mjs'

/** One inch wide board with different front/back copper and one local package. */
function fixture() {
    const description = {
        sourceFormat: 'kicad',
        coordinateSystem: 'kicad-3d-y-up',
        board: {
            widthMil: 1000,
            heightMil: 500,
            thicknessMil: 60,
            centerX: 0,
            centerY: 0
        },
        detail: {
            tracks: [
                { x1: 0, y1: 0, x2: 100, y2: 100, width: 10, layerCode: 1 },
                { x1: 0, y1: 0, x2: 100, y2: 100, width: 10, layerCode: 32 }
            ],
            fills: [
                {
                    layerCode: 1,
                    points: [
                        { x: 10, y: 15 },
                        { x: 80, y: 15 },
                        { x: 80, y: 30 },
                        { x: 10, y: 30 }
                    ]
                }
            ]
        },
        components: [
            {
                designator: 'U1',
                positionMil: { x: 50, y: 10, z: 60 },
                body: { sizeMil: { width: 70, depth: 30, height: 25 } }
            }
        ]
    }
    const style = {
        ...StudioSettings.normalize(),
        tracks: '#ff0000',
        fills: '#ff00ff',
        surface: '#ff8800',
        edge: '#00ff00',
        back: { tracks: '#0000ff' }
    }

    return { description, style, name: 'test-assembly' }
}

/** Read the first chunk of a valid binary glTF file. */
function documentOf(bytes) {
    assert.deepEqual(PcbAssemblyGltfValidator.validate(bytes), [])
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
    assert.equal(view.getUint32(0, true), 0x46546c67)
    assert.equal(view.getUint32(8, true), bytes.byteLength)
    const length = view.getUint32(12, true)
    return JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + length)))
}

test('GLB preserves the scale, view preset, independent face materials and local package', async () => {
    const progress = []
    const result = await StudioAssembly.create({
        ...fixture(),
        format: 'glb',
        preset: 'bottom',
        onProgress: (percent) => progress.push(percent)
    })
    assert.equal(result.contentType, 'model/gltf-binary')
    assert.equal(progress[0], 0)
    assert.equal(progress.at(-1), 100)
    assert.deepEqual(
        progress,
        [...progress].sort((a, b) => a - b)
    )
    const { nodes, meshes, materials, accessors, buffers } = documentOf(
        result.bytes
    )
    assert.equal(
        result.meshCount,
        nodes.filter((node) => node.mesh !== undefined).length
    )
    assert.ok(nodes.find((node) => node.camera === 0).translation[1] < 0)
    assert.equal(buffers[0].uri, undefined)
    const byName = new Map(
        nodes.map((node) => [node.name, meshes[node.mesh]?.primitives[0]])
    )
    const board = accessors[byName.get('board').attributes.POSITION]
    assert.ok(Math.abs(board.max[0] - board.min[0] - 0.0254) < 1e-8)
    for (const [name, color] of [
        ['board', [1, 0.24620132670783548, 0, 1]],
        ['board-edge', [0, 1, 0, 1]],
        ['copper-top-track-1', [1, 0, 0, 1]],
        ['copper-bottom-track-2', [0, 0, 1, 1]],
        ['copper-top-fill-1', [1, 0, 1, 1]]
    ]) {
        const { pbrMetallicRoughness } = materials[byName.get(name).material]
        assert.ok(
            color.every(
                (v, i) =>
                    Math.abs(pbrMetallicRoughness.baseColorFactor[i] - v) < 1e-6
            ),
            name
        )
    }
    assert.ok(byName.has('component-U1-body'))
})

test('GLB keeps copper surfaces of different colors apart while STEP stays exact', async () => {
    const options = fixture()
    options.style.components = false
    const { detail } = options.description
    const layers = [
        ['top', 1],
        ['bottom', 32]
    ]
    detail.fills = layers.map(([, layerCode]) => ({
        layerCode,
        points: [
            { x: -50, y: -50 },
            { x: 150, y: -50 },
            { x: 150, y: 150 },
            { x: -50, y: 150 }
        ]
    }))
    detail.pads = [
        {
            x: 100,
            y: 100,
            sizeTopX: 40,
            sizeTopY: 40,
            sizeBottomX: 40,
            sizeBottomY: 40,
            shapeTop: 2,
            shapeBottom: 2,
            holeDiameter: 0
        }
    ]
    detail.arcs = layers.map(([, layerCode]) => ({
        layerCode,
        x: 0,
        y: 0,
        radius: 90,
        width: 10,
        startAngle: 0,
        sweepAngle: 90
    }))
    detail.copperTexts = layers.map(([, layerCode]) => ({
        layerCode,
        x: -100,
        y: -100,
        value: 'L',
        sizeX: 60,
        sizeY: 60,
        thickness: 8
    }))
    detail.vias = [
        { x: 0, y: 0, diameter: 30, holeDiameter: 16 },
        { x: -180, y: 0, diameter: 30, holeDiameter: 0 }
    ]
    const before = structuredClone(options.description)

    const glb = await StudioAssembly.create({ ...options, format: 'glb' })
    const { nodes, meshes, accessors, materials } = documentOf(glb.bytes)
    for (const [face, index] of [
        ['top', 1],
        ['bottom', 2]
    ]) {
        const color = (kind) => {
            const node = nodes.find(
                (n) => n.name === 'copper-' + face + '-' + kind + '-' + index
            )
            const primitive = meshes[node.mesh].primitives[0]
            return materials[primitive.material].pbrMetallicRoughness
                .baseColorFactor
        }
        assert.deepEqual(color('text'), color('track'))
    }
    /** Bounds in mils. The board lies in the XZ plane of a glTF file. */
    const boundsOf = (name) => {
        const node = nodes.find((entry) => entry.name === name)
        assert.ok(node, name)
        const { POSITION } = meshes[node.mesh].primitives[0].attributes
        const { min, max } = accessors[POSITION]
        // Equal shapes share one mesh and differ in the place of their node.
        const place = (corner) =>
            corner.map((v, axis) => v + (node.translation?.[axis] || 0))
        return { min: place(min), max: place(max) }
    }
    const mil = 0.0000254
    for (const [index, [side]] of layers.entries()) {
        const copper = 'copper-' + side + '-'
        for (const [name, rise] of [
            [copper + 'fill-' + (index + 1), 0],
            [copper + 'track-' + (index + 1), 0.25],
            [copper + 'arc-' + (index + 1), 0.25],
            [copper + 'text-' + (index + 1), 0.25],
            ['pad-' + side + '-1', 0.5]
        ]) {
            const { min, max } = boundsOf(name)
            const outer = (side === 'top' ? max[1] : -min[1]) / mil
            const inner = (side === 'top' ? min[1] : -max[1]) / mil
            assert.ok(Math.abs(outer - 32.2 - rise) < 0.001, name)
            assert.ok(Math.abs(inner - 30) < 0.001, name)
        }
    }
    // Only drilled vias have plating to move towards the drill axis.
    for (const [name, diameter] of [
        ['via-1', 29.5],
        ['via-2', 30]
    ]) {
        const { min, max } = boundsOf(name)
        const width = (max[0] - min[0]) / mil
        assert.ok(Math.abs(width - diameter) < 0.001, `${name} width ${width}`)
    }

    const step = new TextDecoder().decode(
        (await StudioAssembly.create({ ...options, format: 'step' })).bytes
    )
    const points = [
        ...step.matchAll(/CARTESIAN_POINT\('[^']*',\(([^)]*)\)\)/gu)
    ].map(([, point]) => point.split(',').map(Number))
    const highest = Math.max(...points.map(([, y]) => Math.abs(y)))
    assert.ok(Math.abs(highest / 0.0254 - 32.2) < 0.001, `STEP ${highest}`)
    assert.deepEqual(options.description, before)
})

test('STEP keeps a solid in millimetres and omits hidden parts without mutating the scene', async () => {
    const options = fixture()
    options.style.components = false
    const result = await StudioAssembly.create({ ...options, format: 'step' })
    assert.equal(result.contentType, 'model/step')
    const step = new TextDecoder().decode(result.bytes)
    assert.match(step, /^ISO-10303-21;/u)
    assert.match(step, /FILE_NAME\('test-assembly\.step'.*'PCB Styler'/u)
    assert.match(step, /SI_UNIT\(\.MILLI\.,\.METRE\.\)/u)
    assert.match(step, /MANIFOLD_SOLID_BREP\('board'/u)
    assert.match(step, /COLOUR_RGB\('',1\.,0\.533333,0\.\)/u)
    assert.match(step, /END-ISO-10303-21;\s*$/u)
    assert.doesNotMatch(step, /component-U1/u)
    assert.equal(options.description.components.length, 1)
    assert.deepEqual(result.diagnostics, [])
})

test('One real Altium pin is converted from its embedded STEP payload in an export worker snapshot', async () => {
    const name = 'NODEMCU_ESP12.PcbDoc'
    const bytes = await readFile(
        new URL('../src/demo/' + name, import.meta.url)
    )
    const snapshot = await new BoardFileLoader().loadEntries([{ name, bytes }])
    const scene = await BoardScene.create(snapshot)
    const pin = scene.externalPlacements.find(
        (item) => item.designator === 'J1'
    )
    const options = fixture()
    options.description = structuredClone({
        sourceFormat: 'altium',
        board: options.description.board,
        externalPlacements: [pin]
    })
    const result = await StudioAssembly.create({ ...options, format: 'glb' })
    assert.deepEqual(
        result.diagnostics.map((d) => d.code),
        ['component_step_faceted_export']
    )
    const { nodes } = documentOf(result.bytes)
    assert.ok(nodes.some((node) => node.name.startsWith('component-J1')))
})

test('KiCad WRL models keep their physical pitch and a DNF part stays unpopulated', async () => {
    const name = 'RP2040_minimal.kicad_pcb'
    const bytes = await readFile(
        new URL('../src/demo/' + name, import.meta.url)
    )
    const snapshot = await new BoardFileLoader().loadEntries([{ name, bytes }])
    const zip = await readFile(
        new URL('../src/demo/models.zip', import.meta.url)
    )
    const modelAssets = Object.entries(unzipSync(zip)).map(([name, bytes]) => ({
        name,
        bytes
    }))
    const scene = await BoardScene.create({ ...snapshot, modelAssets })
    assert.equal(scene.externalPlacements.length, 29)
    assert.ok(
        scene.externalPlacements.every(
            ({ externalModel }) => externalModel.file instanceof Blob
        )
    )
    const result = await StudioAssembly.create({
        name: 'rp-assembly',
        description: structuredClone(scene),
        style: StudioSettings.normalize(),
        format: 'glb'
    })
    assert.deepEqual(
        result.diagnostics.filter((d) => d.severity === 'warning'),
        []
    )
    const { nodes, meshes, accessors } = documentOf(result.bytes)
    assert.ok(!nodes.some((node) => node.name.startsWith('component-R1-')))
    // The full two-row housing is 2 by 18 pitches at 2.54 mm. glTF uses metres.
    const pinHeader = nodes.find((node) => node.name === 'component-J1-1')
    const positions =
        accessors[meshes[pinHeader.mesh].primitives[0].attributes.POSITION]
    assert.ok(Math.abs(positions.max[0] - positions.min[0] - 0.00508) < 1e-8)
    assert.ok(Math.abs(positions.max[2] - positions.min[2] - 0.04572) < 1e-8)
})

test('An external URL alone cannot trigger a model download and a bogus format cannot yield a mislabeled file', async (t) => {
    const fetch = t.mock.method(globalThis, 'fetch', async () => {
        throw new Error('Unexpected request')
    })
    const options = fixture()
    options.description.components = []
    options.description.externalPlacements = [
        {
            designator: 'U2',
            externalModel: {
                format: 'wrl',
                resolvedUrl: 'https://example.invalid/unavailable.wrl'
            }
        }
    ]
    const result = await StudioAssembly.create({ ...options, format: 'glb' })
    assert.equal(fetch.mock.callCount(), 0)
    assert.equal(
        result.diagnostics[0].code,
        'component_model_conversion_failed'
    )
    await assert.rejects(
        StudioAssembly.create({ ...options, format: 'unknown' }),
        /Unsupported assembly format/
    )
})

test('STEP and GLB include annotations by default and restore a clean assembly when switched off', async () => {
    const annotations = {
        selection: [0],
        highlightColor: '#0080ff',
        badges: [
            { x: 2, y: 1, side: 'front', text: 'A' },
            { x: 3, y: 2, side: 'back', text: '8' }
        ]
    }
    for (const format of ['step', 'glb']) {
        const options = { ...fixture(), format }
        const before = structuredClone(options)
        const baseline = await StudioAssembly.create(options)
        const marked = await StudioAssembly.create({ ...options, annotations })
        const clean = await StudioAssembly.create({
            ...options,
            annotations,
            style: { ...options.style, exportAnnotations: false }
        })
        const empty = await StudioAssembly.create({
            ...options,
            annotations: { badges: [], selection: [] }
        })
        assert.deepEqual(options, before)
        assert.ok(marked.meshCount > baseline.meshCount)
        const names =
            format === 'glb'
                ? documentOf(marked.bytes)
                      .nodes.map((node) => node.name)
                      .join(' ')
                : new TextDecoder().decode(marked.bytes)
        assert.match(names, /badge-1-front-text-/u)
        assert.match(names, /badge-2-back-text-/u)
        /** Ignore the variable STEP export timestamp in the header. */
        const content = ({ bytes }) =>
            format === 'step'
                ? new TextDecoder().decode(bytes).split('\nDATA;')[1]
                : bytes
        assert.deepEqual(content(clean), content(baseline))
        assert.deepEqual(content(empty), content(baseline))
    }
})
