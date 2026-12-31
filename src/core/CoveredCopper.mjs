// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Tints copper below solder mask like the ECAD Forge preview. The formula of
 * pcb-scene3d-viewer is internal and only applies to boards without editable
 * copper colors, so a test compares both results.
 */
export class CoveredCopper {
    // ECAD Forge draws the bare mask darker than the mask color of the board.
    static #FACE_SHADE = 0.88
    static #COPPER = [0xd9, 0xa6, 0x1d]
    static #GREEN_TINT = [0x1f, 0x7a, 0x34]
    static #GREY = [0x9c, 0x9c, 0x9c]
    static #FULL_TINT_GAP = 48

    /** Convert a physical #rrggbb mask into the visible face color in the viewer. */
    static surface(mask) {
        return mask.replace(
            /[0-9a-f]{2}/gi,
            /** Apply the same darkening to each channel. */
            (channel) =>
                Math.round(parseInt(channel, 16) * CoveredCopper.#FACE_SHADE)
                    .toString(16)
                    .padStart(2, '0')
        )
    }

    /**
     * Resolves the color of tracks and pours below the visible mask color.
     * @param {string} surface Mask color as #rrggbb.
     * @returns {string}
     */
    static color(surface) {
        const mask = [1, 3, 5].map((index) =>
            Math.min(
                255,
                Math.round(
                    parseInt(surface.slice(index, index + 2), 16) /
                        CoveredCopper.#FACE_SHADE
                )
            )
        )
        const base = CoveredCopper.#blend(mask, CoveredCopper.#COPPER, 0.04)
        const high = Math.max(...mask)
        const dominant = mask.indexOf(high)
        const gap = high - Math.max(...mask.filter((_, i) => i !== dominant))
        const tint =
            dominant === 1
                ? CoveredCopper.#GREEN_TINT
                : base.map((channel, index) =>
                      Math.min(
                          255,
                          Math.round(
                              index === dominant
                                  ? channel * 1.25 + 16
                                  : channel * 0.84
                          )
                      )
                  )
        // Grey, black and white masks have no hue to enhance and only get lighter.
        const color = CoveredCopper.#blend(
            CoveredCopper.#blend(mask, CoveredCopper.#GREY, 0.12),
            CoveredCopper.#blend(base, tint, 0.62),
            Math.min(1, gap / CoveredCopper.#FULL_TINT_GAP)
        )
        return (
            '#' +
            color
                .map((channel) => channel.toString(16).padStart(2, '0'))
                .join('')
        )
    }

    /**
     * Mixes two colors with the rounding used by the viewer.
     * @param {number[]} base
     * @param {number[]} overlay
     * @param {number} ratio Share of the overlay from 0 to 1.
     * @returns {number[]}
     */
    static #blend(base, overlay, ratio) {
        return base.map((channel, index) =>
            Math.round(channel * (1 - ratio) + overlay[index] * ratio)
        )
    }
}
