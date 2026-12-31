// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Show independent switches for each loaded model of a multi-model footprint. */
export class StudioModels {
    /** Replace the list only when a new scene arrives, keeping focus during edits. */
    static mount(panel, studio) {
        const { ownerDocument: document } = panel
        const list = panel.querySelector('[data-model-list]')
        list.replaceChildren()
        for (const { key, reference, models } of studio?.modelGroups() ?? []) {
            const group = document.createElement('fieldset')
            const title = document.createElement('legend')
            title.textContent = reference
            group.append(title)
            const names = new Map()
            for (const { name } of models)
                names.set(name, (names.get(name) || 0) + 1)
            for (const { name, index, hidden } of models) {
                const label = document.createElement('label')
                label.className = 'studio-switch'
                const caption = document.createElement('span')
                // Model filenames come from user files. Keep them plain text.
                caption.textContent =
                    name && names.get(name) === 1
                        ? name
                        : (name + ' #' + (index + 1)).trim()
                const input = document.createElement('input')
                input.type = 'checkbox'
                input.setAttribute('role', 'switch')
                input.checked = !hidden
                input.onchange = () =>
                    studio.setModelHidden(key, index, !input.checked)
                label.append(caption, input)
                group.append(label)
            }
            list.append(group)
        }
        panel.hidden = !list.childElementCount
    }
}
