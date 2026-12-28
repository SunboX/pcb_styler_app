// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * KiCad 10 “KiCad Default” board editor palette and project opacity defaults.
 * https://gitlab.com/kicad/code/kicad/-/blob/10.0/common/settings/builtin_color_themes.h
 * https://gitlab.com/kicad/code/kicad/-/blob/10.0/common/project/project_local_settings.cpp
 */
const innerCycle = [
    '#a7a5c6',
    '#28ccd9',
    '#e8b2a7',
    '#f2eda1',
    '#ed7c33',
    '#5bc3eb',
    '#f76f8e'
]

export const KicadTheme = Object.freeze({
    background: '#001023',
    frontCopper: '#c83434',
    backCopper: '#4d7fc4',
    innerCopper: Object.freeze([
        '#7fc87f',
        '#ce7d2c',
        '#4fcbcb',
        '#db628b',
        '#a7a5c6',
        '#28ccd9',
        '#e8b2a7',
        '#f2eda1',
        '#8dcb81',
        '#ed7c33',
        '#5bc3eb',
        '#f76f8e',
        ...innerCycle,
        ...innerCycle,
        ...innerCycle.slice(0, 4)
    ]),
    frontSilk: '#f2eda1',
    backSilk: '#e8b2a7',
    frontMask: '#d864ff',
    backMask: '#02ffee',
    edge: '#d0d2cd',
    via: '#e3b72e',
    viaWall: '#ececec',
    nonPlated: '#1ac4d2',
    zoneOpacity: 0.6,
    maskOpacity: 0.4
})
