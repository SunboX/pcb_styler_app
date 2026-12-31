// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { StudioSettings } from '../core/StudioSettings.mjs'
import { StylePresets } from './StylePresets.mjs'
import { AltiumTheme } from './AltiumTheme.mjs'
import { KicadTheme } from './KicadTheme.mjs'

const swatches = [
    ['surface', 'Solder mask', 'Lötstopplack'],
    ['tracks', 'Tracks', 'Leiterbahnen'],
    ['fills', 'Copper zones', 'Kupferflächen'],
    ['edge', 'Substrate', 'Substrat'],
    ['background', 'Background', 'Hintergrund']
]
const lights = [
    ['brightness', 'Brightness', 'Helligkeit', 20, 200, '%'],
    ['angle', 'Direction', 'Richtung', 0, 360, '°'],
    ['elevation', 'Elevation', 'Lichthöhe', 15, 90, '°'],
    ['warmth', 'Warmth', 'Lichtwärme', -100, 100, '%']
]
const shadow = [
    ['shadow', 'Strength', 'Stärke', 0, 100, '%'],
    ['softness', 'Softness', 'Weichheit', 0, 100, '%']
]
const schemes = [
    ['copper', 'Copper', 'Kupfer'],
    ['jade', 'Jade', 'Jade'],
    ['blue', 'Sapphire', 'Saphir'],
    ['graphite', 'Graphite', 'Graphit']
]

/** All markup is built from fixed labels and bundled palettes, never from project strings. */
export class StudioControls {
    static themes = { kicad: KicadTheme, altium: AltiumTheme }
    // Default KiCad substrate, covered copper and FR4 edge in pcb-scene3d-viewer.
    static forge = Object.freeze({
        surface: '#255422',
        tracks: '#26712f',
        fills: '#26712f',
        edge: '#c9ca78',
        coveredTracks: true
    })
    static palettes = Object.fromEntries(
        schemes.map(([id]) => [
            id,
            {
                ...StudioSettings.fromLayers(StylePresets.create(id)),
                coveredTracks: false
            }
        ])
    )

    /** Keep the existing translation pass and SVG sprite for the new controls. */
    static #text(en, de) {
        return `<span data-de="${de}">${en}</span>`
    }

    /** Local icons shared with ECAD Forge. */
    static #icon(name) {
        return `<svg class="icon" width="20" height="20" aria-hidden="true"><use href="#i-${name}"/></svg>`
    }

    /** Switch linked colors, covered tracks, component and solder visibility or shadow rendering. */
    static #toggle(key, en, de) {
        return `<label class="studio-switch">${this.#text(en, de)}<input type="checkbox" role="switch" data-studio="${key}"></label>`
    }

    /** Use the same named swatches in both views, with separate actions and selection state. */
    static schemes(view) {
        const attribute = view === '2d' ? 'data-layer-scheme' : 'data-scheme'
        const tiles = schemes
            .map(([name, en, de]) => {
                const { surface, tracks } = this.palettes[name]
                return `<button type="button" ${attribute}="${name}" aria-pressed="false"><i aria-hidden="true" style="--mask:${surface};--copper:${tracks}"></i>${this.#text(en, de)}</button>`
            })
            .join('')
        return `<div class="studio-row">
            <h2 class="panel-label">${this.#text('Color scheme', 'Farbschema')}</h2>
            <span class="scheme-status" role="status" hidden>${this.#text('Custom colors', 'Eigene Farben')}</span>
        </div><div class="scheme-grid">${tiles}</div>`
    }

    /** Build the two 3D color panels, independent of the SVG layer editor. */
    static colors() {
        const rows = swatches
            .map(
                ([key, en, de]) => `<div class="studio-color">
            <label for="paint-${key}">${this.#text(en, de)}</label>
            <div class="studio-chip">
                <input type="color" id="paint-${key}" data-studio="${key}">
                <input type="text" spellcheck="false" maxlength="7" aria-label="${en} HEX" data-label-de="${de} HEX" data-hex="${key}">
            </div>
        </div>`
            )
            .join('')
        return `<section class="control-group palette-choice studio-presets">
            <div class="scheme-options">${this.schemes('3d')}
            <button type="button" class="button button-secondary" data-studio-action="file" hidden>${this.#icon('color-swatch')}${this.#text('Use board colors', 'Platinenfarben laden')}</button>
            <button type="button" class="button button-secondary" data-studio-action="forge" hidden>${this.#icon('color-swatch')}${this.#text('ECAD Forge green', 'ECAD Forge Grün')}</button>
            </div>
            ${this.#toggle('linked', 'Link with 2D', 'Mit 2D koppeln')}</section>
            <section class="control-group studio-paint"><h2 class="panel-label">${this.#text('Materials', 'Materialien')}</h2>
            ${this.#toggle('coveredTracks', 'Tracks under solder mask', 'Leiterbahnen unter Lötstopplack')}
            ${rows}<button type="button" class="studio-link" data-studio-action="auto">${this.#text('Use theme background', 'Design-Hintergrund verwenden')}</button></section>
            <section class="control-group">
                ${this.#toggle('components', 'Show components', 'Bauteile anzeigen')}
                ${this.#toggle('solder', 'Show solder', 'Lötzinn anzeigen')}
                <fieldset id="studioModels" hidden>
                    <legend>${this.#text('Individual models', 'Einzelne Modelle')}</legend>
                    <div data-model-list></div>
                    <small>${this.#text('Applies to this view and PNG only.', 'Gilt nur für diese Ansicht und PNG.')}</small>
                </fieldset>
            </section>`
    }

    /** A numeric value stays visible while operating each slider. */
    static #ranges(entries) {
        return entries
            .map(
                ([key, en, de, min, max, unit]) => `<label class="studio-range">
            ${this.#text(en, de)}<span aria-hidden="true" data-reading="${key}" data-unit="${unit}"></span>
            <input type="range" min="${min}" max="${max}" data-studio="${key}"></label>`
            )
            .join('')
    }

    /** Reuse the original fields and their listeners, keeping text, focus order and IDs unique. */
    static moveAnnotations(active) {
        const destination = document
            .querySelector(active ? '.studio-export' : '#exportProjectButton')
            .closest('.control-group')
        const group = (id) =>
            document.getElementById(id).closest('.control-group')
        destination.before(
            group('highlightColorInput'),
            group('addBadgeButton')
        )
        destination.after(group('hoveredComponentInfo'))
    }

    /** Render local light controls and a separate PNG action for the 3D camera. */
    static lighting() {
        return `<section class="control-group">
                <div class="studio-row"><h2 class="panel-label">${this.#text('Lighting', 'Beleuchtung')}</h2>
                <button type="button" class="studio-link" data-studio-action="reset">${this.#text('Reset', 'Zurücksetzen')}</button></div>
                ${this.#ranges(lights)}
           </section>
           <section class="control-group studio-shadow">
                ${this.#toggle('shadows', 'Shadows', 'Schatten')}
                ${this.#ranges(shadow)}
           </section>
           <section class="control-group studio-export">
                <h2 class="panel-label">Export</h2>
                ${this.#toggle('exportAnnotations', 'Highlights and badges in STEP and GLB', 'Markierungen und Badges in STEP und GLB')}
                <div class="button-grid">
                <button type="button" class="button button-secondary" data-studio-action="step" aria-label="Export STEP assembly" data-label-de="Baugruppe als STEP exportieren" disabled>${this.#icon('download')}STEP</button>
                <button type="button" class="button button-secondary" data-studio-action="glb" aria-label="Export GLB assembly" data-label-de="Baugruppe als GLB exportieren" disabled>${this.#icon('download')}GLB</button>
                </div>
                <div class="studio-row" id="assemblyProgress" hidden>
                    <span role="status"></span>
                    <button class="studio-link" data-studio-action="cancel" type="button">${this.#text('Cancel', 'Abbrechen')}</button>
                </div>
                <p id="assemblyNotice" role="status" hidden></p>
                <button type="button" class="button button-primary" data-studio-action="png" disabled>${this.#icon('download')}${this.#text('Save PNG', 'PNG speichern')}</button>
                <button type="button" class="button button-secondary" data-studio-action="zip">${this.#icon('file-zip')}${this.#text('Project ZIP', 'Projekt (ZIP)')}</button>
           </section>`
    }

    /** Show the colors actually used by the fixed editor preset, in place of inactive manual inputs. */
    static legend(preset) {
        const k = this.themes[preset]
        const altium = preset === 'altium'
        const title = altium ? 'Altium' : 'KiCad'

        const rows = [
            [altium ? 'Top Layer' : 'F.Cu', k.frontCopper],
            [altium ? 'Bottom Layer' : 'B.Cu', k.backCopper],
            [altium ? 'Top Overlay' : 'F.Silkscreen', k.frontSilk],
            [altium ? 'Bottom Overlay' : 'B.Silkscreen', k.backSilk],
            [altium ? 'Board Outline' : 'Edge.Cuts', k.edge],
            ...(altium
                ? [
                      ['Multi-Layer', k.multiLayer],
                      ['Pad Holes', k.padHole],
                      ['Via Holes', k.via]
                  ]
                : [['Vias', k.via]])
        ]
        return `<section class="control-group preset-legend" id="${preset}Legend" hidden>
            <h2 class="panel-label">${this.#text(title + ' colors', title + '-Farben')}</h2>
            ${rows.map(([name, color]) => `<div class="studio-row"><i style="background:${color}"></i>${name}<code>${color}</code></div>`).join('')}
            <p>${this.#text('Switch to Manual to edit individual layers.', 'Unter „Manuell“ kannst du die Farben der einzelnen Ebenen ändern.')}</p>
            </section>`
    }

    /** Install once before initial translation. All controls survive tab and language changes. */
    static install() {
        const text = this.#text
        const icon = this.#icon
        document.querySelector('.sprite defs').insertAdjacentHTML(
            'beforeend',
            `
        <symbol id="i-pcb" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M8 3v5l3 3-3 3m8 7v-7l-2-2"/><circle cx="7" cy="15" r="1.5"/><circle cx="14" cy="10.5" r="1.5"/></symbol>
        <symbol id="i-cube" viewBox="0 0 24 24"><path d="M21 16.008v-8.018a1.98 1.98 0 0 0 -1 -1.717l-7 -4.008a2.016 2.016 0 0 0 -2 0l-7 4.008c-.619 .355 -1 1.01 -1 1.718v8.018c0 .709 .381 1.363 1 1.717l7 4.008a2.016 2.016 0 0 0 2 0l7 -4.008c.619 -.355 1 -1.01 1 -1.718"/><path d="M12 22v-10M12 12l8.73 -5.04M3.27 6.96l8.73 5.04"/></symbol>
        <symbol id="i-fit" viewBox="0 0 24 24"><path d="M4 8V5a1 1 0 0 1 1-1h3m8 0h3a1 1 0 0 1 1 1v3m0 8v3a1 1 0 0 1-1 1h-3m-8 0H5a1 1 0 0 1-1-1v-3"/><circle cx="12" cy="12" r="3"/></symbol>`
        )
        document.querySelector('.toolbar').insertAdjacentHTML(
            'beforebegin',
            `<div role="tablist" aria-label="View" data-label-de="Ansicht" class="editor-only studio-tabs">
            <button type="button" role="tab" id="tab2d" aria-controls="panel2d" aria-selected="true">${icon('pcb')}2D</button>
            <button type="button" role="tab" id="tab3d" aria-controls="panel3d" aria-selected="false" tabindex="-1">${icon('cube')}3D</button></div>`
        )
        const viewport = document.querySelector('.viewport')
        viewport.id = 'panel2d'
        viewport.setAttribute('role', 'tabpanel')
        viewport.setAttribute('aria-labelledby', 'tab2d')
        viewport.insertAdjacentHTML(
            'afterend',
            `<div id="panel3d" role="tabpanel" aria-labelledby="tab3d" hidden>
            <div class="studio-mount"></div>
            <div class="studio-feedback" role="status" hidden>
                <span data-loading>${text('Preparing board', 'Platine wird aufgebaut')} <span id="studioPercent"></span></span>
                <span data-failed hidden>${text('3D could not start. Check WebGL 2 or return to 2D.', '3D konnte nicht starten. Prüfe WebGL 2 oder wechsle zurück zu 2D.')}</span>
                <button class="studio-link" data-studio-action="retry" hidden>${text('Try again', 'Erneut versuchen')}</button>
            </div>
        </div>`
        )
        document.querySelector('#expand').insertAdjacentHTML(
            'beforebegin',
            `<div class="studio-camera segmented-control">
            <button type="button" data-camera="top">${text('Top', 'Oben')}</button>
            <button type="button" data-camera="bottom">${text('Bottom', 'Unten')}</button>
            <button type="button" data-camera="isometric" aria-pressed="true">${text('Isometric', 'Isometrisch')}</button></div>
            <div class="studio-camera zoom">
            ${[
                ['out', 'minus', 'Zoom out', 'Verkleinern'],
                ['fit', 'fit', 'Fit board', 'Platine einpassen'],
                ['in', 'plus', 'Zoom in', 'Vergrößern']
            ]
                .map(
                    ([id, symbol, en, de]) =>
                        `<button type="button" aria-label="${en}" data-label-de="${de}" data-studio-action="${id}">${icon(symbol)}</button>`
                )
                .join('')}
            </div>`
        )
        document
            .querySelector('.side-panel')
            .insertAdjacentHTML(
                'beforeend',
                this.legend('kicad') + this.legend('altium')
            )
        document
            .querySelector('#stylePalette')
            .insertAdjacentHTML(
                'beforeend',
                this.schemes('2d') +
                    `<button type="button" class="button button-secondary" data-layer-scheme="default" aria-pressed="false">${icon('color-swatch')}${text('Default', 'Standard')}</button>`
            )
        document.querySelector('.workspace').insertAdjacentHTML(
            'beforeend',
            `
            <div class="mobile-studio segmented-control">
                <button type="button" data-panel="colors" aria-pressed="true">${text('Colors', 'Farben')}</button>
                <button type="button" data-panel="lights" aria-pressed="false">${text('Lighting', 'Licht')}</button>
                <button type="button" data-panel="annotations" aria-pressed="false">${text('Annotate', 'Markieren')}</button>
            </div>
            <aside class="side-panel studio-panel" aria-label="3D colors" data-label-de="3D-Farben">${this.colors()}</aside>
            <aside class="action-panel studio-panel" aria-label="Lighting, annotations and export" data-label-de="Licht, Markierungen und Export">${this.lighting()}</aside>`
        )
        // Clone before translation so the two groups retain both languages and independent focus.
        const presetGroup = document
            .querySelector('.render-choice')
            .cloneNode(true)
        presetGroup.querySelector('.preset-controls').id =
            'studioPresetControls'
        document.querySelector('.studio-panel.side-panel').prepend(presetGroup)
        document
            .querySelector('#help')
            .insertAdjacentHTML(
                'beforeend',
                `<h3>3D</h3><p>${text('Drag to orbit in Isometric, scroll or pinch to zoom. Click parts to highlight them. Add badges to the visible side and drag them into place. Both views share your annotations. PNG saves the current view. STEP and GLB include raised badges on both sides. Turn off highlights and badges for clearance checks. The project ZIP stores your 3D settings and local models. Missing component models use simplified shapes.', 'Ziehe in der isometrischen Ansicht zum Drehen. Zoome mit Mausrad oder zwei Fingern. Klicke zum Markieren auf Bauteile. Füge Badges auf der sichtbaren Seite hinzu und ziehe sie an die gewünschte Stelle. Beide Ansichten teilen sich die Markierungen und Badges. PNG speichert die aktuelle Ansicht. STEP und GLB enthalten erhabene Badges auf beiden Seiten. Schalte Markierungen und Badges für eine Kollisionsprüfung aus. Das Projekt-ZIP enthält deine 3D-Einstellungen und lokale Modelle. Fehlende Bauteilmodelle werden vereinfacht dargestellt.')}</p>`
            )
    }
}
