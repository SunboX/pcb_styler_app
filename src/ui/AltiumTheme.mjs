// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Altium Designer's system colors live in a PCBSysColors profile. The
 * PcbDoc's material colors are for 3D only. Secondary shades are sampled
 * approximations from the Default and View Configuration swatches.
 * https://www.altium.com/documentation/altium-designer/preferences/pcb-editor#layer-colors
 * https://www.altium.com/documentation/altium-designer/pcb/your-view-of-the-board
 */
const innerCycle = [
    '#00ffff',
    '#800080',
    '#ff00ff',
    '#808000',
    '#ffff00',
    '#808080',
    '#ffffff',
    '#800080',
    '#008080',
    '#c0c0c0',
    '#800000',
    '#008000',
    '#00ff00',
    '#000080'
]

export const AltiumTheme = Object.freeze({
    workspace: '#6b6968',
    background: '#000000',
    frontCopper: '#ff0000',
    backCopper: '#0000ff',
    innerCopper: Object.freeze([
        '#bb8c00',
        '#6fdaf6',
        '#00cb68',
        '#9765fe',
        ...innerCycle,
        ...innerCycle.slice(0, 12)
    ]),
    frontSilk: '#ffff00',
    backSilk: '#808000',
    frontMask: '#800080',
    backMask: '#ff00ff',
    edge: '#000000',
    multiLayer: '#c0c0c0',
    via: '#816100',
    padHole: '#00908c',
    nonPlated: '#00908c',
    zoneOpacity: 1,
    maskOpacity: 1
})
