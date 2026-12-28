// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { initializeAnalyticsConsent } from '../src/AnalyticsConsent.mjs'

const key = 'pcb-styler.analytics-consent.v1'
const origin = 'https://pcb-styler.app'

/** Emulate the controls and a delayed production script without network access. */
function createPage({ saved, url = origin, blocked = false } = {}) {
    const scripts = []
    const calls = []
    const values = new Map([[key, saved]])
    const controls = new Map()
    const windowObject = new EventTarget()
    windowObject.location = new URL(url)
    windowObject.localStorage = {
        getItem: (name) => {
            if (blocked) throw new Error('Storage disabled')
            return values.get(name)
        },
        setItem: (name, value) => values.set(name, value),
        removeItem: (name) => values.delete(name)
    }
    const control = (name) => {
        if (!controls.has(name)) {
            const target = new EventTarget()
            target.dataset = {}
            target.setAttribute = (name, value) => (target[name] = value)
            target.focus = () => (windowObject.focused = name)
            target.querySelector = control
            controls.set(name, target)
        }
        return controls.get(name)
    }
    windowObject.document = {
        createElement: control,
        getElementById: control,
        body: { append: () => {} },
        head: { append: (script) => scripts.push(script) }
    }
    initializeAnalyticsConsent('en', windowObject)
    return {
        values,
        scripts,
        calls,
        control,
        panel: control('section'),
        accept: () =>
            control('[data-analytics-accept]').dispatchEvent(
                new Event('click')
            ),
        decline: () =>
            control('[data-analytics-decline]').dispatchEvent(
                new Event('click')
            ),
        reopen: () =>
            control('analyticsSettings').dispatchEvent(new Event('click')),
        dispatch: (type, options) =>
            windowObject.dispatchEvent(Object.assign(new Event(type), options)),
        storage: windowObject.localStorage,
        load: () => {
            windowObject.AnalyticsTracker = {
                stop: () => calls.push('stop'),
                start: () => calls.push('start'),
                trackPageview: () => calls.push('pageview')
            }
            scripts[0].dispatchEvent(new Event('load'))
        }
    }
}

test('first visit or unrecognized choice prompts without loading the tracker', () => {
    for (const saved of [undefined, 'yes', 'true']) {
        const page = createPage({ saved })
        assert.equal(page.panel.hidden, false)
        assert.match(
            page.panel.innerHTML,
            /data-legal-document href="\/privacy.html"/
        )
        assert.match(page.control('p').textContent, /fingerprint/)
        page.decline()
        assert.equal(page.values.get(key), 'denied')
        assert.equal(page.panel.hidden, true)
        assert.equal(page.scripts.length, 0)
    }
})

test('settings reopen from footer, privacy dialog or deep link in the active language', () => {
    const page = createPage({ saved: 'denied' })
    assert.equal(page.panel.hidden, true)
    page.dispatch('styler-language', { detail: 'de' })
    page.reopen()
    assert.equal(page.panel.hidden, false)
    assert.equal(page.control('h2').textContent, 'Optionale Nutzungsanalyse')
    assert.match(page.control('p').textContent, /Gerätefingerabdruck/)
    page.decline()
    page.dispatch('pcb-styler:analytics-settings')
    assert.equal(page.panel.hidden, false)
    const linked = createPage({
        saved: 'denied',
        url: origin + '/?privacy=analytics'
    })
    assert.equal(linked.panel.hidden, false)
    assert.equal(linked.scripts.length, 0)
})

test('one production script after opt-in, stop on withdrawal and resume on renewed consent', () => {
    const page = createPage()
    page.accept()
    assert.equal(page.values.get(key), 'granted')
    assert.equal(
        page.scripts[0].src,
        'https://analytics.andrefiedler.de/tracker.js'
    )
    assert.equal(page.scripts[0].dataset.site, 'pcb_styler_app')
    assert.equal(page.scripts[0].dataset.auto, 'false')
    page.load()
    page.reopen()
    assert.equal(
        page.control('[data-analytics-decline]').textContent,
        'Withdraw consent'
    )
    page.decline()
    page.reopen()
    page.accept()
    assert.equal(page.scripts.length, 1)
    assert.deepEqual(page.calls, ['pageview', 'stop', 'start'])
})

test('consent withdrawn before the download completes prevents even the initial pageview', () => {
    const page = createPage({ saved: 'granted' })
    assert.equal(page.panel.hidden, true)
    page.reopen()
    page.decline()
    page.load()
    assert.deepEqual(page.calls, ['stop'])
})

test('storage changes, resets and back-forward cache restore synchronize permission', () => {
    const page = createPage({ saved: 'granted' })
    page.load()
    page.values.set(key, 'denied')
    page.dispatch('storage', { storageArea: page.storage, key })
    assert.deepEqual(page.calls, ['pageview', 'stop'])
    page.values.set(key, 'granted')
    page.dispatch('pageshow', { persisted: true })
    page.values.clear()
    page.dispatch('storage', { storageArea: page.storage, key: null })
    assert.equal(page.panel.hidden, false)
    assert.deepEqual(page.calls, ['pageview', 'stop', 'start', 'stop'])
})

test('storage denial allows a session choice and failed writes drop a stale grant', () => {
    const page = createPage({ blocked: true })
    assert.equal(page.scripts.length, 0)
    page.accept()
    page.load()
    page.reopen()
    page.decline()
    assert.deepEqual(page.calls, ['pageview', 'stop'])
    assert.equal(page.values.get(key), undefined)

    const full = createPage({ saved: 'granted' })
    full.storage.setItem = () => {
        throw new Error('Quota exceeded')
    }
    full.reopen()
    full.decline()
    assert.equal(full.values.has(key), false)
})

test('no tracker loads even with consent on development or unrelated hosts', () => {
    for (const url of [
        'http://localhost:3001',
        'https://staging.pcb-styler.app',
        'http://pcb-styler.app',
        'https://pcb-styler.app.example'
    ]) {
        const page = createPage({ saved: 'granted', url })
        page.reopen()
        page.accept()
        assert.equal(page.scripts.length, 0)
    }
})
