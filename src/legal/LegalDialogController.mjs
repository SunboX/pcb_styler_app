// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Open public, same-origin disclosures while preserving the unsaved board. */
export class LegalDialogController {
    #document
    #window
    #opener
    #dialog
    #frame
    #title
    #closeButton

    /** Connect the controller to the host page. */
    constructor(documentObject = document, windowObject = window) {
        this.#document = documentObject
        this.#window = windowObject
    }

    /** Prefer native navigation if this browser cannot manage focus in a modal. */
    initialize() {
        if (!this.#window.HTMLDialogElement?.prototype.showModal) return
        this.#document.addEventListener('click', (event) =>
            this.#handleLink(event)
        )
    }

    /** Preserve browser shortcuts, downloads, external links and ordinary navigation. */
    #handleLink(event, embedded = false) {
        if (
            event.defaultPrevented ||
            event.button > 0 ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
        )
            return
        const link = event.target?.closest?.('a[href]')
        if (!link || link.target || link.hasAttribute('download')) return
        const url = new URL(link.href, this.#window.location.href)
        if (url.origin !== this.#window.location.origin) return
        if (embedded && url.pathname === '/') {
            event.preventDefault()
            this.close()
            if (url.searchParams.get('privacy') === 'analytics')
                this.#window.dispatchEvent(
                    new this.#window.Event('pcb-styler:analytics-settings')
                )
            return
        }
        if (!embedded && !link.matches('.page-footer a, [data-legal-document]'))
            return
        if (!/^\/(impressum|terms|refunds|privacy)\.html$/.test(url.pathname))
            return
        event.preventDefault()
        if (!embedded) this.#opener = link
        this.#show(url.href, (link.innerText || link.textContent).trim())
    }

    /** Keep one iframe and replace its history entry on each internal switch. */
    #show(href, label) {
        if (!this.#dialog) this.#create()
        const root = this.#document.documentElement
        if (!this.#dialog.open) {
            this.#frame.lang = root.lang
            this.#frame.dataset.theme = root.dataset.theme || ''
            this.#dialog.showModal()
        }
        this.#setTitle(label, this.#frame.lang)
        this.#frame.contentWindow.location.replace(href)
    }

    /** Return the user to the opening control, including when a board is loaded. */
    close() {
        if (!this.#dialog?.open) return
        this.#dialog.close()
        this.#frame.contentWindow.location.replace('about:blank')
        this.#opener?.focus?.({ preventScroll: true })
    }

    /** Build fixed markup once. The label always comes from a text node. */
    #create() {
        const dialog = this.#document.createElement('dialog')
        dialog.className = 'legal-dialog'
        dialog.setAttribute('data-legal-dialog', '')
        dialog.setAttribute('aria-labelledby', 'legal-dialog-title')
        dialog.innerHTML = `<header class="legal-dialog__header">
            <h2 id="legal-dialog-title"></h2>
            <button type="button" class="legal-dialog__close" autofocus>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" aria-hidden="true"><path d="M6 6 18 18M6 18 18 6"/></svg>
            </button></header>
            <iframe class="legal-dialog__frame" data-legal-frame referrerpolicy="no-referrer"></iframe>`
        this.#dialog = dialog
        this.#title = dialog.querySelector('h2')
        this.#closeButton = dialog.querySelector('button')
        this.#closeButton.addEventListener('click', () => this.close())
        this.#frame = dialog.querySelector('iframe')
        this.#frame.addEventListener('load', () => this.#bindFrame())
        dialog.addEventListener('cancel', (event) => {
            event.preventDefault()
            this.close()
        })
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) this.close()
        })
        this.#document.body.append(dialog)
    }

    /** Keep accessible names and the close action in the current text's language. */
    #setTitle(text, locale) {
        this.#dialog.lang = locale
        this.#frame.lang = locale
        this.#title.textContent = text
        this.#frame.title = text
        this.#closeButton.setAttribute(
            'aria-label',
            locale === 'de' ? 'Schließen' : 'Close'
        )
    }

    /** Rebind Escape, document links and analytics settings after internal navigation. */
    #bindFrame() {
        const content = this.#frame.contentDocument
        if (!content || content.URL === 'about:blank') return
        const heading = content.querySelector('[data-legal-title]')
        if (heading) {
            this.#setTitle(heading.textContent, content.documentElement.lang)
            content.addEventListener('pcb-styler:legal-language', () =>
                this.#setTitle(
                    heading.textContent,
                    content.documentElement.lang
                )
            )
        }
        content.addEventListener('click', (event) =>
            this.#handleLink(event, true)
        )
        content.addEventListener('keydown', (event) => {
            if (event.key === 'Escape') {
                event.preventDefault()
                this.close()
            }
        })
    }
}
