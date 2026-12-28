// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import * as THREE from 'three'
import {
    PcbScene3dBoardMaterialPalette,
    PcbScene3dCopperFactory
} from 'pcb-scene3d-viewer/scene3d'
import { AppState } from '../src/core/AppState.mjs'
import { CoveredCopper } from '../src/core/CoveredCopper.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { StudioAppearance } from '../src/three/StudioAppearance.mjs'
import { StudioAssembly } from '../src/three/StudioAssembly.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'
import { StylePresets } from '../src/ui/StylePresets.mjs'

const detail = {
    tracks: [1, 32].map((layerId) => ({
        layerId,
        x1: -40,
        y1: 0,
        x2: 40,
        y2: 0,
        width: 8
    })),
    fills: [1, 32].map((layerId) => ({
        layerId,
        x1: -20,
        y1: -20,
        x2: 20,
        y2: 20
    }))
}

/** Builds covered copper on both faces with the given viewer options. */
function copper(options) {
    return PcbScene3dCopperFactory.buildMaskCoveredGroup(
        THREE,
        detail,
        30,
        -30,
        (x, y) => ({ x, y }),
        options
    )
}

/** Collects the displayed colors of one copper kind on both faces. */
function colorsOf(group, kind) {
    return group
        .getObjectsByProperty('name', 'mask-covered-copper-' + kind)
        .map((mesh) => '#' + mesh.material.color.getHexString())
}

test('Covered copper has the tint of the ECAD Forge preview for every mask hue', () => {
    for (const mask of [
        0x2a5f27, 0x1a417a, 0x7a1a1a, 0x5a1a6a, 0x1a5a5b, 0x303030, 0xffffff, 0
    ]) {
        // The viewer shows the bare mask of this board darker than its tracks.
        const face =
            '#' +
            PcbScene3dBoardMaterialPalette.resolveBoardSurfaceColor({
                surfaceColor: mask
            })
                .toString(16)
                .padStart(6, '0')
        const [expected] = colorsOf(copper({ solderMaskColor: mask }), 'tracks')
        const actual = CoveredCopper.color(face)
        for (const index of [1, 3, 5]) {
            const channel = (color) =>
                parseInt(color.slice(index, index + 2), 16)
            assert.ok(
                Math.abs(channel(actual) - channel(expected)) <= 2,
                `${face}: ${actual} instead of ${expected}`
            )
        }
    }
    const { surface, tracks, fills } = StudioControls.forge
    assert.equal(CoveredCopper.color(surface), tracks)
    assert.equal(CoveredCopper.color(surface), fills)
})

test('The localized switch starts off, only file and ECAD Forge colors cover the tracks', () => {
    assert.match(
        StudioControls.colors(),
        /data-de="Leiterbahnen unter Lötstopplack">Tracks under solder mask<\/span><input type="checkbox" role="switch" data-studio="coveredTracks"/
    )
    assert.equal(StudioSettings.normalize().coveredTracks, false)
    assert.equal(StudioControls.forge.coveredTracks, true)
    const schemes = Object.values(StudioControls.palettes)
    assert.equal(schemes.length, 4)
    const state = new AppState({ board: {} })
    for (const scheme of schemes) {
        state.patch({ studio: { ...StudioControls.forge, linked: false } })
        assert.equal(state.getSnapshot().studio.coveredTracks, true)
        const { studio } = state.patch({ studio: { ...scheme, linked: false } })
        assert.equal(studio.coveredTracks, false)
        assert.equal(StudioSettings.materials(studio).tracks, scheme.tracks)
    }
})

test('Covering keeps the copper colors and the 2D link, and survives a project ZIP', () => {
    const state = new AppState({
        board: {},
        sourceFileName: 'sample.PcbDoc',
        sourceBytes: new Uint8Array([5, 6, 7]),
        layerStyles: StylePresets.create('jade')
    })
    const { studio } = state.patch({ studio: { coveredTracks: true } })
    assert.equal(studio.linked, true)
    assert.equal(studio.tracks, '#44d6a5')
    const visible = StudioSettings.materials(studio)
    assert.equal(visible.tracks, CoveredCopper.color(studio.surface))
    assert.equal(visible.fills, visible.tracks)

    // A linked board takes the new mask, and its covered tracks follow.
    const blue = state.patch({ layerStyles: StylePresets.create('blue') })
    assert.equal(blue.studio.coveredTracks, true)
    assert.equal(
        StudioSettings.materials(blue.studio).tracks,
        CoveredCopper.color('#102845')
    )

    const bytes = ProjectArchive.create(blue)
    const { settings } = ProjectArchive.find([{ name: 'board.zip', bytes }])
    const restored = state.patch({ board: {}, ...settings })
    assert.deepEqual(restored.studio, blue.studio)
    assert.equal(state.patch({ board: {} }).studio.coveredTracks, false)
})

test('The switch repaints tracks and pours on both faces without a new scene', () => {
    const style = { ...StudioControls.palettes.copper }
    const covered = { ...style, coveredTracks: true }
    assert.equal(StudioAppearance.needsPaint(style, covered), true)
    assert.equal(StudioAppearance.needsPaint(covered, { ...covered }), false)
    const group = copper(StudioAppearance.palette(style))
    assert.deepEqual(colorsOf(group, 'tracks'), [style.tracks, style.tracks])
    const tint = CoveredCopper.color(style.surface)
    StudioAppearance.paint(group, covered)
    assert.deepEqual(colorsOf(group, 'tracks'), [tint, tint])
    assert.deepEqual(colorsOf(group, 'fills'), [tint, tint])
    StudioAppearance.paint(group, style)
    assert.deepEqual(colorsOf(group, 'tracks'), [style.tracks, style.tracks])
    assert.deepEqual(colorsOf(group, 'fills'), [style.fills, style.fills])
})

test('GLB files contain the covered copper color', async () => {
    const style = StudioSettings.normalize({
        ...StudioControls.palettes.blue,
        coveredTracks: true
    })
    const { bytes } = await StudioAssembly.create({
        description: {
            sourceFormat: 'kicad',
            board: {
                widthMil: 1000,
                heightMil: 500,
                thicknessMil: 60,
                centerX: 0,
                centerY: 0
            },
            detail: {
                tracks: [
                    { x1: 0, y1: 0, x2: 100, y2: 100, width: 10, layerCode: 1 }
                ]
            },
            components: []
        },
        style,
        format: 'glb',
        name: 'covered'
    })
    const length = new DataView(bytes.buffer, bytes.byteOffset).getUint32(
        12,
        true
    )
    const { nodes, meshes, materials } = JSON.parse(
        new TextDecoder().decode(bytes.subarray(20, 20 + length))
    )
    const { mesh } = nodes.find(({ name }) => name === 'copper-top-track-1')
    const [{ material }] = meshes[mesh].primitives
    const expected = new THREE.Color(CoveredCopper.color(style.surface))
    materials[material].pbrMetallicRoughness.baseColorFactor
        .slice(0, 3)
        .forEach((value, index) =>
            assert.ok(Math.abs(value - expected.toArray()[index]) < 1e-3)
        )
})
