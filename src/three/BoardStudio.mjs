// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbScene3dBoardMaterialPalette,
    PcbScene3dRuntime
} from 'pcb-scene3d-viewer/scene3d'
import * as THREE from 'three'
import { OrbitControls } from 'three/addons/controls/OrbitControls.js'
import { AssemblyHighlights } from './AssemblyHighlights.mjs'
import { AssemblyJob } from './AssemblyJob.mjs'
import { BoardScene } from './BoardScene.mjs'
import { StudioAppearance } from './StudioAppearance.mjs'
import { StudioBadges } from './StudioBadges.mjs'
import { StudioHighlights } from './StudioHighlights.mjs'
import { StudioPointer } from './StudioPointer.mjs'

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
    #painted
    #filter
    #disposed = false
    #preset = 'isometric'
    #finish
    #snapshot
    #badges
    #highlights
    #pointer
    #saving = false

    /** Prepare geometry asynchronously. The editor can replace this board before it completes. */
    async mount(node, snapshot, progress, actions) {
        this.#snapshot = snapshot
        const description = await BoardScene.create(snapshot)
        if (this.#disposed) return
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
            fitToView: true,
            loadRuntimeModules: () => this.#modules(),
            // Keep the editor's multi-selection authoritative over the viewer's single pick.
            setSelection: () => this.#runtime?.setSelectedDesignator(''),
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
        BoardStudio.applyVisibility(this.#runtime, this.#style, true)
        // Links can start with another camera. Set it before the first frame.
        if (this.#preset !== 'isometric') this.preset()
        const result = await loaded
        this.#finish = null
        if (this.#disposed) return
        if (result !== 'complete' || !this.#renderer)
            throw new Error('3D initialization failed')
        this.#description = description
        BoardStudio.applyVisibility(this.#runtime, this.#style)
        this.#highlights = new StudioHighlights(
            this.#scene,
            description,
            this.#snapshot
        )
        this.#badges = new StudioBadges(node, description, this.#snapshot)
        this.#pointer = new StudioPointer(node, {
            ...actions,
            badge: (id) =>
                this.#snapshot.badges.find((badge) => badge.id === id),
            point: ({ x, y }, side) =>
                this.#badges.point(this.#camera, new THREE.Vector2(x, y), side),
            pick: ({ x, y }) =>
                this.#highlights.pick(this.#camera, new THREE.Vector2(x, y))
        })
        this.#painted = null
        this.#apply()
    }

    /** Bind only this viewer's Three.js objects via the public runtime factory. */
    #modules() {
        const studio = this
        class StudioScene extends THREE.Scene {
            /** Capture the scene on first draw, including the runtime's camera and WebGL canvas. */
            onBeforeRender(renderer, scene, camera) {
                if (!studio.#renderer) {
                    studio.#renderer = renderer
                    studio.#scene = this
                    studio.#camera = camera
                    StudioAppearance.light(this, renderer, studio.#style)
                }
                studio.#highlights?.apply(
                    studio.#saving
                        ? {
                              highlightedFootprints:
                                  studio.#snapshot.highlightedFootprints,
                              highlightColor: studio.#snapshot.highlightColor
                          }
                        : studio.#snapshot
                )
                studio.#badges?.render(camera, studio.#snapshot)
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
            }
        }
        return {
            THREE: { ...THREE, Scene: StudioScene },
            OrbitControls: StudioOrbit
        }
    }

    /** Restore switches before the first frame and add fallback packages once models finish. */
    static applyVisibility(runtime, style, loading = false) {
        if (!style.components) runtime.setSelectedDesignator('')
        runtime.setToggles({
            'static-bodies': style.components,
            'external-models': style.components,
            'fallback-bodies': style.components && !loading,
            solder: style.components && style.solder
        })
    }

    /** Group only individually controllable placements, even for repeated filenames. */
    static modelGroups(runtime, components) {
        const groups = []
        const seen = new Set()
        for (const { componentKey, designator } of components) {
            const key = String(componentKey || designator || '').trim()
            if (!key || seen.has(key)) continue
            seen.add(key)
            const models = runtime.getComponentModels(key)
            if (models.length > 1)
                groups.push({ key, reference: designator || key, models })
        }
        return groups
    }

    /** Read actual loaded placements after the final model finishes. */
    modelGroups() {
        return BoardStudio.modelGroups(
            this.#runtime,
            this.#description.components
        )
    }

    /** Keep this visibility choice in the current scene and its PNG capture. */
    setModelHidden(key, index, hidden) {
        this.#runtime.setModelHidden(key, index, hidden)
    }

    /** Reset the camera and fit all visible parts in the requested view. */
    preset(value = this.#preset) {
        this.#preset = value
        this.#runtime?.setPreset(value, { fit: true })
    }

    /** Keyboard-accessible magnification independent of touch and orbit input. */
    zoom(factor) {
        this.#runtime?.zoomBy(factor)
    }

    /** Determine the visible face after orbiting, independent of the last preset button. */
    visibleSide() {
        return this.#badges?.side(this.#camera) ?? 'front'
    }

    /** Release gesture and hover state when this tab closes. */
    pause() {
        this.#pointer?.cancel()
    }

    /** Repaint annotations without preparing geometry or changing the camera. */
    annotate(snapshot) {
        this.#snapshot = snapshot
        if (this.#highlights && !this.#disposed) this.#draw()
    }

    /** Coalesce picker and slider updates without rebuilding the board or resetting the orbit. */
    update(style) {
        const old = this.#style
        this.#style = style
        if (!this.#runtime || this.#disposed) return
        if (old.components !== style.components || old.solder !== style.solder)
            BoardStudio.applyVisibility(this.#runtime, style, !!this.#finish)
        if (!this.#renderer) return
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

    /** Pass only persistent annotations to the worker. Source bytes and hover state stay in the editor. */
    #annotations() {
        const {
            badges,
            badgeStyle,
            highlightColor,
            highlightedFootprints,
            sourceFormat
        } = this.#snapshot
        if (
            !this.#style.exportAnnotations ||
            !(badges.length || highlightedFootprints.length)
        )
            return
        return {
            badges,
            badgeStyle,
            highlightColor,
            sourceFormat,
            selection: AssemblyHighlights.selection(
                this.#description,
                this.#snapshot
            )
        }
    }

    /** Export the assembly independently of zoom and screen resolution. */
    async assembly(format, name, progress) {
        if (this.#job || this.#disposed) throw new Error('Export unavailable.')
        this.#job = new AssemblyJob()
        try {
            return await this.#job.run(
                {
                    description: this.#description,
                    annotations: this.#annotations(),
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
        this.#saving = true
        try {
            this.#renderer.render(this.#scene, this.#camera)
        } finally {
            this.#saving = false
        }
        const image = StudioAppearance.image(
            this.#renderer.domElement,
            background,
            StudioAppearance.shadow(this.#style, this.#camera)
        )
        if (this.#snapshot.hoveredFootprintId) this.#draw()
        if (this.#snapshot.badges.length)
            await this.#badges.paint(
                image.getContext('2d'),
                image.width,
                image.height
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
        this.#pointer?.dispose()
        this.#badges?.dispose()
        this.#highlights?.dispose()
        this.#runtime?.dispose()
        this.#snapshot = null
        this.#highlights = null
        this.#badges = null
        this.#pointer = null
        this.#renderer = null
        this.#scene = null
        this.#controls = null
        this.#camera = null
    }
}
