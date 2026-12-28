// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { BoardFileLoader } from '../core/BoardFileLoader.mjs'
import { BoardSources } from '../core/BoardSources.mjs'
import { StudioTabs } from './StudioTabs.mjs'
import { StylePresets } from './StylePresets.mjs'
import { ViewportZoom } from './ViewportZoom.mjs'

/** Screen controls shared by the start page and editor. */
export class StylerShell {
    #state
    #controller
    #palette = 'copper'
    #zoom
    #fetching
    #styles
    #board
    #tabs

    /** Connects to the existing state and file loader, including project ZIPs. */
    constructor(state, controller) {
        this.#state = state
        this.#controller = controller
    }

    /** The 2D and 3D views of the open board. */
    get tabs() {
        return this.#tabs
    }

    /** Install once before rendering the first document. */
    initialize() {
        const root = document.documentElement
        const locale = document.querySelector('#locale')
        const theme = document.querySelector('#themeSwitch')
        theme.setAttribute(
            'aria-pressed',
            String(root.dataset.theme === 'dark')
        )
        theme.onclick = () => {
            root.dataset.theme =
                root.dataset.theme === 'dark' ? 'light' : 'dark'
            theme.setAttribute(
                'aria-pressed',
                String(root.dataset.theme === 'dark')
            )
            this.#remember('theme', root.dataset.theme)
        }
        this.#tabs = new StudioTabs(this.#state, this.#controller)
        this.#language(root.lang)
        locale.onchange = () => {
            this.#language(locale.value)
            this.#remember('locale', locale.value)
            window.dispatchEvent(
                new CustomEvent('styler-language', { detail: locale.value })
            )
        }
        const help = document.querySelector('#help')
        document.querySelector('#showHelp').onclick = () => help.showModal()
        this.#openControls()
        this.#editor()
        this.#state.subscribe((snapshot) => this.#sync(snapshot))
    }

    /** Storage is optional in private windows and restricted frames. */
    #remember(key, value) {
        try {
            localStorage.setItem('pcb-styler.' + key, value)
        } catch {
            // The chosen setting remains active for this page.
        }
    }

    /** Change labels without reloading the project or recreating form inputs. */
    #language(locale) {
        const de = locale === 'de'
        document.documentElement.lang = de ? 'de' : 'en'
        const select = document.querySelector('#locale')
        select.value = document.documentElement.lang
        document.querySelector('#languageName').textContent =
            select.selectedOptions[0].text
        for (const el of document.querySelectorAll('[data-de]')) {
            el.dataset.en ??= el.textContent.trim()
            el.textContent = de ? el.dataset.de : el.dataset.en
        }
        for (const el of document.querySelectorAll('[data-label-de]')) {
            el.dataset.labelEn ??= el.getAttribute('aria-label')
            const label = de ? el.dataset.labelDe : el.dataset.labelEn
            el.setAttribute('aria-label', label)
            if (el.matches('button, a')) el.title = label
        }
    }

    /** Route files, folders and the landing page drop target through the same parser. */
    #openControls() {
        const area = document.querySelector('#welcome')
        for (const button of document.querySelectorAll('[data-pick]')) {
            button.onclick = () => {
                const input = document.getElementById(button.dataset.pick)
                input.value = ''
                input.click()
            }
        }
        const folder = document.querySelector('#folderInput')
        folder.onchange = () => this.#openFolder(folder.files)
        if (!('webkitdirectory' in folder))
            document.querySelector('[data-pick="folderInput"]').hidden = true
        for (const target of [folder, document.querySelector('#fileInput')]) {
            target.addEventListener('change', () => this.#fetching?.abort())
        }
        area.ondragover = (event) => {
            event.preventDefault()
            area.classList.add('dragging')
        }
        area.ondragleave = (event) => {
            if (!area.contains(event.relatedTarget))
                area.classList.remove('dragging')
        }
        area.ondrop = (event) => {
            event.preventDefault()
            area.classList.remove('dragging')
            this.#fetching?.abort()
            this.#controller.openFiles(event.dataTransfer.files)
        }
        for (const button of area.querySelectorAll('[data-palette]')) {
            button.onclick = () => {
                this.#palette = button.dataset.palette
                area.dataset.preview = this.#palette
                for (const option of area.querySelectorAll('[data-palette]')) {
                    option.setAttribute(
                        'aria-pressed',
                        String(option === button)
                    )
                }
            }
        }
        for (const button of area.querySelectorAll('[data-example]')) {
            button.onclick = () =>
                this.open(
                    { demo: BoardSources.demo(button.dataset.example) },
                    StylePresets.create(this.#palette)
                )
        }
    }

    /** Ignore unrelated folder files, prioritizing direct boards over archives. */
    #openFolder(files) {
        const list = Array.from(files)
        const boards = list.filter((file) =>
            /\.(kicad_pcb|pcbdoc)$/i.test(file.name)
        )
        const board =
            boards[0] ||
            list.find(
                (file) =>
                    /\.zip$/i.test(file.name) &&
                    !/^models\.zip$/i.test(file.name)
            )
        if (board) {
            const companions = list.filter(
                (file) =>
                    BoardFileLoader.isModelFile(file.name) ||
                    /^models\.zip$/i.test(file.name)
            )
            return this.#controller.openFiles([board, ...companions])
        }
        this.#state.setValue(
            'status',
            'No supported PCB file found. Open a KiCad .kicad_pcb file, an Altium .PcbDoc file, or a project ZIP.'
        )
    }

    /**
     * Download an example with its models, or a public board from GitHub.
     * @param {{ demo?: string, url?: string }} source
     * @param {object} [styles] Initial layer styles.
     * @returns {Promise<void>}
     */
    async open(source, styles) {
        this.#fetching?.abort()
        const request = new AbortController()
        this.#fetching = request
        const downloads = BoardSources.files(source)
        if (!downloads.length) {
            this.#state.setValue(
                'status',
                'This link does not lead to a KiCad or Altium board on GitHub.'
            )
            return
        }
        this.#state.setValue('status', 'Loading PCB board...')
        try {
            const files = await Promise.all(
                downloads.map(async ({ name, url }) => {
                    const response = await fetch(url, {
                        signal: request.signal,
                        referrerPolicy: 'no-referrer'
                    })
                    if (!response.ok) throw new Error('Board unavailable')
                    return new File([await response.blob()], name)
                })
            )
            if (!request.signal.aborted)
                await this.#controller.openFiles(files, { styles, source })
        } catch {
            if (!request.signal.aborted)
                this.#state.setValue('status', 'Could not load board.')
        }
    }

    /** Connect color presets, zoom and distraction-free canvas mode. */
    #editor() {
        for (const tile of document.querySelectorAll('[data-layer-scheme]')) {
            tile.onclick = () => {
                this.#state.patch({
                    renderPreset: 'manual',
                    layerStyles: StylePresets.create(tile.dataset.layerScheme)
                })
            }
        }
        const zoomIn = document.querySelector('#zoomIn')
        const zoomOut = document.querySelector('#zoomOut')
        const zoomValue = document.querySelector('#zoomValue')
        this.#zoom = new ViewportZoom({
            frame: document.querySelector('.viewport'),
            canvas: document.querySelector('#pcbCanvas'),
            onChange: ({ percent, canZoomIn, canZoomOut }) => {
                zoomValue.textContent = percent + ' %'
                zoomIn.disabled = !canZoomIn
                zoomOut.disabled = !canZoomOut
            }
        })
        this.#zoom.bindGestures()
        zoomIn.onclick = () => this.#zoom.zoomIn()
        zoomOut.onclick = () => this.#zoom.zoomOut()
        zoomValue.onclick = () => this.#zoom.fit()
        const expand = document.querySelector('#expand')
        expand.onclick = () => {
            const active = document.body.classList.toggle('expanded')
            expand.setAttribute('aria-pressed', String(active))
        }
        document.addEventListener('keydown', (event) => {
            if (
                event.key === 'Escape' &&
                !document.querySelector('dialog[open]') &&
                document.body.classList.contains('expanded')
            )
                expand.click()
        })
    }

    /** Keep the controls in sync with ZIP restore, WebMCP and manual edits. */
    #sync(snapshot) {
        if (this.#board !== snapshot.board) {
            this.#board = snapshot.board
            this.#zoom.fit()
            if (!snapshot.board && document.body.classList.contains('expanded'))
                document.querySelector('#expand').click()
        }
        const serialized = JSON.stringify(snapshot.layerStyles)
        if (serialized !== this.#styles) {
            this.#styles = serialized
            const current = StylePresets.identify(snapshot.layerStyles)
            const palette = document.querySelector('#stylePalette')
            for (const tile of palette.querySelectorAll(
                '[data-layer-scheme]'
            )) {
                tile.setAttribute(
                    'aria-pressed',
                    String(tile.dataset.layerScheme === current)
                )
            }
            palette.querySelector('.scheme-status').hidden =
                current !== 'custom'
        }
        document.querySelector('#layerColorControls').inert =
            snapshot.renderPreset !== 'manual'
    }
}
