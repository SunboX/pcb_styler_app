// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import {
    PcbScene3dExternalModels,
    PcbScene3dRuntime,
    PcbScene3dStepLoader
} from 'pcb-scene3d-viewer/scene3d'
import * as THREE from 'three'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { AssemblyPlacements } from '../src/three/AssemblyPlacements.mjs'
import { BoardScene } from '../src/three/BoardScene.mjs'
import { StudioAssembly } from '../src/three/StudioAssembly.mjs'

test('An embedded Altium package with an off-centre origin stays under its badge in the exported model', async () => {
    const name = 'NODEMCU_ESP12.PcbDoc'
    const bytes = await readFile(
        new URL('../src/demo/' + name, import.meta.url)
    )
    const snapshot = await new BoardFileLoader().loadEntries([{ name, bytes }])
    const { board, externalPlacements } = await BoardScene.create(snapshot)
    const chip = externalPlacements.find((p) => p.designator === 'U2')
    const description = {
        board,
        sourceFormat: 'altium',
        externalPlacements: [chip]
    }
    const root = new THREE.Group()
    const scale = PcbScene3dRuntime.resolveViewScale('top', description)
    root.scale.set(scale.x, scale.y, scale.z)
    const stepLoader = new PcbScene3dStepLoader({
        stepWorkerFactory: null,
        importerLoader: () => import('trislate')
    })
    try {
        const errors = await PcbScene3dExternalModels.loadIntoScene({
            three: THREE,
            sceneDescription: description,
            externalModelsGroup: root,
            modelViewScale: scale,
            modelLoaderOptions: { allowNetworkModelFetch: false },
            stepLoader
        })
        assert.deepEqual(errors, [])
    } finally {
        stepLoader.dispose()
    }
    const center = new THREE.Box3()
        .setFromObject(root, true)
        .getCenter(new THREE.Vector3())
    const prepared = AssemblyPlacements.resolve(description, root)
    assert.equal(chip.modelTransform.rotationDeg.z, 0)
    assert.equal(
        prepared.externalPlacements[0].modelTransform.rotationDeg.z,
        180
    )
    const result = await StudioAssembly.create({
        description: prepared,
        style: StudioSettings.normalize(),
        format: 'glb',
        name: 'U2',
        annotations: {
            badges: [
                {
                    x: board.centerX + center.x,
                    y: board.centerY - center.y,
                    side: 'front',
                    text: 'U2'
                }
            ]
        }
    })
    const { scene } = await new GLTFLoader().parseAsync(
        result.bytes.slice().buffer,
        ''
    )
    scene.updateMatrixWorld(true)
    const part = new THREE.Box3(),
        badge = new THREE.Box3()
    scene.traverse((node) => {
        if (!node.isMesh) return
        if (node.name.startsWith('component-U2'))
            part.expandByObject(node, true)
        if (node.name.startsWith('badge-1-front-fill'))
            badge.expandByObject(node, true)
    })
    for (const bounds of [part, badge]) {
        assert.ok(!bounds.isEmpty())
        const p = bounds.getCenter(new THREE.Vector3()).multiplyScalar(1000)
        assert.ok(Math.abs(p.x - center.x * 0.0254) < 0.003)
        assert.ok(Math.abs(p.z + center.y * 0.0254) < 0.003)
    }
    assert.ok(badge.min.y > part.max.y)
})
