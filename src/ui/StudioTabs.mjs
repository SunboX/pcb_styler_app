// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StudioControls } from './StudioControls.mjs'
import { StudioModels } from './StudioModels.mjs'
import { StudioSettings } from '../core/StudioSettings.mjs'

/** Find one installed control. */
const $ = (selector) => document.querySelector(selector)
/** Find the current group of controls. */
const all = (selector) => document.querySelectorAll(selector)

/** Orchestrates the independent 2D and 3D views of the current open document. */
export class StudioTabs {
    #state
    #controller
    #snapshot
    #studio
    #active = false
    #generation = 0
    #ready = false
    #backdrop
    #camera = 'isometric'
    #moved = () => {}

    /** Bind only the lightweight editor. WebGL and scene preparation start on the first visit. */
    constructor(state, controller) {
        this.#controller = controller
        this.#state = state
        StudioControls.install()
        for (const tab of all('.studio-tabs button')) {
            tab.onclick = () => {
                this.#select(tab.id === 'tab3d')
                this.#moved()
            }
            tab.onkeydown = (event) => {
                if (
                    !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(
                        event.key
                    )
                )
                    return
                event.preventDefault()
                const show =
                    event.key === 'End' ||
                    (event.key !== 'Home' && !this.#active)
                this.#select(show)
                this.#moved()
                $(show ? '#tab3d' : '#tab2d').focus()
            }
        }
        for (const button of all('button[data-panel]')) {
            button.onclick = () => {
                this.#showPanel(button.dataset.panel)
                this.#moved()
            }
        }
        for (const button of all('[data-camera]')) {
            button.onclick = () => {
                this.#camera = button.dataset.camera
                this.#studio?.preset(this.#camera)
                this.#pressed('[data-camera]', button)
                this.#refresh()
                this.#moved()
            }
        }
        for (const button of all('#studioPresetControls button')) {
            button.onclick = () => {
                const renderPreset = button.dataset.renderPreset
                if (this.#snapshot.studio.linked)
                    this.#state.setValue('renderPreset', renderPreset)
                else this.#patch({ renderPreset })
            }
        }
        for (const button of all('[data-scheme]')) {
            button.onclick = () =>
                this.#manual(StudioControls.palettes[button.dataset.scheme])
        }
        for (const input of all('[data-studio]'))
            input.oninput = () => this.#edit(input)
        for (const input of all('[data-hex]')) {
            input.onchange = () => {
                const value = input.value.trim().replace(/^#?/, '#')
                if (/^#[a-f0-9]{6}$/i.test(value))
                    this.#changeColor(input.dataset.hex, value.toLowerCase())
                input.value = $(
                    '#paint-' + input.dataset.hex
                ).value.toUpperCase()
            }
            input.onkeydown = (e) => {
                if (e.key === 'Escape')
                    input.value = $(
                        '#paint-' + input.dataset.hex
                    ).value.toUpperCase()
                if (['Escape', 'Enter'].includes(e.key)) input.blur()
            }
        }
        for (const button of all('[data-studio-action]'))
            button.onclick = () => this.#action(button.dataset.studioAction)
        $('#themeSwitch').addEventListener('click', () => this.#refresh())
        state.subscribe((snapshot, keys) => this.#sync(snapshot, keys))
    }

    /**
     * The open tab, the phone panel and the camera preset for a link.
     * @returns {{ view: string, panel: string, camera: string }}
     */
    get place() {
        return {
            view: this.#active ? '3d' : '2d',
            panel: $('.workspace').dataset.panel ?? 'colors',
            camera: this.#camera
        }
    }

    /**
     * Reports when the user changes the tab, the panel or the camera preset.
     * @param {() => void} callback
     * @returns {void}
     */
    bindPlaceChange(callback) {
        this.#moved = callback
    }

    /**
     * Returns to the place of a link once its board is open.
     * @param {{ view: string, panel: string, camera: string }} place
     * @returns {void}
     */
    restore({ view, panel, camera }) {
        this.#showPanel(panel)
        this.#camera = camera
        this.#pressed('[data-camera]', $(`[data-camera="${camera}"]`))
        this.#studio?.preset(camera)
        this.#select(view === '3d')
        this.#refresh()
    }

    /** Phones show one group of 3D controls at a time. */
    #showPanel(name) {
        $('.workspace').dataset.panel = name
        this.#pressed('button[data-panel]', $(`button[data-panel="${name}"]`))
    }

    /** Keep mutually exclusive choices visually stable. */
    #pressed(selector, current) {
        for (const node of all(selector))
            node.setAttribute('aria-pressed', String(node === current))
    }

    /** Both panels retain their live DOM and independent camera. */
    #select(active) {
        if (this.#active === active) return
        if (!active) this.#studio?.pause()
        this.#active = active
        this.#controller.setStudioPlane(
            active ? () => this.#studio?.visibleSide() ?? 'front' : null
        )
        StudioControls.moveAnnotations(active)
        const frame = $('#panel2d')
        $('.workspace').classList.toggle('view-3d', active)
        frame.hidden = active
        $('#panel3d').hidden = !active
        for (const tab of all('.studio-tabs button')) {
            const selected = (tab.id === 'tab3d') === active
            tab.tabIndex = selected ? 0 : -1
            tab.setAttribute('aria-selected', String(selected))
        }
        if (!active) return
        if (this.#studio) {
            this.#studio.annotate(this.#snapshot)
            this.#refresh()
        } else this.#load()
    }

    /** Clear the old canvas even when a file is replaced during loading. */
    #sync(snapshot, keys) {
        const newBoard = snapshot.board !== this.#snapshot?.board
        const changed =
            snapshot.studio !== this.#snapshot?.studio ||
            snapshot.renderPreset !== this.#snapshot?.renderPreset ||
            snapshot.side !== this.#snapshot?.side
        this.#snapshot = snapshot
        if (
            !newBoard &&
            this.#active &&
            keys.some((key) =>
                [
                    'badges',
                    'badgeStyle',
                    'highlightedFootprints',
                    'hoveredFootprintId',
                    'highlightColor'
                ].includes(key)
            )
        )
            this.#studio?.annotate(snapshot)
        if (!newBoard && !changed) return
        const theme = StudioControls.themes[snapshot.renderPreset]
        $('#kicadLegend').hidden = snapshot.renderPreset !== 'kicad'
        $('#altiumLegend').hidden = snapshot.renderPreset !== 'altium'
        $('#stylePalette').hidden = !!theme
        $('.side-panel .layers').hidden = !!theme
        if (theme)
            $('#panel2d').style.setProperty(
                '--pcb-background',
                theme.workspace ?? theme.background
            )
        if (newBoard) {
            this.#generation++
            StudioModels.mount($('#studioModels'), null)
            this.#ready = false
            this.#camera = 'isometric'
            this.#exportStatus(false)
            $('#assemblyNotice').hidden = true
            this.#studio?.dispose()
            this.#studio = null
            if (!snapshot.board) this.#select(false)
            else if (this.#active) this.#load()
        } else if (changed && this.#active) this.#refresh()
    }

    /** Fixed profiles overlay both copper faces without overwriting the manual material settings. */
    #style() {
        const { studio: settings, renderPreset: flatPreset } = this.#snapshot
        const renderPreset = settings.linked
            ? flatPreset
            : settings.renderPreset
        const studio = {
            ...settings,
            renderPreset,
            dark: document.documentElement.dataset.theme === 'dark'
        }
        const theme = StudioControls.themes[renderPreset]
        if (!theme) return studio
        return {
            ...studio,
            ...StudioSettings.fromTheme(theme, 'front'),
            // Editor profiles identify the copper layers by color.
            coveredTracks: false,
            back: StudioSettings.fromTheme(theme, 'back')
        }
    }

    /** Named underside views also show the correct rear copper in the color editor. */
    #showBottom() {
        return (
            $('[data-camera="bottom"]').getAttribute('aria-pressed') === 'true'
        )
    }

    /** Restore the file's physical colors independently of the current editor scheme. */
    #filePalette() {
        const mask = StudioSettings.fromKicad(
            this.#snapshot.board?.solderMaskColor
        )
        if (mask) return mask
        const colors = StudioSettings.fromAltium(
            this.#snapshot.board?.pcb?.appearance3d,
            this.#showBottom() ? 'back' : 'front'
        )
        // The file describes a finished board, whose mask covers the tracks.
        return colors && { ...colors, coveredTracks: true }
    }

    /** Editable materials of the visible face, including those of a fixed editor profile. */
    #faceColors() {
        const style = this.#style()
        const { surface, edge, tracks, fills } =
            this.#showBottom() && style.back ? style.back : style
        const { coveredTracks } = style
        return { surface, edge, tracks, fills, coveredTracks }
    }

    /** Use immutable, validated settings for both the form and the rendered image. */
    #refresh() {
        if (!this.#active) return
        const style = this.#style()
        const display =
            this.#showBottom() && style.back
                ? { ...style, ...style.back }
                : style
        const visible = StudioSettings.materials(display)
        $('#studioModels').disabled = !style.components
        const filePalette = this.#filePalette()
        this.#pressed(
            '#studioPresetControls button',
            $(
                `#studioPresetControls [data-render-preset="${style.renderPreset}"]`
            )
        )
        $('.studio-presets .scheme-options').hidden =
            style.renderPreset !== 'manual'
        $('[data-studio-action="file"]').hidden = !filePalette
        $('[data-studio-action="forge"]').hidden = !!filePalette
        this.#backdrop =
            style.background ||
            getComputedStyle($('.viewer-shell'))
                .getPropertyValue('--canvas')
                .trim()
        $('#panel3d').style.backgroundColor = this.#backdrop
        for (const input of all('[data-studio]')) {
            const key = input.dataset.studio
            const value = visible[key]
            if (input.type === 'checkbox') {
                input.checked = value
                if (key === 'solder') input.disabled = !style.components
            } else if (input.type === 'range') {
                const reading = $(`[data-reading="${key}"]`)
                input.value = value
                input.disabled =
                    !style.shadows && !!input.closest('.studio-shadow')
                reading.textContent = value + reading.dataset.unit
                input.style.setProperty(
                    '--level',
                    ((value - input.min) / (input.max - input.min)) * 100 + '%'
                )
            } else {
                const color = value || this.#backdrop
                if (input.value !== color) input.value = color
                const hex = $(`[data-hex="${key}"]`)
                // Covered copper takes its color from the mask.
                input.disabled = hex.disabled =
                    style.coveredTracks && ['tracks', 'fills'].includes(key)
                if (document.activeElement !== hex)
                    hex.value = color.toUpperCase()
            }
        }
        $('[data-studio-action="auto"]').disabled = !style.background
        let matched = false
        for (const tile of all('.studio-presets button')) {
            const colors =
                StudioControls.palettes[tile.dataset.scheme] ??
                (tile.dataset.studioAction === 'forge'
                    ? StudioControls.forge
                    : filePalette)
            const active =
                !tile.hidden &&
                !!colors &&
                Object.keys(colors).every((key) => colors[key] === display[key])
            tile.setAttribute('aria-pressed', String(active))
            if (active) matched = true
        }
        $('.studio-presets .scheme-status').hidden = matched
        this.#studio?.update(style)
    }

    /** Pin a full set of materials to the 3D view without changing the SVG layers. */
    #manual(colors) {
        this.#patch({ ...colors, renderPreset: 'manual', linked: false })
    }

    /** Select a material manually without affecting the flat drawing. */
    #changeColor(key, color) {
        if (key === 'background') return this.#patch({ background: color })
        const previous = this.#faceColors()
        const { surface, edge } = previous
        const colors = { ...previous, [key]: color }
        if (key === 'surface' && edge === StudioSettings.substrate(surface))
            colors.edge = StudioSettings.substrate(color)
        this.#manual(colors)
    }

    /** Native range and color events preview the setting continuously. */
    #edit(input) {
        const key = input.dataset.studio
        if (key === 'linked' && !input.checked) {
            // Keep the profile and both faces, even when unlinking from the underside.
            return this.#patch({
                renderPreset: this.#snapshot.renderPreset,
                linked: false
            })
        }
        if (key === 'linked')
            // The drawing shows its copper color, so the linked board starts with it.
            return this.#patch({ linked: true, coveredTracks: false })
        if (key === 'coveredTracks' && this.#style().back)
            // Fixed profiles have no covered copper. Continue with their materials.
            return this.#manual({
                ...this.#faceColors(),
                coveredTracks: input.checked
            })
        if (input.type === 'color') return this.#changeColor(key, input.value)
        this.#patch({
            [key]:
                input.type === 'checkbox' ? input.checked : input.valueAsNumber
        })
    }

    /** Publish one partial settings update, also used by the ZIP exporter. */
    #patch(patch) {
        this.#state.setValue('studio', patch)
    }

    /** Start a local scene only for the current document. Older preparations cannot mount. */
    async #load() {
        const snapshot = this.#snapshot
        if (!snapshot?.board) return
        const generation = ++this.#generation
        this.#ready = false
        this.#studio?.dispose()
        this.#studio = null
        this.#feedback('loading')
        this.#pressed('[data-camera]', $(`[data-camera="${this.#camera}"]`))
        this.#refresh()
        try {
            const { BoardStudio } = await import('../three/BoardStudio.mjs')
            if (generation !== this.#generation) return
            const studio = new BoardStudio()
            this.#studio = studio
            studio.update(this.#style())
            studio.preset(this.#camera)
            await studio.mount(
                $('.studio-mount'),
                this.#snapshot,
                (progress) => {
                    if (
                        generation === this.#generation &&
                        Number.isFinite(progress)
                    ) {
                        $('#studioPercent').textContent =
                            Math.round(progress * 100) + ' %'
                    }
                },
                {
                    toggle: (id) =>
                        this.#controller.toggleFootprintHighlight(id),
                    hover: (id) => {
                        if (
                            this.#active &&
                            this.#snapshot.hoveredFootprintId !== id
                        )
                            this.#state.setValue('hoveredFootprintId', id)
                    },
                    move: (id, point) => this.#controller.moveBadge(id, point)
                }
            )
            if (generation !== this.#generation) return
            this.#ready = true
            StudioModels.mount($('#studioModels'), studio)
            this.#feedback('ready')
        } catch (error) {
            if (generation !== this.#generation) return
            this.#studio?.dispose()
            this.#studio = null
            this.#feedback('failed')
            console.warn('PCB Styler 3D', error)
        }
    }

    /** Keep navigation and the original editor usable on devices without WebGL 2. */
    #feedback(status) {
        $('#panel3d').dataset.state = status
        $('#studioPercent').textContent = ''
        $('.studio-feedback').hidden = status === 'ready'
        $('[data-loading]').hidden = status !== 'loading'
        $('[data-failed]').hidden = status !== 'failed'
        $('[data-studio-action="retry"]').hidden = status !== 'failed'
        $('[data-studio-action="png"]').disabled = !this.#ready
        this.#exportStatus(false)
        for (const button of all('.studio-camera button'))
            button.disabled = !this.#ready
    }

    /** Handle controls that do not change the board palette. */
    #action(name) {
        switch (name) {
            case 'in':
                return this.#studio?.zoom(1.2)
            case 'out':
                return this.#studio?.zoom(1 / 1.2)
            case 'fit':
                return this.#studio?.preset()
            case 'forge':
                return this.#manual(StudioControls.forge)
            case 'file':
                return this.#manual(this.#filePalette())
            case 'auto':
                return this.#patch({ background: '' })
            case 'retry':
                return this.#load()
            case 'zip':
                return $('#exportProjectButton').click()
            case 'png':
            case 'glb':
            case 'step':
                return this.#download(name)
            case 'cancel':
                return this.#studio?.cancelExport()
            case 'reset': {
                const {
                    brightness,
                    angle,
                    elevation,
                    warmth,
                    shadows,
                    shadow,
                    softness
                } = StudioSettings.normalize()
                return this.#patch({
                    brightness,
                    angle,
                    elevation,
                    warmth,
                    shadows,
                    shadow,
                    softness
                })
            }
        }
    }

    /** Avoid overlapping assembly jobs. Lighting and the camera stay interactive. */
    #exportStatus(busy) {
        $('#assemblyProgress').hidden = !busy
        for (const button of all('.studio-export .button-grid button'))
            button.disabled = busy || !this.#ready
    }

    /** Download the exact camera image or a full, scale-correct assembly. */
    async #download(format) {
        const generation = this.#generation
        const base = this.#snapshot.sourceFileName
            .split(/[\\/]/)
            .pop()
            .replace(/\.[^.]*$/, '')
        const assembly = format !== 'png'
        const name = (base || 'PCB') + (assembly ? '-assembly' : '-3D')
        const notice = $('#assemblyNotice')
        const de = document.documentElement.lang === 'de'
        notice.hidden = true
        try {
            let blob
            if (assembly) {
                const progress = (value) => {
                    if (generation === this.#generation)
                        $('#assemblyProgress span').textContent =
                            format.toUpperCase() + ' · ' + value + ' %'
                }
                progress(0)
                this.#exportStatus(true)
                const { bytes, contentType, warnings } =
                    await this.#studio.assembly(format, name, progress)
                if (generation !== this.#generation) return
                blob = new Blob([bytes], { type: contentType })
                if (warnings.length) {
                    notice.textContent = de
                        ? 'Einige Bauteilmodelle fehlen oder wurden vereinfacht.'
                        : 'Some models are missing or simplified.'
                    notice.hidden = false
                    console.warn('PCB Styler assembly', warnings)
                }
            } else {
                blob = await this.#studio.png(this.#backdrop)
            }
            if (generation !== this.#generation) return
            const a = document.createElement('a')
            a.download = name + '.' + format
            a.href = URL.createObjectURL(blob)
            a.click()
            setTimeout(() => URL.revokeObjectURL(a.href), 30000)
        } catch (error) {
            if (generation !== this.#generation || error.name === 'AbortError')
                return
            notice.textContent =
                format.toUpperCase() +
                (de ? '-Export fehlgeschlagen.' : ' export failed.')
            notice.hidden = false
            console.warn('PCB Styler export', error)
        } finally {
            if (assembly && generation === this.#generation)
                this.#exportStatus(false)
        }
    }
}
