// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'
import { BoardSvgRenderer } from '../src/ui/BoardSvgRenderer.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { StylePresets } from '../src/ui/StylePresets.mjs'

const examples = [
    { name: 'RP2040_minimal.kicad_pcb', format: 'kicad' },
    { name: 'NODEMCU_ESP12.PcbDoc', format: 'altium' }
]

for (const { name, format } of examples) {
    test(
        name + ' survives the rendering worker and project ZIP round trip',
        async () => {
            const bytes = await readFile(
                new URL('../src/demo/' + name, import.meta.url)
            )
            const loader = new BoardFileLoader()
            const renderer = new BoardSvgRenderer()
            const original = await loader.loadEntries([{ name, bytes }])
            assert.equal(original.sourceFormat, format)
            const options = {
                side: 'back',
                layerStyles: StylePresets.create('copper'),
                renderPreset: 'manual'
            }
            // Match postMessage's structured clone boundary between the app and
            // render worker, including Altium models with named array properties.
            const drawing = renderer.render(
                structuredClone(original.board),
                options
            )
            const svg = BoardSvgRenderer.standaloneSvg(drawing)
            assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'))
            assert.ok(svg.endsWith('</svg>'))
            assert.ok(svg.includes('class="pcb-component-hit-area"'))
            assert.ok(svg.includes(options.layerStyles.board.fillColor))
            assert.ok(
                !/data-pad-number="[^"]*"[^<>]+data-pad-number=/u.test(svg)
            )

            const archive = ProjectArchive.create({
                ...options,
                sourceFileName: name,
                sourceFormat: format,
                boardSource: original.sourceText,
                sourceBytes: original.sourceBytes
            })
            const restored = await loader.loadEntries([
                { name: 'saved.zip', bytes: archive }
            ])
            assert.equal(restored.sourceFileName, name)
            assert.equal(restored.sourceFormat, format)
            assert.equal(restored.projectSettings.side, 'back')
            assert.equal(
                StylePresets.identify(restored.projectSettings.layerStyles),
                'copper'
            )
            assert.ok(
                renderer.render(restored.board, restored.projectSettings) ===
                    drawing
            )
        }
    )
}

test('initial, changed and restored palettes reflect layer values regardless of key order', () => {
    const state = new AppState()
    assert.equal(
        StylePresets.identify(state.getSnapshot().layerStyles),
        'default'
    )
    for (const name of ['copper', 'jade', 'blue', 'graphite', 'default']) {
        const styles = StylePresets.create(name)
        const restored = Object.fromEntries(
            Object.entries(styles)
                .reverse()
                .map(([key, fields]) => [
                    key,
                    Object.fromEntries(Object.entries(fields).reverse())
                ])
        )
        state.patch({ layerStyles: restored })
        assert.equal(
            StylePresets.identify(state.getSnapshot().layerStyles),
            name
        )
        state.patch({ layerStyles: { pads: { visible: false } } })
        assert.equal(
            StylePresets.identify(state.getSnapshot().layerStyles),
            'custom'
        )
    }
})
