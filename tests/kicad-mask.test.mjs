// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import test from 'node:test'
import { strToU8 } from 'fflate'
import { PcbScene3dBoardMaterialPalette } from 'pcb-scene3d-viewer/scene3d'
import { AppState } from '../src/core/AppState.mjs'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { ProjectArchive } from '../src/core/ProjectArchive.mjs'
import { StudioSettings } from '../src/core/StudioSettings.mjs'
import { ViewLink } from '../src/core/ViewLink.mjs'
import { BoardScene } from '../src/three/BoardScene.mjs'
import { StudioAppearance } from '../src/three/StudioAppearance.mjs'
import { StylePresets } from '../src/ui/StylePresets.mjs'

/** Load a tiny synthetic board with an optional mask on its front. */
async function load(mask) {
    const stack = mask
        ? `(setup (stackup (layer "F.Mask" (color "${mask}"))))`
        : ''
    const bytes = strToU8(`(kicad_pcb (version 20241229)
        (layers (0 "F.Cu" signal) (31 "B.Cu" signal))
        ${stack}
        (gr_rect (start 0 0) (end 10 5) (layer "Edge.Cuts")))`)
    return new BoardFileLoader().loadEntries([
        { name: 'board.kicad_pcb', bytes }
    ])
}

/** Verify editable materials against the viewer and keep 2D layers independent. */
async function physicalMask() {
    const state = new AppState()
    const previous = state.getSnapshot()
    for (const [mask, expected] of [
        ['Black', 0x242424],
        ['#000000', 0],
        ['#ac0320ff', 0xac0320]
    ]) {
        const snapshot = state.patch(await load(mask))
        const { board } = await BoardScene.create(snapshot)
        assert.equal(board.surfaceColor, expected)
        const colors = StudioAppearance.palette(snapshot.studio)
        assert.equal(
            colors.surfaceColor,
            PcbScene3dBoardMaterialPalette.resolveBoardSurfaceColor(board)
        )
        assert.equal(colors.coveredFillColor, colors.coveredTrackColor)
        assert.notEqual(colors.surfaceColor, colors.coveredTrackColor)
        assert.equal(
            snapshot.studio.edge,
            StudioSettings.substrate(snapshot.studio.surface)
        )
        assert.equal(snapshot.studio.coveredTracks, true)
        assert.equal(snapshot.studio.linked, false)
        assert.deepEqual(snapshot.layerStyles, previous.layerStyles)
    }
    for (const mask of [null, 'Unknown']) {
        assert.deepEqual(state.patch(await load(mask)).studio, previous.studio)
    }
}

/** Restore manual styles from a project without changing source colors. */
async function manualStyle() {
    const result = await load('Black')
    const state = new AppState(result)
    const snapshot = state.patch({
        studio: { surface: '#abcdef', tracks: '#ffaa55', coveredTracks: false }
    })
    const archive = ProjectArchive.create(snapshot)
    const reopened = await new BoardFileLoader().loadEntries([
        { name: 'project.zip', bytes: archive }
    ])
    const restored = state.patch({ ...reopened, ...reopened.projectSettings })
    assert.deepEqual(restored.studio, snapshot.studio)
    assert.equal(restored.studio.surface, '#abcdef')
    assert.equal(restored.studio.tracks, '#ffaa55')
    assert.equal(restored.board.solderMaskColor, '#242424')
    assert.equal(
        StudioSettings.fromKicad(restored.board.solderMaskColor).surface,
        '#202020'
    )
}

/** A plain link inherits the physical mask, a styled link keeps its palette. */
async function linkedBoard() {
    const { board } = await load('Black')
    const link = ViewLink.read(
        'https://pcb-styler.app/?view=3d#document=board.kicad_pcb'
    )
    const opened = ViewLink.settings(link, [], board.solderMaskColor)
    assert.equal(opened.studio.surface, '#202020')

    const state = new AppState({ board, ...opened })
    const snapshot = state.patch({
        studio: { linked: true, coveredTracks: false }
    })
    const href = ViewLink.write('https://pcb-styler.app/', {
        source: link.source,
        place: link.place,
        snapshot,
        footprints: []
    })
    const restored = ViewLink.settings(
        ViewLink.read(href),
        [],
        board.solderMaskColor
    )
    assert.deepEqual(restored.studio, snapshot.studio)
    const styled = ViewLink.settings(
        { ...link, scheme: 'jade' },
        [],
        board.solderMaskColor
    )
    assert.equal(styled.studio.linked, true)
    assert.equal(
        styled.studio.surface,
        StylePresets.create('jade').board.fillColor
    )
}

test(
    'KiCad surface and covered copper follow the authored mask in 3D only',
    physicalMask
)
test(
    'manual colors survive a project round trip with an authored mask',
    manualStyle
)
test(
    'KiCad masks apply to plain links and yield to explicit styles',
    linkedBoard
)
