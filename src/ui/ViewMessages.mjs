// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

const german = {
    'No board loaded': 'Keine Platine geladen',
    'Drop board file or ZIP file here.':
        'Platinen- oder ZIP-Datei hier ablegen.',
    'Ready.': 'Bereit.',
    'Loading PCB board...': 'Platine wird geladen …',
    'Could not load board.': 'Die Platine konnte nicht geladen werden.',
    'This link does not lead to a KiCad or Altium board on GitHub.':
        'Dieser Link führt nicht zu einer KiCad- oder Altium-Platine auf GitHub.',
    'PCB render failed.': 'Die Platine konnte nicht dargestellt werden.',
    'PCB render worker failed.': 'Die Platine konnte nicht dargestellt werden.',
    'PNG export failed.': 'Der PNG-Export ist fehlgeschlagen.',
    'Project export failed.': 'Der Projektexport ist fehlgeschlagen.',
    'Could not create PNG export.':
        'Die PNG-Datei konnte nicht erstellt werden.',
    'Could not render SVG for PNG export.':
        'Die SVG-Grafik konnte nicht in PNG umgewandelt werden.',
    'PNG export is not supported in this browser.':
        'Dieser Browser unterstützt den PNG-Export nicht.',
    'No PCB source is available for project export.':
        'Für den Projektexport fehlt die Platinendatei.',
    'No supported PCB file found. Open a KiCad .kicad_pcb file, an Altium .PcbDoc file, or a project ZIP.':
        'Keine passende Datei gefunden. Öffne eine KiCad-Datei (.kicad_pcb), eine Altium-Datei (.PcbDoc) oder ein Projektarchiv (.zip).',
    'Project ZIP settings.json does not match a PCB file.':
        'Zur settings.json im ZIP-Archiv fehlt die passende Platinendatei.',
    'KiCad loader result does not contain a PCB board.':
        'In den KiCad-Daten wurde keine Platine gefunden.',
    'KiCad loader does not support named entries.':
        'Die KiCad-Dateien konnten nicht gelesen werden.',
    'Project ZIP exceeds 256 MiB or 10,000 files.':
        'Das Projektarchiv überschreitet entpackt 256 MiB oder 10.000 Dateien.',
    'invalid zip data': 'Das ZIP-Archiv ist ungültig.',
    'No highlighted components': 'Keine Bauteile markiert',
    'Hover a component to inspect it.':
        'Fahre mit der Maus über ein Bauteil, um Details zu sehen.',
    'No badges': 'Keine Badges',
    'Open a board first': 'Öffne zuerst eine Platine',
    'Badge rotation': 'Drehung des Badges',
    'Badge text': 'Badge-Text',
    Rotation: 'Drehung',
    Remove: 'Entfernen',
    Reference: 'Referenz',
    'Footprint id': 'Footprint-ID',
    Side: 'Seite',
    front: 'Vorderseite',
    back: 'Rückseite',
    Value: 'Wert',
    Description: 'Beschreibung',
    Package: 'Gehäuse',
    'Source format': 'Dateiformat',
    Board: 'Platine',
    'Copper traces': 'Leiterbahnen',
    'Copper zones': 'Kupferflächen',
    'Pad drill holes': 'Pad-Bohrungen',
    'Via drill holes': 'Via-Bohrungen',
    Silkscreen: 'Bestückungsdruck',
    Fill: 'Füllung',
    Transparency: 'Transparenz',
    Border: 'Kontur',
    Width: 'Breite'
}

/**
 * Localizes display strings only. Source files, annotations and integration
 * state always retain their original values.
 */
export class ViewMessages {
    #document

    /** @param {Document} documentRef */
    constructor(documentRef) {
        this.#document = documentRef
    }

    /** Reads the current language, including after an in-place switch. */
    get #de() {
        return this.#document.documentElement?.lang === 'de'
    }

    /** Translates a fixed interface string, preserving unknown diagnostics. */
    text(english) {
        return this.#de && Object.hasOwn(german, english)
            ? german[english]
            : english
    }

    /** Keeps file names intact even when they contain translated terms. */
    status(value) {
        if (!this.#de) return value
        const loaded = /^Loaded (.+?)( with settings)?\.$/s.exec(value)
        if (loaded)
            return loaded[2]
                ? `${loaded[1]} mit Einstellungen geladen.`
                : `${loaded[1]} geladen.`
        const linked = /^Open (.+) to restore this view\.$/s.exec(value)
        if (linked)
            return `Öffne ${linked[1]}, um diese Ansicht wiederherzustellen.`
        const invalid = /^Altium file is not a PCB document: (.+)$/s.exec(value)
        if (invalid) return `${invalid[1]} ist keine Altium-Platinendatei.`
        return this.text(value)
    }

    /** Returns the localized selection count. */
    highlights(count) {
        if (!count) return this.text('No highlighted components')
        if (this.#de)
            return count === 1
                ? '1 Bauteil markiert'
                : `${count} Bauteile markiert`
        return `${count} highlighted component${count === 1 ? '' : 's'}`
    }

    /** Returns board metrics for both KiCad and Altium models. */
    summary(board) {
        const footprints = board?.footprints ?? board?.pcb?.components
        const pads = board?.pads ?? board?.pcb?.pads
        const outline = board?.outlines ?? board?.pcb?.boardOutline?.segments
        const hasOutline = Array.isArray(outline) && outline.length > 0
        const metrics = [
            `Footprints: ${Array.isArray(footprints) ? footprints.length : 0}`,
            `Pads: ${Array.isArray(pads) ? pads.length : 0}`,
            this.#de
                ? `Kontur: ${hasOutline ? 'ja' : 'keine'}`
                : `Outline: ${hasOutline ? 'yes' : 'none'}`
        ]
        return metrics.map((metric) => `<span>${metric}</span>`).join('')
    }

    /** Localizes field names and the canonical board side only. */
    componentRows(component) {
        if (!component) return []
        return [
            ['Reference', component.reference],
            ['Footprint id', component.id],
            ['Side', this.text(component.side)],
            ['Value', component.value],
            ['Description', component.description],
            ['Package', component.package],
            ['Source format', component.sourceFormat]
        ]
            .map(([label, value]) => ({
                label: this.text(label),
                value: String(value || '').trim()
            }))
            .filter((row) => row.value)
    }

    /** Updates layer labels without replacing sliders, color inputs or their values. */
    layer(row, layer) {
        const name = this.text(layer.label)
        row.querySelector('.layer-style-name').textContent = name
        const visibility = row.querySelector('.layer-style-visible')
        visibility.setAttribute(
            'aria-label',
            this.#de ? `${name} anzeigen` : `Show ${name}`
        )
        visibility.title = this.#de
            ? `${name} ein- oder ausblenden`
            : `Toggle ${name}`
        for (const label of row.querySelectorAll('.layer-style-field')) {
            const field = this.text(label.dataset.label)
            label.firstChild.textContent = field
            const input = label.querySelector('input')
            const title = `${name} · ${field}`
            input.setAttribute('aria-label', title)
            label.title = title
        }
    }

    /** Refreshes an empty SVG placeholder as a presentation-only change. */
    emptyCanvas(canvas) {
        const empty = canvas?.querySelector('.pcb-svg--empty')
        if (!empty) return
        const message = this.text('Drop board file or ZIP file here.')
        empty.setAttribute('aria-label', message)
        const text = empty.querySelector('text')
        if (text) text.textContent = message
    }

    /** Names a badge removal action without translating the badge identifier. */
    removeBadge(id) {
        return this.#de ? `Badge ${id} entfernen` : `Remove badge ${id}`
    }
}
