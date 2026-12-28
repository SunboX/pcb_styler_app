// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

const copy = {
    de: {
        title: 'Optionale Nutzungsanalyse',
        description:
            'Darf PCB Styler Nutzungsdaten, Fehlermeldungen und einen digitalen Gerätefingerabdruck erfassen, um die App zu verbessern? Alle Funktionen sind auch ohne Analyse verfügbar. Du kannst deine Wahl jederzeit in der Fußzeile ändern.',
        privacy: 'Datenschutzerklärung',
        accept: 'Analyse zulassen',
        decline: 'Analyse ablehnen',
        granted: 'Die Analyse ist derzeit aktiviert.',
        denied: 'Die Analyse ist derzeit deaktiviert.',
        withdraw: 'Einwilligung widerrufen'
    },
    en: {
        title: 'Optional analytics',
        description:
            'May PCB Styler collect usage data, error reports and a device fingerprint to improve the app? All features work without analytics. You can change your choice at any time in the footer.',
        privacy: 'Privacy policy',
        accept: 'Allow analytics',
        decline: 'Decline analytics',
        granted: 'Analytics are currently enabled.',
        denied: 'Analytics are currently disabled.',
        withdraw: 'Withdraw consent'
    }
}

/** Bind the nonmodal analytics panel without delaying or reloading the editor. */
export function initializeAnalyticsConsent(locale, windowObject = window) {
    const consent = new AnalyticsConsent(windowObject)
    consent.initialize(locale)
}

/** The optional tracker is only requested after an explicit production opt-in. */
class AnalyticsConsent {
    static #key = 'pcb-styler.analytics-consent.v1'
    #window
    #storage
    #panel
    #settings
    #choice = null
    #loading = false

    /** Create the same legal link used by the footer's in-page privacy dialog. */
    constructor(windowObject) {
        this.#window = windowObject
        const { document } = windowObject
        this.#settings = document.getElementById('analyticsSettings')
        this.#panel = document.createElement('section')
        this.#panel.hidden = true
        this.#panel.id = 'analyticsConsent'
        this.#panel.className = 'analytics-consent'
        this.#panel.setAttribute('data-analytics-consent', '')
        this.#panel.setAttribute('aria-labelledby', 'analyticsTitle')
        this.#panel.innerHTML = `
            <h2 id="analyticsTitle"></h2>
            <p></p>
            <a data-legal-document href="/privacy.html"></a>
            <p data-analytics-status hidden></p>
            <div class="analytics-consent__actions">
                <button type="button" data-analytics-decline></button>
                <button type="button" data-analytics-accept></button>
            </div>`
        document.body.append(this.#panel)
    }

    /** Respect a saved decision, language changes and withdrawals in other tabs. */
    initialize(locale) {
        this.#panel
            .querySelector('[data-analytics-decline]')
            .addEventListener('click', () => this.#choose('denied'))
        this.#panel
            .querySelector('[data-analytics-accept]')
            .addEventListener('click', () => this.#choose('granted'))
        this.#settings?.setAttribute('aria-controls', this.#panel.id)
        this.#settings?.addEventListener('click', () => this.#show())
        this.#window.addEventListener('pcb-styler:analytics-settings', () =>
            this.#show()
        )
        this.#window.addEventListener('styler-language', (event) =>
            this.#translate(event.detail)
        )
        this.#window.addEventListener('storage', (event) => {
            if (event.storageArea !== this.#storage) return
            if (event.key === null || event.key === AnalyticsConsent.#key)
                this.#restore()
        })
        this.#window.addEventListener('pageshow', (event) => {
            if (event.persisted && this.#storage) this.#restore()
        })
        this.#translate(locale)
        this.#restore()
        if (
            new URLSearchParams(this.#window.location.search).get('privacy') ===
            'analytics'
        )
            this.#show()
    }

    /** Read only this site's preference. Unknown or absent values never authorize tracking. */
    #restore() {
        let saved
        try {
            this.#storage = this.#window.localStorage
            saved = this.#storage.getItem(AnalyticsConsent.#key)
        } catch {
            // Access may be restricted. Keep choices in memory for this tab.
            this.#storage = null
        }
        this.#apply(saved === 'granted' || saved === 'denied' ? saved : null)
    }

    /** Update even a hidden panel so the footer always opens in the active language. */
    #translate(locale) {
        const lang = /^de\b/i.test(locale) ? 'de' : 'en'
        this.#panel.lang = lang
        const labels = copy[lang]
        this.#panel.querySelector('h2').textContent = labels.title
        this.#panel.querySelector('p').textContent = labels.description
        this.#panel.querySelector('a').textContent = labels.privacy
        this.#panel.querySelector('[data-analytics-accept]').textContent =
            labels.accept
        this.#panel.querySelector('[data-analytics-decline]').textContent =
            this.#choice === 'granted' ? labels.withdraw : labels.decline
        const status = this.#panel.querySelector('[data-analytics-status]')
        status.hidden = !this.#choice
        status.textContent = labels[this.#choice] || ''
    }

    /** Move focus only when the user explicitly opens the settings. */
    #show() {
        this.#setVisible(true)
        this.#panel
            .querySelector('[data-analytics-decline]')
            .focus({ preventScroll: true })
    }

    /** Keep the disclosure button and the nonblocking panel synchronized. */
    #setVisible(visible) {
        this.#panel.hidden = !visible
        this.#settings?.setAttribute('aria-expanded', String(visible))
    }

    /** Save one explicit choice, keeping the editor and its open board intact. */
    #choose(choice) {
        this.#apply(choice)
        try {
            this.#storage?.setItem(AnalyticsConsent.#key, choice)
        } catch {
            // If quota prevents saving a withdrawal, discard the earlier grant.
            try {
                if (choice === 'denied')
                    this.#storage?.removeItem(AnalyticsConsent.#key)
            } catch {
                // Storage itself may be blocked by browser policy.
            }
            this.#storage = null
        }
        this.#settings?.focus({ preventScroll: true })
    }

    /** Stop pending fingerprint sends synchronously and never replay earlier activity. */
    #apply(choice) {
        const previouslyGranted = this.#choice === 'granted'
        this.#choice = choice
        if (choice !== 'granted') this.#window.AnalyticsTracker?.stop()
        else if (!previouslyGranted) this.#start()
        this.#translate(this.#panel.lang)
        this.#setVisible(choice === null)
    }

    /** Recheck permission after downloading. The central tracker starts in manual pageview mode. */
    #start() {
        if (
            this.#window.location.origin !== 'https://pcb-styler.app' ||
            this.#loading
        )
            return
        if (this.#window.AnalyticsTracker) {
            this.#window.AnalyticsTracker.start()
            return
        }
        const { document } = this.#window
        const script = document.createElement('script')
        script.src = 'https://analytics.andrefiedler.de/tracker.js'
        script.dataset.site = 'pcb_styler_app'
        script.dataset.auto = 'false'
        script.referrerPolicy = 'no-referrer'
        script.addEventListener('load', () => {
            this.#loading = false
            const tracker = this.#window.AnalyticsTracker
            if (this.#choice === 'granted') tracker?.trackPageview()
            else tracker?.stop()
        })
        script.addEventListener('error', () => {
            this.#loading = false
            script.remove()
        })
        this.#loading = true
        document.head.append(script)
    }
}
