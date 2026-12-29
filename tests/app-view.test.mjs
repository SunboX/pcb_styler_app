// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { resolveObjectURL } from 'node:buffer'
import test from 'node:test'
import { AppView } from '../src/ui/AppView.mjs'
import { ViewMessages } from '../src/ui/ViewMessages.mjs'

test('AppView opens the file chooser when the empty canvas is clicked', () => {
    globalThis.HTMLElement = FakeElement
    globalThis.HTMLInputElement = FakeElement
    const fileInput = new FakeElement()
    const canvas = new FakeElement()
    canvas.emptySvg = new FakeElement()
    const documentRef = new FakeDocument({
        '#fileInput': fileInput,
        '#pcbCanvas': canvas
    })
    const view = new AppView(documentRef)

    view.bindOpenFiles(() => {})
    canvas.dispatch('click', { target: canvas })

    assert.equal(fileInput.clickCount, 1)
})

test('AppView keeps loaded-board canvas clicks away from the file chooser', () => {
    globalThis.HTMLElement = FakeElement
    globalThis.HTMLInputElement = FakeElement
    const fileInput = new FakeElement()
    const canvas = new FakeElement()
    const documentRef = new FakeDocument({
        '#fileInput': fileInput,
        '#pcbCanvas': canvas
    })
    const view = new AppView(documentRef)

    view.bindOpenFiles(() => {})
    canvas.dispatch('click', { target: canvas })

    assert.equal(fileInput.clickCount, 0)
})

test('language changes refresh board metrics and status without replacing the SVG', () => {
    const canvas = new FakeElement()
    const file = new FakeElement()
    const status = new FakeElement()
    const highlights = new FakeElement()
    const summary = new FakeElement()
    const doc = new FakeDocument({
        '#pcbCanvas': canvas,
        '#activeFileName': file,
        '#statusMessage': status,
        '#highlightSummary': highlights,
        '#boardSummary': summary
    })
    doc.documentElement = { lang: 'de', dataset: {} }
    doc.defaultView = new FakeElement()
    const view = new AppView(doc)

    view.render({ board: null }, '')
    view.setStatus('Ready.')
    assert.equal(doc.documentElement.dataset.board, 'empty')
    assert.equal(status.textContent, 'Bereit.')
    assert.equal(file.textContent, 'Keine Platine geladen')
    assert.equal(highlights.textContent, 'Keine Bauteile markiert')

    const sourceFileName = 'Copper traces.kicad_pcb'
    view.render(
        {
            board: { footprints: [{}, {}], pads: [{}], outlines: [{}] },
            highlightedFootprints: ['D1'],
            sourceFileName
        },
        '<svg/>'
    )
    view.setStatus('Loaded Copper traces.kicad_pcb with settings.')
    assert.equal(doc.documentElement.dataset.board, 'loaded')
    assert.equal(
        status.textContent,
        'Copper traces.kicad_pcb mit Einstellungen geladen.'
    )
    assert.equal(file.textContent, sourceFileName)
    assert.equal(highlights.textContent, '1 Bauteil markiert')
    assert.match(summary.innerHTML, /Footprints: 2.*Pads: 1.*Kontur: ja/)

    canvas.innerHTML = '<svg id="retained"/>'
    doc.documentElement.lang = 'en'
    doc.defaultView.dispatch('styler-language', { detail: 'en' })
    assert.equal(canvas.innerHTML, '<svg id="retained"/>')
    assert.equal(doc.documentElement.dataset.board, 'loaded')
    assert.equal(
        status.textContent,
        'Loaded Copper traces.kicad_pcb with settings.'
    )
    assert.equal(file.textContent, sourceFileName)
    assert.equal(highlights.textContent, '1 highlighted component')
    assert.match(summary.innerHTML, /Outline: yes/)
})

test('localized component details preserve identifiers, component values and diagnostics', () => {
    const messages = new ViewMessages({ documentElement: { lang: 'de' } })
    assert.deepEqual(
        messages.componentRows({
            reference: 'Board',
            side: 'back',
            value: 'Remove',
            description: 'Copper zones'
        }),
        [
            { label: 'Referenz', value: 'Board' },
            { label: 'Seite', value: 'Rückseite' },
            { label: 'Wert', value: 'Remove' },
            { label: 'Beschreibung', value: 'Copper zones' }
        ]
    )
    assert.equal(
        messages.status('Unexpected token "Board"'),
        'Unexpected token "Board"'
    )
    assert.match(
        messages.status('Altium file is not a PCB document: Test.PcbDoc'),
        /^Test\.PcbDoc ist keine/
    )
    assert.equal(messages.highlights(2), '2 Bauteile markiert')
    assert.match(
        messages.summary({
            pcb: {
                components: [{}],
                pads: [{}, {}],
                boardOutline: { segments: [] }
            }
        }),
        /Footprints: 1.*Pads: 2.*Kontur: keine/
    )
})

test('layer controls retain input values and expose translated accessible names', () => {
    const doc = { documentElement: { lang: 'de' } }
    const messages = new ViewMessages(doc)
    const name = {}
    const visibility = {}
    const input = { value: '42' }
    for (const control of [visibility, input]) {
        control.setAttribute = (key, value) => {
            control[key] = value
        }
    }
    const label = {
        dataset: { label: 'Transparency' },
        firstChild: {},
        querySelector: () => input
    }
    const row = {
        querySelector: (selector) =>
            selector === '.layer-style-name' ? name : visibility,
        querySelectorAll: () => [label]
    }
    messages.layer(row, { label: 'Copper zones' })
    assert.equal(name.textContent, 'Kupferflächen')
    assert.equal(visibility['aria-label'], 'Kupferflächen anzeigen')
    assert.equal(label.firstChild.textContent, 'Transparenz')
    assert.equal(input['aria-label'], 'Kupferflächen · Transparenz')
    assert.equal(label.title, input['aria-label'])
    doc.documentElement.lang = 'en'
    messages.layer(row, { label: 'Copper zones' })
    assert.equal(visibility['aria-label'], 'Show Copper zones')
    assert.equal(label.firstChild.textContent, 'Transparency')
    assert.equal(input.value, '42')
})

test('PNG decoding uses the board aspect ratio before drawing to the canvas', async (t) => {
    const original = globalThis.Image
    t.after(() => {
        if (original === undefined) delete globalThis.Image
        else globalThis.Image = original
    })
    let source
    globalThis.Image = class {
        /** Capture the SVG sent to the browser's image decoder. */
        set src(url) {
            source = resolveObjectURL(url).text()
            this.onload()
        }
    }
    const canvas = {
        getContext: () => ({ clearRect() {}, drawImage() {} }),
        toDataURL: () => 'data:image/png;base64,'
    }
    const doc = new FakeDocument({})
    doc.createElement = () => canvas
    const view = new AppView(doc)
    const shape = '<rect width="8" height="4"/>'
    for (const [viewBox, attributes, width, height] of [
        ['-7 2 12 30', '', 120, 300],
        ['0 0 42 21', ' width="100%" height="100%"', 420, 210]
    ]) {
        const svg = `<svg viewBox="${viewBox}"${attributes}>${shape}</svg>`
        await view.renderPngDataUrl(svg)
        const decoded = await source
        const root = decoded.slice(0, decoded.indexOf('>'))
        assert.deepEqual([canvas.width, canvas.height], [width, height])
        assert.deepEqual(root.match(/ width="[^"]*"/gu), [` width="${width}"`])
        assert.deepEqual(root.match(/ height="[^"]*"/gu), [
            ` height="${height}"`
        ])
        assert.ok(root.includes(`viewBox="${viewBox}"`))
        assert.ok(decoded.endsWith(shape + '</svg>'))
    }
})

class FakeDocument {
    /** @type {Map<string, FakeElement>} */
    #nodes

    /**
     * @param {Record<string, FakeElement>} nodes
     */
    constructor(nodes) {
        this.#nodes = new Map(Object.entries(nodes))
    }

    /**
     * Returns a fake node for the selector.
     * @param {string} selector
     * @returns {FakeElement | null}
     */
    querySelector(selector) {
        return this.#nodes.get(selector) || null
    }

    /**
     * Returns fake nodes for collection queries.
     * @returns {FakeElement[]}
     */
    querySelectorAll() {
        return []
    }

    /**
     * Stores document-level event listeners.
     * @returns {void}
     */
    addEventListener() {}
}

class FakeElement {
    /** @type {FakeElement | null} */
    emptySvg = null

    /** @type {number} */
    clickCount = 0

    /** @type {Record<string, Function[]>} */
    listeners = {}

    /**
     * Registers an event listener.
     * @param {string} type
     * @param {Function} callback
     * @returns {void}
     */
    addEventListener(type, callback) {
        this.listeners[type] ||= []
        this.listeners[type].push(callback)
    }

    /**
     * Dispatches a stored event listener.
     * @param {string} type
     * @param {object} event
     * @returns {void}
     */
    dispatch(type, event) {
        for (const callback of this.listeners[type] || []) {
            callback(event)
        }
    }

    /**
     * Tracks file chooser open requests.
     * @returns {void}
     */
    click() {
        this.clickCount += 1
    }

    /**
     * Returns the empty SVG node when present.
     * @param {string} selector
     * @returns {FakeElement | null}
     */
    querySelector(selector) {
        if (selector === '.pcb-svg--empty') return this.emptySvg

        return null
    }
}
