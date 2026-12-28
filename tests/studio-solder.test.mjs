// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { BoardStudio } from '../src/three/BoardStudio.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'

test('The localized solder switch leaves all body types and the current selection alone', () => {
    assert.match(
        StudioControls.colors(),
        /data-de="Lötzinn anzeigen">Show solder<\/span><input type="checkbox" role="switch" data-studio="solder"/
    )
    const style = StudioSettings.normalize()
    let state
    const runtime = { setToggles: (next) => (state = next) }
    for (const solder of [true, false, true]) {
        BoardStudio.applyVisibility(runtime, { ...style, solder })
        assert.deepEqual(state, {
            'external-models': true,
            'static-bodies': true,
            'fallback-bodies': true,
            solder
        })
    }
})

test('Restored settings govern incoming models and survive the bare-board view', () => {
    const runtime = {
        setToggles(next) {
            this.state = next
        },
        setSelectedDesignator(value) {
            this.selected = value
        }
    }
    for (const solder of [false, true]) {
        const style = StudioSettings.normalize({ solder })
        BoardStudio.applyVisibility(runtime, style, true)
        assert.equal(runtime.state.solder, solder)
        assert.equal(runtime.state['fallback-bodies'], false)
        runtime.selected = 'A1'
        BoardStudio.applyVisibility(runtime, { ...style, components: false })
        assert.equal(runtime.selected, '')
        assert.ok(Object.values(runtime.state).every((state) => !state))
        BoardStudio.applyVisibility(runtime, style)
        assert.equal(runtime.state.solder, solder)
        assert.equal(runtime.state['fallback-bodies'], true)
    }
})
