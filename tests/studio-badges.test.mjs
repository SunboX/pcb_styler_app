// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import * as THREE from 'three'
import {
    PcbScene3dCameraRig,
    PcbScene3dRuntime
} from 'pcb-scene3d-viewer/scene3d'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { BoardScene } from '../src/three/BoardScene.mjs'
import { StudioBadges } from '../src/three/StudioBadges.mjs'

/** Emulate a viewport with a single visible badge, retaining its transform for measurement. */
function viewport() {
    const group = {
        style: {},
        getAttribute: () => '',
        setAttribute: (_, value) => (group.transform = value)
    }
    const node = {
        clientWidth: 800,
        clientHeight: 600,
        append: (svg) => (node.svg = svg),
        ownerDocument: {
            createElementNS: () => ({
                style: {},
                setAttribute: () => {},
                querySelector: () => null,
                querySelectorAll: () => [group],
                remove: () => (node.svg = null)
            })
        },
        group
    }
    return node
}

/** Allow only arithmetic rounding at the project / unproject boundary. */
function near(a, b) {
    assert.ok(Math.abs(a - b) < 1e-6, `${a} does not match ${b}`)
}

for (const name of ['NODEMCU_ESP12.PcbDoc', 'RP2040_minimal.kicad_pcb']) {
    test(`Badges stay at the same board point in both editors and on both faces of ${name}`, async () => {
        const bytes = await readFile(
            new URL('../src/demo/' + name, import.meta.url)
        )
        const snapshot = await new BoardFileLoader().loadEntries([
            { name, bytes }
        ])
        const scene = await BoardScene.create(snapshot)
        const node = viewport()
        const overlay = new StudioBadges(node, scene, snapshot)
        const camera = new PcbScene3dCameraRig().createCamera(
            THREE,
            4 / 3,
            5000
        )
        // The same anchor as a real component in the document and its 3D counterpart.
        const first = (snapshot.board.footprints ||
            snapshot.board.pcb.components)[0]
        const part = scene.components.find(
            (p) => p.designator === (first.reference || first.designator)
        )
        const { x, y } = first
        snapshot.badges = [
            { id: 'front', side: 'front', x, y, text: 'A', rotation: 32 },
            { id: 'back', side: 'back', x, y, text: 'B', rotation: 32 }
        ]
        for (const preset of ['isometric', 'underneath', 'top', 'bottom']) {
            const side =
                preset === 'bottom' || preset === 'underneath'
                    ? 'back'
                    : 'front'
            if (preset === 'underneath') {
                camera.position.set(1600, -3200, -2200)
                camera.lookAt(80, 60, 0)
            } else {
                PcbScene3dCameraRig.applyPreset(camera, null, preset, scene)
            }
            camera.zoom = 1.3
            camera.updateProjectionMatrix()
            camera.updateMatrixWorld()
            assert.equal(overlay.side(camera), side)
            overlay.render(camera, snapshot)
            assert.ok(node.svg.innerHTML.includes(`data-badge-id="${side}"`))
            assert.equal(node.svg.innerHTML.match(/data-badge-id=/g).length, 1)
            assert.match(
                node.svg.innerHTML,
                side === 'front' ? /rotate\(32\)/ : /rotate\(328\)/
            )
            const [, px, py, scale] =
                /^translate\((\S+) (\S+)\) scale\((\S+)\)/u.exec(
                    node.group.transform
                )
            const point = new THREE.Vector3(
                part.positionMil.x,
                part.positionMil.y,
                ((side === 'front' ? 1 : -1) * scene.board.thicknessMil) / 2
            ).multiply(PcbScene3dRuntime.resolveViewScale(preset, scene))
            const expected = point.clone().project(camera)
            near(+px, (1 + expected.x) * 400)
            near(+py, (1 - expected.y) * 300)
            const millimetre = point
                .add(
                    new THREE.Vector3(1000 / 25.4, 0, 0).applyQuaternion(
                        camera.quaternion
                    )
                )
                .project(camera)
            near(+scale, (millimetre.x - expected.x) * 400)
            const original = overlay.point(
                camera,
                new THREE.Vector2(expected.x, expected.y)
            )
            near(original.x, x)
            near(original.y, y)
        }
        overlay.render(camera, { badges: [] })
        assert.equal(node.svg, null)
    })
}

test('A hidden viewport or a ray parallel to the mask cannot relocate a badge', () => {
    const node = viewport()
    const overlay = new StudioBadges(
        node,
        { board: { centerX: 80, centerY: 40, thicknessMil: 60 } },
        { sourceFormat: 'altium' }
    )
    const camera = new THREE.PerspectiveCamera()
    camera.position.set(1200, 0, 0)
    camera.lookAt(0, 0, 0)
    camera.updateMatrixWorld()
    assert.equal(overlay.point(camera, new THREE.Vector2()), null)
    node.clientHeight = 0
    assert.equal(overlay.point(camera, new THREE.Vector2(0.2, 0.3)), null)
    overlay.render(camera, { badges: [{ side: 'front' }] })
    assert.equal(node.svg, undefined)
})
