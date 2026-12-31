// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { ViewLink } from '../core/ViewLink.mjs'

/** Pause after the last change. Safari limits how often a page may set its address. */
const delay = 400
const transient = new Set(['hoveredFootprintId', 'status'])

/** Keeps the address in step with the open board and opens the board of a link. */
export class LinkState {
    #state
    #controller
    #shell
    #window
    #timer
    /** Where the open board came from. */
    #source = null
    /** Link that waits for its board. */
    #link = null
    /** View to show as soon as the board is in place. */
    #place = null

    /**
     * @param {import('../core/AppState.mjs').AppState} state
     * @param {import('../AppController.mjs').AppController} controller
     * @param {import('./StylerShell.mjs').StylerShell} shell
     * @param {Window} [windowObject]
     */
    constructor(state, controller, shell, windowObject = window) {
        this.#state = state
        this.#controller = controller
        this.#shell = shell
        this.#window = windowObject
    }

    /**
     * Connects after the editor, whose tabs must know a new board first.
     * @returns {Promise<void>}
     */
    async initialize() {
        this.#controller.bindOpened((board) => this.#opened(board))
        this.#shell.tabs.bindPlaceChange(() => this.#later())
        this.#state.subscribe((snapshot, keys) => this.#sync(snapshot, keys))
        // The address bar takes the focus of the page before anybody copies from it.
        for (const type of ['blur', 'pagehide'])
            this.#window.addEventListener(type, () => this.#flush())
        // Links that differ only in the fragment do not load the page again.
        this.#window.addEventListener('hashchange', () => this.#restore())
        await this.#restore()
    }

    /** Open the source of the address, or ask for the local file it names. */
    async #restore() {
        const link = ViewLink.read(this.#window.location.href)
        if (!link) return
        this.#cancel()
        this.#link = link
        const { source } = link
        if (!source.document) return this.#shell.open(source)
        if (this.#source && ViewLink.isSame(source, this.#source)) {
            const { footprints } = this.#controller.getPublicState()
            this.#link = null
            this.#place = link.place
            const { board } = this.#state.getSnapshot()
            this.#state.patch(
                ViewLink.settings(link, footprints, board?.solderMaskColor)
            )
            this.#show()
        } else {
            this.#state.setValue(
                'status',
                'Open ' + source.document + ' to restore this view.'
            )
        }
    }

    /**
     * Supplies the settings of the link together with its board. Any other
     * board ends the wait, so annotations never land on the wrong design.
     * @param {{ source?: object, sourceFileName: string, solderMaskColor?: string, footprints: object[] }} board
     * @returns {object | null}
     */
    #opened({ source, sourceFileName, footprints, solderMaskColor }) {
        this.#source = source ?? {
            document: sourceFileName.split(/[\\/]/).pop()
        }
        const link = this.#link
        this.#link = null
        if (!link || !ViewLink.isSame(link.source, this.#source)) return null
        this.#place = link.place
        return ViewLink.settings(link, footprints, solderMaskColor)
    }

    /** A failed link keeps its address for another try. A closed board clears it. */
    #sync(snapshot, keys) {
        if (snapshot.board) {
            if (keys.includes('board')) this.#show()
            if (keys.some((key) => !transient.has(key))) this.#later()
        } else if (this.#source) {
            this.#source = null
            this.#later()
        }
    }

    /** Select the tab, panel and camera of the link. */
    #show() {
        const place = this.#place
        this.#place = null
        if (place) this.#shell.tabs.restore(place)
    }

    /** Sliders and dragged badges change many times per second. */
    #later() {
        this.#cancel()
        this.#timer = this.#window.setTimeout(() => this.#flush(), delay)
    }

    /** Drop a planned update. */
    #cancel() {
        this.#window.clearTimeout(this.#timer)
        this.#timer = null
    }

    /** Replace the current history entry, as ECAD Forge does. */
    #flush() {
        if (!this.#timer) return
        this.#cancel()
        const { history, location } = this.#window
        const snapshot = this.#state.getSnapshot()
        const href = this.#source
            ? ViewLink.write(location.href, {
                  source: this.#source,
                  place: this.#shell.tabs.place,
                  snapshot,
                  footprints: this.#controller.getPublicState().footprints
              })
            : ViewLink.clear(location.href)
        if (href !== location.href)
            history.replaceState(history.state, '', href)
    }
}
