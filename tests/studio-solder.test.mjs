// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { StudioSolder } from '../src/three/StudioSolder.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'

/** Reproduce the viewer's per-placement mesh with a dedicated material. */
function mesh(name) {
    const node = new THREE.Mesh()
    node.name = name
    return node
}

test('The localized solder switch controls the joint finish without changing placement visibility or other metals', () => {
    assert.match(
        StudioControls.colors(),
        /data-de="Lötzinn anzeigen">Show solder<\/span><input type="checkbox" role="switch" data-studio="solder"/
    )
    const scene = new THREE.Scene()
    const copper = new THREE.Group()
    const joint = mesh('solder-joints')
    const hidden = mesh('solder-joints')
    hidden.visible = false
    const pad = mesh('pad')
    const mask = mesh('solder-mask-taper')
    const component = new THREE.Group()
    component.userData.scene3dSelection = { sourceType: 'external-model' }
    const imported = mesh('solder-joints')
    component.add(imported)
    copper.add(joint, hidden, pad, mask)
    scene.add(copper, component)

    const solder = new StudioSolder()
    const style = StudioSettings.normalize()
    for (const enabled of [true, false, true]) {
        solder.apply(scene, { ...style, solder: enabled }, false)
        assert.equal(joint.material.visible, enabled)
        assert.equal(joint.visible, true)
        assert.equal(hidden.material.visible, enabled)
        assert.equal(hidden.visible, false)
        for (const other of [pad, mask, imported])
            assert.equal(other.material.visible, true)
    }
})

test('A restored solder setting covers incoming models and survives the bare-board view', () => {
    const scene = new THREE.Scene()
    const solder = new StudioSolder()
    const style = StudioSettings.normalize({ solder: false })
    solder.apply(scene, style, true)
    const first = mesh('solder-joints')
    scene.add(first)
    solder.apply(scene, style, true)
    assert.equal(first.material.visible, false)
    const last = mesh('solder-joints')
    scene.add(last)
    solder.apply(scene, style, false)
    assert.equal(last.material.visible, false)
    solder.apply(scene, { ...style, components: false }, false)
    solder.apply(scene, style, false)
    assert.equal(first.material.visible, false)
    const enabled = StudioSettings.normalize({ solder: true }, style)
    solder.apply(scene, enabled, false)
    assert.equal(first.material.visible, true)
    solder.apply(scene, { ...enabled, components: false }, false)
    assert.equal(first.material.visible, false)
    solder.apply(scene, enabled, false)
    assert.equal(last.material.visible, true)
})
