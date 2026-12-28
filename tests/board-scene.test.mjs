// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import { ReadStepFile } from 'trislate'
import { BoardFileLoader } from '../src/core/BoardFileLoader.mjs'
import { BoardScene } from '../src/three/BoardScene.mjs'

/** Prepare a demo from the same parsed board the editor already has. */
async function demoScene(name) {
    const bytes = await readFile(
        new URL('../src/demo/' + name, import.meta.url)
    )
    const { board, sourceFormat } = await new BoardFileLoader().loadEntries([
        { name, bytes }
    ])
    const scene = await BoardScene.create({
        board,
        sourceFormat,
        sourceFileName: name
    })
    assert.equal(scene.sourceFormat, sourceFormat)
    assert.ok(scene.board.segments.length > 0)
    assert.ok(scene.detail.pads.length > 0)
    assert.ok(scene.detail.tracks.length > 0)
    assert.ok(scene.detail.silkscreen.top.tracks.length > 0)
    return scene
}

test('RP2040 uses fabrication outlines for packages and the actual header centres', async () => {
    const scene = await demoScene('RP2040_minimal.kicad_pcb')
    assert.equal(scene.externalPlacements.length, 0)
    assert.equal(scene.coordinateSystem, 'circuitjson-mm')
    assert.equal(scene.yAxis, 'down')
    assert.equal(scene.components.length, 34)
    assert.equal(
        scene.components.filter((part) => Number.isInteger(part.componentIndex))
            .length,
        30
    )
    assert.equal(
        scene.detail.pads.length,
        219,
        'the four paste-only apertures are not copper pads'
    )
    assert.ok(Math.abs(scene.board.thicknessMil * 0.0254 - 1.6) < 1e-6)
    for (const [ref, x] of [
        ['J1', -900],
        ['J4', 900]
    ]) {
        const part = scene.components.find((item) => item.designator === ref)
        const measured = part.measuredBody
        assert.equal(measured.body.footprintModel.pinCount, 36)
        assert.equal(measured.body.footprintModel.pinPitchMil, 100)
        assert.equal(Math.round(measured.positionMil.x), x)
        assert.equal(Math.round(measured.body.sizeMil.depth), 1800)
        const pins = scene.detail.pads.filter(
            (pad) => pad.componentIndex === part.componentIndex
        )
        assert.equal(pins.length, 36)
        const y = pins.reduce((sum, pad) => sum + pad.y, 0) / pins.length
        assert.ok(Math.abs(measured.boardPositionMil.y - y) < 1e-6)
        assert.ok(
            Math.abs(measured.positionMil.y - (y - scene.board.centerY)) < 1e-6
        )
    }
    const resistor = scene.components.find((part) => part.designator === 'R3')
    assert.equal(resistor.rotationDeg, -90)
    assert.equal(
        resistor.measuredBody.body.footprintModel.style,
        'passive-chip'
    )
    assert.ok(
        resistor.measuredBody.body.sizeMil.width >
            resistor.measuredBody.body.sizeMil.depth
    )
})

test('An unfitted RP2040 resistor stays absent even without its original models', async () => {
    const scene = await demoScene('RP2040_minimal.kicad_pcb')
    const omitted = scene.components.find((part) => part.designator === 'R1')
    assert.equal(omitted.renderFallbackBody, false)
    assert.equal(omitted.externalModel, null)
})

test('NodeMCU retains local STEP payloads for all embedded placements', async () => {
    const scene = await demoScene('NODEMCU_ESP12.PcbDoc')
    assert.equal(scene.externalPlacements.length, 66)
    for (const { externalModel } of scene.externalPlacements) {
        assert.equal(externalModel.origin, 'embedded')
        assert.equal(externalModel.format, 'step')
        assert.match(externalModel.payloadText, /ISO-10303-21/u)
    }
    // Every face of the USB socket has its own color: shell, insulator, or contact.
    const socket = scene.externalPlacements.find(({ externalModel }) =>
        /USB/u.test(externalModel.name)
    )
    const { meshes } = await ReadStepFile(
        new TextEncoder().encode(socket.externalModel.payloadText)
    )
    const faces = meshes.flatMap((mesh) => mesh.brep_faces)
    assert.ok(faces.every((face) => face.color))
    assert.equal(new Set(faces.map((face) => String(face.color))).size, 3)

    // The USB chip shows leads, housing, first pin, and marking.
    const chip = scene.externalPlacements.find(({ externalModel }) =>
        /SOP-16/u.test(externalModel.name)
    )
    const step = await ReadStepFile(
        new TextEncoder().encode(chip.externalModel.payloadText)
    )
    const tones = step.meshes.flatMap((mesh) =>
        mesh.brep_faces.map((face) => String(face.color))
    )
    assert.equal(new Set(tones).size, 4)
})

test('Inverted lines on the underside have room for the full letters below a separator', async () => {
    const scene = await demoScene('NODEMCU_ESP12.PcbDoc')
    const rows = scene.detail.silkscreen.bottom.texts
        .filter((row) => row.isInverted)
        .sort((a, b) => a.x - b.x)
    const separators = rows.filter((row) => /^-+$/.test(row.text))
    assert.ok(separators.length > 1)
    for (const text of rows) {
        const area = text.invertedArea
        assert.equal(area.lines[0].text, text.text)
        assert.ok(area.width >= area.lines[0].width)
        const above = separators.findLast((rule) => rule.x < text.x)
        if (!above || separators.includes(text)) continue
        // At 90 degrees the baseline spacing is along the board's X axis.
        const lowerEdge =
            above.x + above.invertedArea.y + above.invertedArea.height
        const glyphTop = text.x + area.y + text.marginBorderWidth
        assert.ok(lowerEdge < glyphTop, text.text)
    }
})

test('A user board honors its own KiCad dimensions and never resolves untrusted model URLs', async () => {
    const bytes = new TextEncoder().encode(`(kicad_pcb
        (version 20241229)
        (general (thickness 0.8))
        (gr_rect (start 0 0) (end 30 24) (layer "Edge.Cuts"))
        (footprint "R_0603" (layer "B.Cu") (at 14 8 90)
            (property "Reference" "R5")
            (attr smd dnp)
            (pad "1" smd rect (at -1 0) (size 1 1) (layers "B.Cu"))
            (pad "2" smd rect (at 1 0) (size 1 1) (layers "B.Cu"))
            (model "https://example.invalid/component.wrl")
        )
    )`)
    const snapshot = await new BoardFileLoader().loadEntries([
        { name: 'custom.kicad_pcb', bytes }
    ])
    const scene = await BoardScene.create(snapshot)
    assert.ok(Math.abs(scene.board.widthMil * 0.0254 - 30) < 1e-6)
    assert.ok(Math.abs(scene.board.thicknessMil * 0.0254 - 0.8) < 1e-6)
    assert.equal(scene.components[0].mountSide, 'bottom')
    assert.equal(scene.components[0].renderFallbackBody, false)
    assert.deepEqual(scene.externalPlacements, [])
})

test('An absent board cannot be turned into a dummy 3D scene', async () => {
    await assert.rejects(BoardScene.create({ board: null }), /KiCad or Altium/)
})
