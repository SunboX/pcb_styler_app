// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { readFile } from 'node:fs/promises'
import * as THREE from 'three'
import {
    PcbScene3dCopperFactory,
    PcbScene3dDrillVoidFactory,
    PcbScene3dRuntimeBoardMeshes
} from 'pcb-scene3d-viewer/scene3d'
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
    const palette = StudioAppearance.palette({
        ...style,
        tracks: '#123456',
        fills: '#123456',
        back: undefined
    })
    assert.equal(palette.coveredTrackColor, 0x123456)
    assert.equal(palette.coveredFillColor, 0x123456)
    const layers = [1, 32]
    const group = PcbScene3dCopperFactory.buildMaskCoveredGroup(
        THREE,
        {
            tracks: layers.map((layerId) => ({
                layerId,
                x1: -40,
                y1: 0,
                x2: 40,
                y2: 0,
                width: 8
            })),
            arcs: layers.map((layerId) => ({
                layerId,
                x: 0,
                y: 0,
                radius: 15,
                startAngle: 0,
                endAngle: 180,
                width: 8
            })),
            fills: layers.map((layerId) => ({
                layerId,
                x1: -20,
                y1: -20,
                x2: 20,
                y2: 20
            })),
            copperTexts: ['top', 'bottom'].map((side) => ({
                side,
                value: 'I',
                x: 5,
                y: 5,
                sizeX: 10,
                sizeY: 10,
                thickness: 2
            }))
        },
        30,
        -30,
        (x, y) => ({ x, y }),
        palette
    )
    scene.add(group)
    assert.equal(group.children.length, 2)
    StudioAppearance.paint(scene, style)
    assert.equal(base.material[0].color.getHexString(), '001023')
    assert.equal(
        base.material[1].color.getHexString(),
        KicadTheme.edge.slice(1)
    )
    assert.equal(device.material.color.getHexString(), '222222')
    for (const [index, face] of group.children.entries()) {
        const expected = index ? style.back : style
        for (const key of ['tracks', 'arcs', 'text', 'fills']) {
            const mesh = face.getObjectByName('mask-covered-copper-' + key)
            assert.equal(
                '#' + mesh.material.color.getHexString(),
                key === 'fills' ? expected.fills : expected.tracks
            )
        }
    }
})

test('Tracks lie on top of crossed pours in every scheme, also with equal starting colors', () => {
    const layers = [1, 32]
    const detail = {
        tracks: layers.map((layerId) => ({
            layerId,
            x1: -40,
            y1: 0,
            x2: 40,
            y2: 0,
            width: 8
        })),
        fills: layers.map((layerId) => ({
            layerId,
            x1: -20,
            y1: -20,
            x2: 20,
            y2: 20
        }))
    }
    const { jade } = StudioControls.palettes
    for (const style of [
        ...Object.values(StudioControls.palettes),
        { ...jade, fills: jade.tracks }
    ]) {
        const group = PcbScene3dCopperFactory.buildMaskCoveredGroup(
            THREE,
            detail,
            30,
            -30,
            (x, y) => ({ x, y }),
            StudioAppearance.palette(style)
        )
        group.updateMatrixWorld(true)
        const heights = (kind) =>
            group
                .getObjectsByProperty('name', 'mask-covered-copper-' + kind)
                .map((mesh) => new THREE.Box3().setFromObject(mesh, true))
                .map(({ min, max }) => Math.max(max.z, -min.z))
        const tracks = heights('tracks')
        const fills = heights('fills')
        assert.equal(tracks.length, 2)
        assert.equal(fills.length, 2)
        // In one plane, the rounding of the depth would mix both colors.
        for (const [face, height] of tracks.entries())
            assert.ok(height - fills[face] > 0.01, `${height} ${fills[face]}`)
    }
})

test('Switching schemes recolors the laminate and drills without adding outlines or changing plating', () => {
    const shape = { widthMil: 120, heightMil: 80, thicknessMil: 60 }
    const detail = {
        vias: [
            {
                x: 0,
                y: 0,
                diameter: 25,
                holeDiameter: 9,
                isTentingTop: false,
                solderMaskExpansion: 3
            }
        ]
    }
    for (const contours of [[], [shape, { ...shape, widthMil: 220 }]]) {
        const board = { ...shape, contours }
        const body = PcbScene3dRuntimeBoardMeshes.buildBoardMesh(THREE, {
            board,
            detail
        })
        const drills = PcbScene3dDrillVoidFactory.buildGroup(
            THREE,
            detail,
            30,
            -30,
            undefined,
            { enabled: true, board }
        )
        const scene = new THREE.Group().add(body, drills)
        const pieces = contours.length ? body.children : [body]
        const plated = pieces.map((piece) => piece.material[2].color.clone())
        for (const style of [
            { surface: '#142738', edge: '#526680' },
            { surface: '#0e302b', edge: '#77a690' }
        ]) {
            StudioAppearance.paint(scene, style)
            assert.equal(scene.getObjectByProperty('isLine', true), undefined)
            const mask = new THREE.Color(style.surface)
            const core = new THREE.Color(style.edge)
            for (const [index, piece] of pieces.entries()) {
                const materials = piece.material
                assert.ok(materials[0].color.equals(mask))
                assert.ok(materials[1].color.equals(core))
                assert.ok(materials[2].color.equals(plated[index]))
                assert.ok(
                    materials[3].color.equals(core.clone().multiplyScalar(0.3))
                )
                const taper = piece.getObjectByName('solder-mask-taper')
                assert.ok(taper.material.color.equals(mask))
            }
            const interior = drills.getObjectByName('drill-void-interior')
            assert.ok(interior.material.color.equals(mask))
        }
    }
})

test('Board repaint skips component subtrees and unrelated line loops', () => {
    const scene = new THREE.Scene()
    const body = PcbScene3dRuntimeBoardMeshes.buildBoardMesh(THREE, {
        board: { widthMil: 100, heightMil: 80, thicknessMil: 60 }
    })
    const via = new THREE.Mesh()
    via.name = 'mask-covered-via'
    const component = new THREE.Group()
    component.userData.scene3dSelection = { sourceType: 'external-model' }
    const part = via.clone()
    part.material = via.material.clone()
    const guide = new THREE.LineLoop()
    component.add(part)
    scene.add(body, via, component, guide)
    StudioAppearance.paint(scene, StudioControls.palettes.jade)
    assert.equal(via.material.color.getHexString(), '0e302b')
    assert.equal(part.material.color.getHexString(), 'ffffff')
    assert.equal(guide.material.color.getHexString(), 'ffffff')
})

test('A bare assembly substrate with a separate solder mask retains the core color', () => {
    const body = PcbScene3dRuntimeBoardMeshes.buildBoardMesh(THREE, {
        board: { widthMil: 100, heightMil: 80, thicknessMil: 60 },
        boardAssemblyModel: {}
    })
    const style = StudioControls.palettes.blue
    StudioAppearance.paint(body, style)
    for (const material of body.material.slice(0, 2)) {
        assert.equal('#' + material.color.getHexString(), style.edge)
    }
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
