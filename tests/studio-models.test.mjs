// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { BoardStudio } from '../src/three/BoardStudio.mjs'
import { StudioControls } from '../src/ui/StudioControls.mjs'
import { StudioModels } from '../src/ui/StudioModels.mjs'

/** Small control tree for checking placement names, actions and cleanup. */
function element() {
    return {
        children: [],
        get childElementCount() {
            return this.children.length
        },
        append(...nodes) {
            this.children.push(...nodes)
        },
        replaceChildren() {
            this.children.length = 0
        },
        setAttribute(name, value) {
            this[name] = value
        }
    }
}

test('Only multi-model components get switches and runtime keys take precedence over shared labels', () => {
    const models = [
        { index: 0, name: 'part.step', hidden: false },
        { index: 1, name: 'part.step', hidden: true }
    ]
    const groups = BoardStudio.modelGroups(
        {
            getComponentModels: (key) =>
                key === 'occurrence-2' ? models : models.slice(0, 1)
        },
        [
            { designator: 'X1' },
            { designator: 'X1', componentKey: 'occurrence-2' },
            { designator: 'X1', componentKey: 'occurrence-2' }
        ]
    )
    assert.deepEqual(groups, [{ key: 'occurrence-2', reference: 'X1', models }])
})

test('Model switches distinguish repeated filenames and disappear with the board', () => {
    assert.match(
        StudioControls.colors(),
        /data-de="Einzelne Modelle">Individual models</
    )
    const list = element()
    const panel = {
        ownerDocument: { createElement: element },
        querySelector: () => list
    }
    const calls = []
    const models = [
        { index: 0, name: 'contact.step', hidden: false },
        { index: 1, name: 'contact.step', hidden: true },
        { index: 2, name: '<shape>.step', hidden: false }
    ]
    StudioModels.mount(panel, {
        modelGroups: () => [{ key: 'id-2', reference: 'X1', models }],
        setModelHidden: (...args) => calls.push(args)
    })
    assert.equal(panel.hidden, false)
    const [title, first, second, third] = list.children[0].children
    assert.equal(title.textContent, 'X1')
    assert.equal(first.children[0].textContent, 'contact.step #1')
    assert.equal(second.children[0].textContent, 'contact.step #2')
    assert.equal(third.children[0].textContent, '<shape>.step')
    const toggle = second.children[1]
    assert.equal(toggle.checked, false)
    toggle.checked = true
    toggle.onchange()
    assert.deepEqual(calls, [['id-2', 1, false]])
    StudioModels.mount(panel, null)
    assert.equal(panel.hidden, true)
    assert.equal(list.childElementCount, 0)
})
