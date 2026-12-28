// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import {
    PcbAssemblyGltfValidator,
    PcbAssemblyGltfWriter,
    PcbAssemblyStepWriter
} from 'pcb-scene3d-viewer/scene3d'
import { AssemblyBadges } from '../src/three/AssemblyBadges.mjs'

const mm = 0.0254
const scene = { board: { centerX: 1000, centerY: 2000, thicknessMil: 60 } }
const badge = { x: 27.94, y: 45.72, side: 'front', text: 'L' }

/** Verify actual mesh bounds in the physical, board-centred assembly frame. */
function extent(mesh, axis) {
    const values = mesh.vertices.map((vertex) => vertex[axis] * mm)
    return [Math.min(...values), Math.max(...values)].map((value) =>
        Number(value.toFixed(5))
    )
}

test('Badges align KiCad and Altium coordinates, clear local parts and match SVG dimensions and colors', () => {
    const parts = [
        {
            vertices: [
                [100, 200, 75],
                [100, 200, -50]
            ]
        },
        {
            vertices: [
                [800, 800, 400],
                [850, 850, -200]
            ]
        }
    ]
    const annotations = {
        sourceFormat: 'kicad',
        highlightColor: '#00ff00',
        badgeStyle: { foregroundColor: '#ff0000', scale: 1.5 },
        badges: [badge, { ...badge, text: 'R10', side: 'back', rotation: 90 }]
    }
    const meshes = AssemblyBadges.build(scene, annotations, parts)
    const altium = AssemblyBadges.build(
        scene,
        {
            ...annotations,
            sourceFormat: 'altium',
            badges: [{ ...badge, x: 1100, y: 1800 }]
        },
        parts
    )
    const [outline, fill] = meshes
    const back = meshes.find((mesh) => mesh.name === 'badge-2-back-outline')
    assert.deepEqual(outline.color, [1, 0, 0])
    assert.deepEqual(fill.color, [0, 1, 0])
    assert.deepEqual(extent(outline, 0), [-0.85, 5.93])
    assert.deepEqual(extent(outline, 1), [1.69, 8.47])
    assert.deepEqual(extent(outline, 2), [2.005, 2.105])
    for (const axis of [0, 1, 2])
        assert.deepEqual(extent(altium[0], axis), extent(outline, axis))
    assert.deepEqual(extent(back, 0), [-0.85, 5.93])
    assert.deepEqual(extent(back, 1), [0.8275, 9.3325])
    assert.deepEqual(extent(back, 2), [-1.47, -1.37])
    assert.deepEqual(AssemblyBadges.build(scene, {}, parts), [])
    assert.equal(parts.length, 2)
})

/** A small asymmetric block letter B with two counters, independent of OS fonts. */
class TestCanvas {
    /** Simulate the worker-local context. */
    getContext() {
        return this
    }
    /** One letter. */
    measureText() {
        return { width: 40 }
    }
    /** Image is generated in getImageData. */
    fillText() {}
    /** Generate the actual alpha pixels to trace, with one shorter top lobe. */
    getImageData(x0, y0, width, height) {
        const data = new Uint8ClampedArray(width * height * 4)
        for (let y = 42; y < 86; y++) {
            for (let x = 36; x < 68; x++) {
                if (y < 63 && x >= 63) continue
                if (
                    x >= 42 &&
                    ((y >= 48 && y < 60 && x < 57) ||
                        (y >= 67 && y < 80 && x < 62))
                )
                    continue
                data[4 * (y * width + x) + 3] = 255
            }
        }
        return { width, height, data }
    }
}

/** Every undirected edge needs two incident faces, even on inner walls. */
function assertClosed(mesh, euler) {
    const count = new Map()
    for (const face of mesh.faces) {
        for (const [index, v] of face.entries()) {
            const w = face.at(index - 1)
            const key = [Math.min(v, w), Math.max(v, w)].join(',')
            count.set(key, (count.get(key) || 0) + 1)
        }
    }
    assert.ok([...count.values()].every((n) => n === 2))
    assert.equal(mesh.vertices.length - count.size + mesh.faces.length, euler)
}

/** Verify the transformed point clouds regardless of reversed winding on back-side solids. */
function points(mesh, transform) {
    return mesh.vertices
        .map(([x, y]) =>
            transform(x * mm - 2.54, y * mm - 5.08)
                .map((v) => Number(v.toFixed(5)))
                .join(',')
        )
        .sort()
}

test('Two counters survive triangulation, mirroring before rotation, STEP and binary glTF export', (t) => {
    const previous = globalThis.OffscreenCanvas
    globalThis.OffscreenCanvas = TestCanvas
    t.after(() => {
        if (previous) globalThis.OffscreenCanvas = previous
        else delete globalThis.OffscreenCanvas
    })
    const letter = { ...badge, text: 'B' }
    const meshes = AssemblyBadges.build(
        scene,
        {
            badges: [
                letter,
                { ...letter, side: 'back', rotation: 90 },
                { ...letter, rotation: -90 }
            ]
        },
        []
    )
    assert.equal(meshes.length, 9)
    for (const mesh of meshes)
        assertClosed(mesh, mesh.name.includes('text') ? -2 : 2)
    assert.deepEqual(
        points(meshes[5], (x, y) => [x, y]),
        points(meshes[2], (x, y) => [y, x])
    )
    assert.deepEqual(
        points(meshes[8], (x, y) => [x, y]),
        points(meshes[2], (x, y) => [-y, x])
    )
    const input = { name: 'annotations', meshes }
    const step = PcbAssemblyStepWriter.write(input)
    const glb = PcbAssemblyGltfWriter.write({ ...input, format: 'glb' })
    assert.deepEqual(PcbAssemblyGltfValidator.validate(glb), [])
    const view = new DataView(glb.buffer, glb.byteOffset, glb.byteLength)
    const doc = JSON.parse(
        new TextDecoder().decode(
            glb.subarray(20, 20 + view.getUint32(12, true))
        )
    )
    for (const { name } of meshes) {
        assert.ok(step.includes("MANIFOLD_SOLID_BREP('" + name + "'"))
        assert.ok(doc.nodes.some((node) => node.name === name))
    }
})
