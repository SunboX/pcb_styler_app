// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { StudioHighlights } from '../src/three/StudioHighlights.mjs'

const highlightColor = '#d919a7'
const originalColor = '#132536'

/** One camera with a 200 mil square field, looking at either surface. */
function view(z = 500) {
    const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 1, 2000)
    camera.position.set(0, 0, z)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    return camera
}

/** Selection lives on the mount, not the nested meshes of a model. */
function body(
    scene,
    designator,
    x,
    material,
    sourceType = 'component',
    z = 20
) {
    const mount = new THREE.Group()
    mount.userData.scene3dSelection = { designator, sourceType }
    mount.position.x = x
    const model = new THREE.Mesh(new THREE.BoxGeometry(28, 28, 16), material)
    model.position.z = z
    mount.add(new THREE.Group().add(model))
    scene.add(mount)
    return { mount, model }
}

/** An artificial pair of pickable parts on a board. IDs are intentionally not references. */
function setup({ altium = false, duplicate = false, flip = false } = {}) {
    const scene = new THREE.Scene()
    const face = new THREE.Mesh(new THREE.BoxGeometry(200, 200, 20))
    face.userData.scene3dBoardFaceMaterial = true
    scene.add(face)
    const components = [-50, 50].map((x, index) => ({
        designator: index && !duplicate ? 'Q2' : 'Q1',
        positionMil: { x, y: 0, z: 20 },
        body: { sizeMil: { width: 28, depth: 28, height: 16 } },
        mountSide: 'top'
    }))
    const description = {
        board: { centerX: 100, centerY: 100, thicknessMil: 20 },
        components
    }
    const board = altium
        ? {
              pcb: {
                  components: components.map((part) => ({
                      designator: part.designator
                  }))
              }
          }
        : {
              footprints: components
                  .map((part, index) => ({
                      reference: part.designator,
                      id: 'fixture-' + index,
                      x: (part.positionMil.x + 100) * 0.0254,
                      y: 2.54
                  }))
                  .reverse()
          }
    const snapshot = { board, highlightColor, highlightedFootprints: [] }
    const material = new THREE.MeshStandardMaterial({
        color: originalColor,
        metalness: 0.9,
        vertexColors: true
    })
    const left = body(scene, 'Q1', -50, material, 'external-model')
    const right = body(
        scene,
        components[1].designator,
        50,
        Array(6).fill(material)
    )
    const pin = body(scene, 'Q1', -50, material, 'static-body')
    pin.model.position.y = -35
    if (flip) scene.scale.x = -1
    scene.updateMatrixWorld()
    return { scene, face, material, left, right, pin, snapshot, description }
}

test('Ray picking returns stable 2D IDs for KiCad, duplicate references and Altium, even when mirrored', () => {
    for (const options of [
        {},
        { duplicate: true },
        { altium: true, flip: true }
    ]) {
        const { scene, description, snapshot } = setup(options)
        const marks = new StudioHighlights(scene, description, snapshot)
        const x = options.flip ? 0.5 : -0.5
        const first = options.altium ? 'altium:Q1' : 'fixture-0'
        const second = options.altium ? 'altium:Q2' : 'fixture-1'
        assert.equal(marks.pick(view(), new THREE.Vector2(x, 0)), first)
        assert.equal(marks.pick(view(), new THREE.Vector2(x, -0.35)), first)
        assert.equal(marks.pick(view(), new THREE.Vector2(-x, 0)), second)
        assert.equal(marks.pick(view(), new THREE.Vector2(0, 0)), '')
        assert.equal(marks.pick(view(-500), new THREE.Vector2(-x, 0)), '')
        marks.dispose()
    }
})

test('All meshes of one component are tinted without leaking across shared STEP materials', () => {
    const { scene, description, snapshot, left, right, pin, material } = setup()
    const marks = new StudioHighlights(scene, description, snapshot)
    const originalSlots = right.model.material
    const first = { ...snapshot, highlightedFootprints: ['fixture-0'] }
    marks.apply(first)
    const selected = left.model.material
    assert.notEqual(selected, material)
    assert.equal(selected, pin.model.material)
    assert.equal('#' + selected.color.getHexString(), highlightColor)
    assert.equal(right.model.material, originalSlots)
    assert.equal('#' + material.color.getHexString(), originalColor)
    assert.equal(material.metalness, 0.9)
    assert.equal(material.vertexColors, true)
    marks.apply({ ...first, hoveredFootprintId: 'fixture-1' })
    assert.equal(left.model.material, selected)
    const hovered = right.model.material[0]
    assert.notEqual(hovered, material)
    assert.notEqual(hovered.color.getHex(), selected.color.getHex())
    const both = {
        ...first,
        highlightedFootprints: ['fixture-0', 'fixture-1'],
        hoveredFootprintId: 'fixture-1'
    }
    marks.apply(both)
    assert.equal(
        right.model.material[0].color.getHex(),
        selected.color.getHex()
    )
    assert.equal(right.model.material[0], right.model.material[1])
    assert.equal(left.model.material, selected)
    let releases = 0
    selected.addEventListener('dispose', () => releases++)
    marks.apply({ ...both, highlightColor: '#0abcde' })
    assert.equal(releases, 1)
    assert.equal(left.model.material.color.getHex(), 0x0abcde)
    assert.equal(right.model.material[0].color.getHex(), 0x0abcde)
    marks.apply(first)
    assert.equal(right.model.material, originalSlots)
    marks.dispose()
    assert.equal(left.model.material, material)
    assert.equal(pin.model.material, material)
})

test('Hiding parts keeps the selected footprint on its board face and restores the mesh on show', () => {
    const { scene, description, snapshot, face, left, pin, material } = setup()
    const marks = new StudioHighlights(scene, description, snapshot)
    const selected = { ...snapshot, highlightedFootprints: ['fixture-0'] }
    marks.apply(selected)
    left.mount.visible = pin.mount.visible = false
    marks.apply(selected)
    assert.equal(left.model.material, material)
    const outline = face.getObjectByProperty('isLineLoop', true)
    assert.equal('#' + outline.material.color.getHexString(), highlightColor)
    assert.equal(marks.pick(view(), new THREE.Vector2(-0.5, 0)), 'fixture-0')
    assert.equal(marks.pick(view(-500), new THREE.Vector2(0.5, 0)), '')
    left.mount.visible = true
    marks.apply(selected)
    assert.equal(face.getObjectByProperty('isLineLoop', true), undefined)
    assert.notEqual(left.model.material, material)
    marks.apply(snapshot)
    assert.equal(left.model.material, material)
    marks.dispose()
})

test('Bare KiCad headers pick the full pad span, independent of the model anchor and omitted rows', () => {
    const { scene, description, snapshot, face, left, pin } = setup()
    description.coordinateSystem = 'kicad-3d-y-up'
    description.components[0].boardPositionMil = { x: 50, y: 170 }
    description.detail = {
        pads: [65, 145].map((y) => ({
            componentIndex: 5,
            footprintReference: 'Q1',
            x: 50,
            y,
            sizeTopX: 10,
            sizeTopY: 10
        }))
    }
    left.mount.visible = pin.mount.visible = false
    const marks = new StudioHighlights(scene, description, snapshot)
    assert.equal(marks.pick(view(), new THREE.Vector2(-0.5, 0.45)), 'fixture-0')
    assert.equal(marks.pick(view(), new THREE.Vector2(-0.5, 0.7)), '')
    marks.apply({ ...snapshot, highlightedFootprints: ['fixture-0'] })
    const { geometry } = face.getObjectByProperty('isLineLoop', true)
    geometry.computeBoundingBox()
    assert.equal(geometry.boundingBox.min.y, -48)
    assert.equal(geometry.boundingBox.max.y, 58)
    marks.dispose()
})
