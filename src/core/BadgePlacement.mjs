// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Shared defaults for badges placed on a face in either editor. */
export class BadgePlacement {
    /**
     * Keep each face's placement independent while numbering across both.
     * Badge coordinates use the source drawing units, mils for Altium and mm for KiCad.
     * @param {object} input Optional text, rotation and board coordinates.
     * @param {readonly object[]} badges
     * @param {'front'|'back'} side
     * @param {object|null} bounds
     * @param {boolean} altium
     * @returns {object}
     */
    static create(input, badges, side, bounds, altium) {
        let lastId = 0
        let lastNumber = 0
        let count = 0
        for (const badge of badges) {
            const match = /^badge-(\d+)$/.exec(badge.id)
            if (match) lastId = Math.max(lastId, Number(match[1]))
            const number = Number(badge.text)
            if (Number.isInteger(number))
                lastNumber = Math.max(lastNumber, number)
            if (badge.side === side) count++
        }
        const offset = count * 4 * (altium ? 1000 / 25.4 : 1)
        const x = (this.#number(bounds?.minX) + this.#number(bounds?.maxX)) / 2
        const y = (this.#number(bounds?.minY) + this.#number(bounds?.maxY)) / 2
        return {
            id: 'badge-' + (lastId + 1),
            text:
                'text' in input
                    ? String(input.text ?? '')
                    : String(lastNumber + 1),
            x: this.#number(input.x, x + offset),
            y: this.#number(input.y, y + offset),
            rotation: this.#number(input.rotation),
            side
        }
    }

    /** Preserve zero and reject non-finite user input. */
    static #number(value, fallback = 0) {
        const number = Number(value)
        return Number.isFinite(number) ? number : fallback
    }
}
