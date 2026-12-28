// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbScene3dBoardMaterialPalette,
    PcbScene3dRuntime
} from 'pcb-scene3d-viewer/scene3d'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { AssemblyJob } from './AssemblyJob.mjs'
import { BoardScene } from './BoardScene.mjs'
import { StudioAppearance } from './StudioAppearance.mjs'
import { StudioSolder } from './StudioSolder.mjs'

/** One local Three.js workspace per loaded PCB, retained across tab switches. */
export class BoardStudio {
    #runtime
    #description
    #job
    #scene
    #renderer
    #camera
    #controls
    #style
    #frame
    #observer
    #autoFit = true
    #painted
    #filter
    #disposed = false
    #preset = 'isometric'
    #finish

    /** Prepare geometry asynchronously. The editor can replace this board before it completes. */
    async mount(node, snapshot, progress) {
        const description = await BoardScene.create(snapshot)
        if (this.#disposed) return
        this.#description = description
        const scene = PcbScene3dBoardMaterialPalette.forView(
            description,
            StudioAppearance.palette(this.#style)
        )
        // The runtime's whenReady resolves as soon as the board is interactive.
        // Wait for the last embedded model before enabling PNG or adding fallbacks.
        const loaded = new Promise((resolve) => {
            this.#finish = resolve
        })
        this.#runtime = new PcbScene3dRuntime(node, scene, {
            loadRuntimeModules: () => this.#modules(),
            modelLoaderOptions: { allowNetworkModelFetch: false },
            setDiagnostics: (messages) => {
                if (
                    messages.some((value) =>
                        value.startsWith('3D preview could not start')
                    )
                )
                    console.warn(messages[0])
            },
            onProgress: (row) => {
                if (row.stage === 'error' || row.stage === 'complete')
                    this.#finish?.(row.stage)
                if (!this.#disposed) progress(row.overall)
            }
        })
        const result = await loaded
        this.#finish = null
        if (this.#disposed) return
        if (result !== 'complete' || !this.#renderer)
            throw new Error('3D initialization failed')
        this.#components()
        this.#painted = null
        this.#apply()
        // The runtime's earlier observer updates the aspect first. Keep
        // the whole board visible until the user takes over the camera.
        this.#observer = new ResizeObserver(() => {
            if (this.#autoFit && node.clientWidth && node.clientHeight)
                this.#fit()
        })
        this.#observer.observe(node)
        if (node.clientWidth && node.clientHeight) this.#fit()
    }

    /** Bind only this viewer's Three.js objects via the public runtime factory. */
    #modules() {
        const studio = this
        class StudioScene extends THREE.Scene {
            #solder = new StudioSolder()

            /** Capture the scene on first draw, including the runtime's camera and WebGL canvas. */
            onBeforeRender(renderer, scene, camera) {
                if (!studio.#renderer) {
                    studio.#renderer = renderer
                    studio.#scene = this
                    studio.#camera = camera
                    StudioAppearance.light(this, renderer, studio.#style)
                }
                this.#solder.apply(this, studio.#style, !!studio.#finish)
                const filter = StudioAppearance.dropShadow(
                    studio.#style,
                    camera
                )
                if (studio.#filter !== filter) {
                    renderer.domElement.style.filter = filter
                    studio.#filter = filter
                }
            }
        }
        class StudioOrbit extends OrbitControls {
            /** Keep controls available for accessible zoom and camera actions. */
            constructor(camera, canvas) {
                super(camera, canvas)
                studio.#controls = this
                this.addEventListener('start', () => {
                    studio.#autoFit = false
                })
            }
        }
        return {
            THREE: { ...THREE, Scene: StudioScene },
            OrbitControls: StudioOrbit
        }
    }

    /** Display embedded parts and generated fallback packages together. */
    #components() {
        const visible = this.#style.components
        if (!visible) this.#runtime.setSelectedDesignator('')
        this.#scene.traverse((node) => {
            if (node.userData?.scene3dSelection?.sourceType === 'static-body')
                node.parent.visible = visible
        })
        this.#runtime.setToggle('external-models', visible)
        this.#runtime.setToggle('fallback-bodies', visible)
    }

    /** Fit the real board, including packages, with breathing room for the drop shadow. */
    #fit() {
        const camera = this.#camera
        if (!camera) return
        // A single enclosing box invents empty corners above the PCB and
        // below connectors. Project individual part boxes to fit narrow phones.
        const projection = new THREE.Matrix4().multiplyMatrices(
            camera.projectionMatrix,
            camera.matrixWorldInverse
        )
        const box = new THREE.Box3()
        const matrix = new THREE.Matrix4()
        let radius = 0
        this.#scene.traverseVisible((node) => {
            if (!node.isMesh) return
            const geometry = node.isInstancedMesh ? node : node.geometry
            if (!geometry.boundingBox) geometry.computeBoundingBox()
            if (geometry.boundingBox.isEmpty()) return
            matrix.multiplyMatrices(projection, node.matrixWorld)
            box.copy(geometry.boundingBox).applyMatrix4(matrix)
            radius = Math.max(
                radius,
                Math.abs(box.min.x),
                Math.abs(box.max.x),
                Math.abs(box.min.y),
                Math.abs(box.max.y)
            )
        })
        if (!Number.isFinite(radius) || radius < 0.01) return
        camera.zoom = THREE.MathUtils.clamp(
            (camera.zoom * 0.9) / radius,
            0.06,
            12
        )
        camera.updateProjectionMatrix()
        this.#draw()
    }

    /** Reset the inspection angle before moving between faces, even when panned. */
    preset(value = this.#preset) {
        if (!this.#camera) return
        this.#autoFit = true
        this.#preset = value
        this.#camera.zoom = 1
        this.#runtime.setPreset('isometric')
        if (value !== 'isometric') this.#runtime.setPreset(value)
        this.#fit()
    }

    /** Keyboard-accessible magnification independent of touch and orbit input. */
    zoom(factor) {
        if (!this.#camera) return
        this.#autoFit = false
        this.#camera.zoom = THREE.MathUtils.clamp(
            this.#camera.zoom * factor,
            0.06,
            12
        )
        this.#camera.updateProjectionMatrix()
        this.#draw()
    }

    /** Coalesce picker and slider updates without rebuilding the board or resetting the orbit. */
    update(style) {
        const old = this.#style
        this.#style = style
        if (!this.#renderer || this.#disposed) return
        if (old.components !== style.components) this.#components()
        if (!this.#frame)
            this.#frame = requestAnimationFrame(() => {
                this.#frame = null
                this.#apply()
            })
    }

    /** Flush current material and light properties before repainting. */
    #apply() {
        if (StudioAppearance.needsPaint(this.#painted, this.#style)) {
            StudioAppearance.paint(this.#scene, this.#style)
            this.#painted = this.#style
        }
        StudioAppearance.light(this.#scene, this.#renderer, this.#style)
        this.#draw()
    }

    /** Notify the same runtime that owns the camera and shadow map. */
    #draw() {
        this.#controls.dispatchEvent({ type: 'change' })
    }

    /** Export the real assembly independently of zoom, selections and screen resolution. */
    async assembly(format, name, progress) {
        if (this.#job || this.#disposed) throw new Error('Export unavailable.')
        this.#job = new AssemblyJob()
        try {
            return await this.#job.run(
                {
                    description: this.#description,
                    style: this.#style,
                    preset: this.#preset,
                    format,
                    name
                },
                progress
            )
        } finally {
            this.#job = null
        }
    }

    /** Stop an active conversion without resetting the camera or materials. */
    cancelExport() {
        this.#job?.cancel()
    }

    /** Save the current camera view with the exact selected backdrop and shadow. */
    async png(background) {
        this.#runtime.setSelectedDesignator('')
        this.#apply()
        this.#renderer.render(this.#scene, this.#camera)
        const image = StudioAppearance.image(
            this.#renderer.domElement,
            background,
            StudioAppearance.shadow(this.#style, this.#camera)
        )
        return new Promise((resolve, reject) =>
            image.toBlob((blob) => {
                if (blob) resolve(blob)
                else reject(new Error('PNG encoding failed'))
            }, 'image/png')
        )
    }

    /** Release the worker, local GPU resources, listeners and outstanding frame. */
    dispose() {
        this.#disposed = true
        this.cancelExport()
        this.#description = null
        this.#finish?.('cancelled')
        if (this.#frame) cancelAnimationFrame(this.#frame)
        this.#observer?.disconnect()
        this.#runtime?.dispose()
        this.#renderer = null
        this.#scene = null
        this.#controls = null
        this.#camera = null
    }
}
