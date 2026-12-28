// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { AppController } from '../src/AppController.mjs'
import { AppState } from '../src/core/AppState.mjs'
import { ViewMessages } from '../src/ui/ViewMessages.mjs'
import { LinkState } from '../src/ui/LinkState.mjs'

const origin = 'https://pcb-styler.app/'

/** Emulate the page, its address and its tabs with the real state and controller. */
async function createPage(href = origin) {
    const windowObject = new EventTarget()
    const timers = new Map()
    windowObject.location = new URL(href)
    windowObject.setTimeout = (callback) => {
        timers.set(timers.size + 1, callback)
        return timers.size
    }
    windowObject.clearTimeout = (id) => timers.set(id, null)
    let writes = 0
    windowObject.history = {
        state: null,
        replaceState: (_state, _title, next) => {
            writes++
            windowObject.location = new URL(next)
        }
    }
    const state = new AppState()
    const view = new Proxy(
        {},
        { get: () => () => {} } // No DOM is needed here.
    )
    const controller = new AppController({
        state,
        view,
        renderer: { render: () => '' },
        loader: {
            loadFiles: async ([name]) => {
                if (name === 'broken') throw new Error('Bad board')
                return {
                    board: {
                        footprints: [
                            { id: 'footprint:U1:0', reference: 'U1' },
                            { id: 'footprint:R1:1', reference: 'R1' }
                        ]
                    },
                    sourceFileName: name,
                    ...(name.startsWith('project/') && {
                        projectSettings: {
                            side: 'front',
                            highlightColor: '#111111'
                        }
                    })
                }
            }
        }
    })
    await controller.init()
    const opened = []
    const restored = []
    const tabs = {
        place: { view: '2d', panel: 'colors', camera: 'isometric' },
        bindPlaceChange: (callback) => (tabs.moved = callback),
        restore: (place) => {
            assert.ok(state.getSnapshot().board, 'tabs need a board')
            restored.push(place)
            tabs.place = place
        }
    }
    const shell = {
        tabs,
        open: async (source) => {
            opened.push(source)
            if (source.url?.includes('offline'))
                state.setValue('status', 'Could not load board.')
            else await controller.openFiles(['demo.kicad_pcb'], { source })
        }
    }
    await new LinkState(state, controller, shell, windowObject).initialize()
    return {
        state,
        controller,
        tabs,
        opened,
        restored,
        window: windowObject,
        /** Let the pause after the last change pass. */
        settle: () => {
            for (const [id, callback] of timers) {
                timers.set(id, null)
                callback?.()
            }
        },
        get href() {
            return windowObject.location.href
        },
        get writes() {
            return writes
        }
    }
}

test('a link opens its example with the tab, side and selection', async () => {
    const page = await createPage(
        origin +
            '?demo=kicad&view=3d&panel=lights&camera=bottom&side=back&component=U1'
    )
    assert.deepEqual(page.opened, [{ demo: 'kicad' }])
    const snapshot = page.state.getSnapshot()
    assert.equal(snapshot.side, 'back')
    assert.deepEqual(snapshot.highlightedFootprints, ['footprint:U1:0'])
    assert.deepEqual(page.restored, [
        { view: '3d', panel: 'lights', camera: 'bottom' }
    ])
    page.settle()
    const query = new URL(page.href).searchParams
    assert.equal(query.get('view'), '3d')
    assert.equal(query.get('component'), 'U1')
})

test('the address follows changes after a pause or when the page loses focus', async () => {
    const page = await createPage()
    assert.equal(page.href, origin)
    await page.controller.openFiles(['demo.kicad_pcb'], {
        source: { demo: 'kicad' }
    })
    for (let angle = 0; angle < 50; angle++)
        page.state.setValue('studio', { angle })
    assert.equal(page.writes, 0)
    page.settle()
    assert.equal(page.writes, 1)

    page.tabs.place = { ...page.tabs.place, view: '3d' }
    page.tabs.moved()
    page.window.dispatchEvent(new Event('blur'))
    assert.match(page.href, /demo=kicad&view=3d/)
    page.settle()
    assert.equal(page.writes, 2)

    page.state.setValue('hoveredFootprintId', 'footprint:U1:0')
    page.state.setValue('status', 'PNG export failed.')
    page.settle()
    assert.equal(page.writes, 2)
})

test('a link to a local board waits for the file with that name', async () => {
    const sender = await createPage()
    await sender.controller.openFiles(['project/Amp.kicad_pcb'])
    sender.controller.setSide('back')
    sender.controller.addBadge({ text: 'Fuse', x: 3, y: 4 })
    sender.settle()
    assert.doesNotMatch(new URL(sender.href).search, /amp/i)

    const page = await createPage(sender.href)
    assert.deepEqual(page.opened, [])
    const { status } = page.state.getSnapshot()
    assert.equal(status, 'Open Amp.kicad_pcb to restore this view.')
    assert.equal(
        new ViewMessages({ documentElement: { lang: 'de' } }).status(status),
        'Öffne Amp.kicad_pcb, um diese Ansicht wiederherzustellen.'
    )
    page.settle()
    assert.equal(page.href, sender.href)
    // The link is newer than the settings stored in the project.
    await page.controller.openFiles(['project/amp.kicad_pcb'])
    const snapshot = page.state.getSnapshot()
    assert.equal(snapshot.side, 'back')
    assert.equal(snapshot.badges[0].text, 'Fuse')
})

test('another board neither receives the linked view nor keeps the address', async () => {
    const link =
        origin + '?view=3d&side=back&component=U1#document=Amp.kicad_pcb'
    const page = await createPage(link)
    await page.controller.openFiles(['other.kicad_pcb'])
    assert.equal(page.state.getSnapshot().side, 'front')
    assert.deepEqual(page.state.getSnapshot().highlightedFootprints, [])
    assert.deepEqual(page.restored, [])
    page.settle()
    assert.match(page.href, /#document=other\.kicad_pcb$/)
    // A later file with the linked name starts from its own view as well.
    await page.controller.openFiles(['Amp.kicad_pcb'])
    assert.equal(page.state.getSnapshot().side, 'front')
})

test('a failed link can be reloaded and a closed board clears the address', async () => {
    const link = origin + '?url=https%3A%2F%2Foffline.example%2F&view=3d'
    const offline = await createPage(link)
    offline.settle()
    assert.equal(offline.href, link)

    const page = await createPage(origin + '?demo=kicad&view=2d')
    await page.controller.openFiles(['broken'])
    page.settle()
    assert.equal(page.href, origin)
})

test('a changed fragment applies to the open local board without a reload', async () => {
    const page = await createPage()
    await page.controller.openFiles(['Amp.kicad_pcb'])
    page.controller.toggleFootprintHighlight('footprint:U1:0')
    page.settle()
    page.window.location = new URL(
        origin + '?view=3d&component=R1#document=amp.kicad_pcb'
    )
    page.window.dispatchEvent(new Event('hashchange'))
    assert.deepEqual(page.state.getSnapshot().highlightedFootprints, [
        'footprint:R1:1'
    ])
    assert.equal(page.restored.at(-1).view, '3d')
})
