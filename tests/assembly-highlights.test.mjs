// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbAssemblyColor,
    PcbAssemblyGeometryBuilder,
    PcbAssemblyGltfValidator,
    PcbAssemblyGltfWriter,
    PcbAssemblyMeshUtils,
    PcbAssemblyStepWriter
} from 'pcb-scene3d-viewer/scene3d'
import { AssemblyHighlights } from '../src/three/AssemblyHighlights.mjs'

const highlightColor = '#db20d6'
const rgb = PcbAssemblyColor.fromDisplay([219 / 255, 32 / 255, 214 / 255])

/** Use a negative underside position and asymmetric Y to catch reflected annotations. */
function fixture() {
    const components = ['U1', 'U10', 'J a', 'J-a-3'].map((designator, i) => ({
        designator,
        positionMil: { x: 100 * i, y: 120, z: i === 2 ? -50 : 50 },
        body: { sizeMil: { width: 60, depth: 40, height: 20 } },
        mountSide: i === 2 ? 'bottom' : 'top'
    }))
    const description = {
        sourceFormat: 'altium',
        board: { centerX: 100, centerY: 200, thicknessMil: 60 },
        components
    }
    const snapshot = {
        board: { pcb: { components: [...components].reverse() } },
        highlightColor,
        highlightedFootprints: ['altium:U1', 'altium:J a'],
        hoveredFootprintId: 'altium:U10'
    }
    const selection = AssemblyHighlights.selection(description, snapshot)
    return { description, annotations: { selection, highlightColor } }
}

/** Synthetic assembly bodies with a vertex tint that would otherwise muddy the highlight. */
function mesh(name, x = 0) {
    return {
        ...PcbAssemblyMeshUtils.box(name, {
            x,
            y: -120,
            z: 50,
            width: 60,
            depth: 40,
            height: 20,
            color: [0.2, 0.3, 0.4]
        }),
        vertexColors: Array(8).fill([0.3, 0.4, 0.5])
    }
}

/** Resolve one material from the actual binary glTF output. */
function glbColor(meshes, name) {
    const bytes = PcbAssemblyGltfWriter.write({
        name: 'marked',
        format: 'glb',
        meshes
    })
    assert.deepEqual(PcbAssemblyGltfValidator.validate(bytes), [])
    const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(
        12,
        true
    )
    const glb = JSON.parse(
        new TextDecoder().decode(bytes.subarray(20, 20 + length))
    )
    const node = glb.nodes.find((n) => n.name === name)
    const primitive = glb.meshes[node.mesh].primitives[0]
    assert.equal(primitive.attributes.COLOR_0, undefined)
    return glb.materials[primitive.material].pbrMetallicRoughness
        .baseColorFactor
}

test('STEP and GLB keep multi-part marks with the requested display color, excluding hover and adjacent names', () => {
    const { description, annotations } = fixture()
    assert.deepEqual(annotations.selection, [0, 2])
    const meshes = [
        mesh('component-U1-body'),
        mesh('component-U1-solid-1'),
        mesh('component-J-a-1'),
        mesh('component-J-a-2'),
        mesh('component-U10'),
        mesh('component-J-a-3-body'),
        mesh('board')
    ]
    assert.equal(AssemblyHighlights.apply(description, {}, meshes), meshes)
    const result = AssemblyHighlights.apply(description, annotations, meshes)
    assert.equal(result.length, meshes.length)
    result.forEach((piece, i) => {
        if (i >= 4) return assert.equal(piece, meshes[i])
        assert.equal(piece.vertices, meshes[i].vertices)
        assert.deepEqual(piece.color, rgb)
        assert.ok(meshes[i].vertexColors)
        assert.equal(piece.vertexColors, null)
    })
    assert.deepEqual(glbColor(result, 'component-J-a-2'), [...rgb, 1])
    const step = PcbAssemblyStepWriter.write({ name: 'marked', meshes: result })
    assert.match(step, /COLOUR_RGB\('',0\.858824,0\.12549,0\.839216\)/u)
})

test('Unpopulated selections export closed top and bottom outlines aligned to the Altium frame', () => {
    const { description, annotations } = fixture()
    const result = AssemblyHighlights.apply(description, annotations, [
        mesh('board')
    ])
    assert.deepEqual(
        result.map((m) => m.name),
        ['board', 'highlight-U1', 'highlight-J-a']
    )
    for (const [i, ring] of result.slice(1).entries()) {
        assert.ok(
            ring.vertices.every(([, y, z]) => y < 0 && (i ? z < -30 : z > 30))
        )
        assert.deepEqual(glbColor(result, ring.name), [...rgb, 1])
    }
    const step = PcbAssemblyStepWriter.write({ name: 'bare', meshes: result })
    assert.match(step, /MANIFOLD_SOLID_BREP\('highlight-J-a'/u)
})

test('Shared references on KiCad resolve to the selected placement only', () => {
    const { description } = fixture()
    description.coordinateSystem = 'kicad-3d-y-up'
    description.sourceFormat = 'kicad'
    description.components[1].designator = 'U1'
    const snapshot = {
        highlightedFootprints: ['first'],
        board: {
            footprints: [
                { reference: 'U1', id: 'second', x: 5.08, y: 2.032 },
                { reference: 'U1', id: 'first', x: 2.54, y: 2.032 }
            ]
        }
    }
    const selection = AssemblyHighlights.selection(description, snapshot)
    assert.deepEqual(selection, [0])
    const second = mesh('component-U1-body', 100)
    const result = AssemblyHighlights.apply(
        description,
        { highlightColor, selection },
        [mesh('component-U1-body'), second]
    )
    assert.deepEqual(result[0].color, rgb)
    assert.equal(result[1], second)
})

test('coincident parts with identical labels keep separate assembly highlights', async () => {
    const { description } = fixture()
    const first = description.components[0]
    description.components = [first, { ...first, componentKey: 'U1#2' }]
    const { meshes } = await PcbAssemblyGeometryBuilder.build(description)
    const pieces = meshes.filter((piece) => piece.name === 'component-U1-body')
    assert.equal(pieces.length, 2)
    const marked = AssemblyHighlights.apply(
        description,
        { selection: [1], highlightColor },
        pieces
    )
    assert.equal(marked.length, 2)
    assert.equal(marked[0], pieces[0])
    assert.deepEqual(marked[1].color, rgb)
})

test('An offset package and a coincident footprint use their original indices for selection', () => {
    const { description } = fixture()
    const first = description.components[0]
    description.components = [
        { ...first, componentIndex: 2 },
        { ...first, componentIndex: 0, componentKey: 'U1#2' }
    ]
    const snapshot = {
        board: {
            footprints: [
                { reference: 'U1', id: 'back', x: 2.54, y: 2.032 },
                { reference: '', id: 'mount', x: 0, y: 0 },
                { reference: 'U1', id: 'front', x: 2.54, y: 2.032 }
            ]
        }
    }
    for (const [index, id] of ['front', 'back'].entries()) {
        assert.deepEqual(
            AssemblyHighlights.selection(description, {
                ...snapshot,
                highlightedFootprints: [id]
            }),
            [index]
        )
    }
})
