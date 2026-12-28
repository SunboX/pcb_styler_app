// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Apply the viewer's preferences without loading the editor or its analytics. */
class LegalPage {
    /** Read preferences in a standalone tab even when browser storage is disabled. */
    static #preference(key) {
        try {
            return localStorage.getItem(`pcb-styler.${key}`)
        } catch {
            return null
        }
    }

    /** Honour explicit language links and the theme of an embedding editor. */
    static initialize() {
        const frame = window.frameElement
        const theme = frame?.dataset.theme || this.#preference('theme')
        if (theme === 'dark' || theme === 'light')
            document.documentElement.dataset.theme = theme
        if (frame?.hasAttribute('data-legal-frame'))
            document.documentElement.dataset.embedded = 'true'
        const controls = document.querySelector(
            '[data-legal-language-controls]'
        )
        if (!controls) return
        const explicit = new URL(location.href).searchParams.get('lang')
        const preferred = [
            explicit,
            location.hash.slice(1),
            frame?.lang,
            this.#preference('locale')
        ].find((value) => value === 'de' || value === 'en')
        this.#select(
            preferred || (navigator.language.startsWith('de') ? 'de' : 'en')
        )
        for (const button of controls.querySelectorAll('button')) {
            button.addEventListener('click', () => {
                this.#select(button.lang)
                const url = new URL(location.href)
                url.searchParams.set('lang', button.lang)
                url.hash = ''
                history.replaceState(null, '', url.href)
            })
        }
        controls.hidden = false
    }

    /** Update all visible copy, navigation, document title and the accessible dialog label. */
    static #select(locale) {
        document.documentElement.lang = locale
        for (const copy of document.querySelectorAll('[data-legal-copy]'))
            copy.hidden = copy.lang !== locale
        for (const button of document.querySelectorAll(
            '[data-legal-language-controls] button'
        ))
            button.setAttribute('aria-pressed', String(button.lang === locale))
        const heading = document.querySelector('[data-legal-title]')
        heading.textContent = heading.dataset[locale]
        document.title = `${heading.textContent} | PCB Styler`
        for (const link of document.querySelectorAll('a[data-legal-link]')) {
            const url = new URL(link.href)
            url.searchParams.set('lang', locale)
            link.href = url.href
        }
        document.dispatchEvent(new Event('pcb-styler:legal-language'))
    }
}

LegalPage.initialize()
