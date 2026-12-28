// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { StudioAppearance } from '../src/three/StudioAppearance.mjs'
import { KicadTheme } from '../src/ui/KicadTheme.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'

test('A 3D color update leaves component finishes alone and colors covered copper on each face', () => {
    const scene = new THREE.Scene()
    const base = new THREE.Mesh(new THREE.BoxGeometry(), [
        new THREE.MeshStandardMaterial(),
        new THREE.MeshStandardMaterial()
    ])
    base.userData.scene3dBoardFaceMaterial = true
    scene.add(base)
    const device = new THREE.Mesh(
        new THREE.BoxGeometry(),
        new THREE.MeshStandardMaterial({ color: 0x222222 })
    )
    scene.add(device)
    const style = {
        ...StudioSettings.fromTheme(KicadTheme, 'front'),
        back: StudioSettings.fromTheme(KicadTheme, 'back')
    }
    for (const mirror of [false, true]) {
        const face = new THREE.Group()
        if (mirror) face.rotation.x = Math.PI
        scene.add(face)
        for (const key of ['tracks', 'arcs', 'fills']) {
            const mesh = new THREE.Mesh(
                new THREE.BoxGeometry(),
                new THREE.MeshStandardMaterial()
            )
            mesh.name = 'mask-covered-copper-' + key
            face.add(mesh)
        }
    }
    StudioAppearance.paint(scene, style)
    assert.equal(base.material[0].color.getHexString(), '001023')
    assert.equal(
        base.material[1].color.getHexString(),
        KicadTheme.edge.slice(1)
    )
    assert.equal(device.material.color.getHexString(), '222222')
    for (const [index, group] of scene.children.slice(2).entries()) {
        const expected = index ? style.back : style
        assert.deepEqual(
            group.children.map(
                (mesh) => '#' + mesh.material.color.getHexString()
            ),
            [expected.tracks, expected.tracks, expected.fills]
        )
    }
    const palette = StudioAppearance.palette({ ...style, fills: style.tracks })
    assert.notEqual(palette.coveredTrackColor, palette.coveredFillColor)
})

test('Light edits skip material traversal while changes to either copper face trigger a repaint', () => {
    const style = StudioSettings.normalize()
    assert.equal(StudioAppearance.needsPaint(null, style), true)
    assert.equal(
        StudioAppearance.needsPaint(style, {
            ...style,
            brightness: 70,
            shadows: false
        }),
        false
    )
    const back = { ...style, back: { ...style, tracks: '#0000ff' } }
    assert.equal(StudioAppearance.needsPaint(style, back), true)
    assert.equal(StudioAppearance.needsPaint(back, style), true)
    assert.equal(
        StudioAppearance.needsPaint(style, { ...style, surface: '#abcdef' }),
        true
    )
})

test('Light controls preserve the opposite key directions, change actual lighting and disable both shadows', () => {
    const scene = new THREE.Scene()
    const renderer = { shadowMap: {} }
    const camera = new THREE.PerspectiveCamera()
    for (const z of [-1, 1]) {
        const key = new THREE.DirectionalLight()
        key.position.set(0, 0, z * 100)
        scene.add(key)
    }
    const style = StudioSettings.normalize({
        angle: 0,
        elevation: 30,
        warmth: 75,
        brightness: 125,
        shadow: 80
    })
    StudioAppearance.light(scene, renderer, style)
    assert.equal(renderer.toneMappingExposure, 1.25)
    assert.ok(renderer.shadowMap.needsUpdate)
    const [below, above] = scene.children
    assert.ok(Math.abs(above.position.z - 50) < 0.001)
    assert.equal(below.position.z, -above.position.z)
    assert.ok(above.color.r > above.color.b)
    assert.equal(above.shadow.intensity, 0.8)
    const filter = StudioAppearance.dropShadow(style, camera)
    assert.match(filter, /^drop-shadow\(-21\.58px/)
    const defaults = StudioSettings.normalize()
    assert.match(
        StudioAppearance.dropShadow(defaults, camera),
        /28.00px 20px rgba\(14, 38, 75/
    )
    assert.match(
        StudioAppearance.dropShadow({ ...defaults, dark: true }, camera),
        /28.00px 20px rgba\(2, 7, 18/
    )
    const off = { ...style, shadows: false }
    StudioAppearance.light(scene, renderer, off)
    assert.equal(above.shadow.intensity, 0)
    assert.equal(StudioAppearance.dropShadow(off, camera), 'none')
})

test('Original Altium materials come from the file and remain available independently of 2D layers', async () => {
    const name = 'NODEMCU_ESP12.PcbDoc'
    const bytes = await readFile(
        new URL('../src/demo/' + name, import.meta.url)
    )
    const { board } = await new BoardFileLoader().loadEntries([{ name, bytes }])
    const appearance = board.pcb.appearance3d
    const style = StudioSettings.fromAltium(appearance)
    assert.equal(style.surface, '#17396b')
    assert.equal(style.tracks, '#e0b532')
    assert.equal(style.edge, '#f7f9d1')
    assert.equal(
        StudioSettings.fromAltium(
            { ...appearance, solderMaskBottomColor: 0 },
            'back'
        ).surface,
        '#000000'
    )
    assert.equal(StudioSettings.fromAltium({}), null)
    assert.equal(
        StudioSettings.fromAltium({ ...appearance, copperColor: -1 }),
        null
    )
})

test('The Altium editor profile round-trips independently of a custom 3D palette', () => {
    const state = new AppState({
        boardSource: '(kicad_pcb)',
        sourceFileName: 'a.kicad_pcb',
        renderPreset: 'altium'
    })
    state.setValue('studio', { linked: false, ...StudioControls.palettes.blue })
    const bytes = ProjectArchive.create(state.getSnapshot())
    const restored = ProjectArchive.find([
        { name: 'board.zip', bytes }
    ]).settings
    assert.equal(restored.renderPreset, 'altium')
    assert.deepEqual(restored.studio, state.getSnapshot().studio)
    assert.match(StudioControls.legend('altium'), /Top Layer/)
    assert.match(StudioControls.legend('altium'), /Multi-Layer/)
    assert.match(StudioControls.legend('altium'), /Via Holes/)
    assert.match(StudioControls.legend('kicad'), /F.Cu/)
    assert.equal(
        ProjectArchive.settingsFromSnapshot({ renderPreset: 'other' })
            .renderPreset,
        'manual'
    )
})
