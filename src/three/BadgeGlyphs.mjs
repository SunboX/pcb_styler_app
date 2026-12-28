// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import {
    PcbAssemblyMeshUtils,
    PcbScene3dStrokeFont
} from 'pcb-scene3d-viewer/scene3d'
import { ShapePath } from 'three'

const em = 64

// Marching squares, with occupied corners numbered 1,2,4,8 clockwise from
// top left. Directed edges run between the top, right, bottom and left
// midpoints. Keep diagonally touching pixels separate at cases 5 and 10.
const edges = [
    [],
    [0, 3],
    [1, 0],
    [1, 3],
    [2, 1],
    [0, 3, 2, 1],
    [2, 0],
    [2, 3],
    [3, 2],
    [0, 2],
    [1, 0, 3, 2],
    [1, 2],
    [3, 1],
    [0, 1],
    [3, 0],
    []
]

/** Trace the local SVG font into millimetre contours, without exporting a raster texture. */
export class BadgeGlyphs {
    /**
     * @param {string} text
     * @param {number} size Font size in mm.
     * @param {number} width Available width in mm.
     * @returns {{outer: number[][], holes: number[][][]}[]} One region per disconnected ink island.
     */
    static outlines(text, size, width) {
        const canvas =
            typeof OffscreenCanvas === 'function' && new OffscreenCanvas(1, 1)
        const ctx = canvas && canvas.getContext('2d')
        if (!ctx) return BadgeGlyphs.#strokes(text, size, width)
        const font = '700 ' + em + 'px Arial, Helvetica, sans-serif'
        ctx.font = font
        const advance = Math.max(1, ctx.measureText(text).width)
        // Keep the worker's temporary buffer bounded even for imported project data.
        canvas.width = Math.min(4096, Math.ceil(advance) + em)
        canvas.height = em * 2
        ctx.font = font
        ctx.textAlign = 'center'
        ctx.fillText(text, canvas.width / 2, em * 1.34, canvas.width - em)
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height)
        const sx = Math.min(
            size / em,
            width / Math.min(advance, canvas.width - em)
        )
        const paths = new ShapePath()
        for (const loop of BadgeGlyphs.#trace(image)) {
            const points = BadgeGlyphs.#simplify(loop)
            if (points.length < 4) continue
            paths.moveTo(...points[0])
            for (const point of points.slice(1)) paths.lineTo(...point)
        }
        // Three groups inner loops with the correct letter, including both counters of an 8.
        const convert = (path) =>
            path
                .getPoints()
                .slice(0, -1)
                .map(({ x, y }) => [
                    (x - image.width / 2) * sx,
                    ((em - y) * size) / em
                ])
        return paths.toShapes().map((shape) => ({
            outer: convert(shape),
            holes: shape.holes.map(convert)
        }))
    }

    /** Join half-pixel edges into closed paths. The index's low bit denotes a vertical edge. */
    static *#trace({ data, width, height }) {
        const next = new Map()
        const on = (index) => data[index * 4 + 3] >= 128
        for (let y = 0; y < height - 1; y++) {
            for (let x = 0; x < width - 1; x++) {
                const p = y * width + x
                const code =
                    on(p) |
                    (on(p + 1) << 1) |
                    (on(p + width + 1) << 2) |
                    (on(p + width) << 3)
                const pairs = edges[code]
                if (!pairs.length) continue
                const ids = [2 * p, 2 * p + 3, 2 * (p + width), 2 * p + 1]
                for (let i = 0; i < pairs.length; i += 2)
                    next.set(ids[pairs[i]], ids[pairs[i + 1]])
            }
        }
        for (const start of next.keys()) {
            const points = []
            let id = start
            while (next.has(id)) {
                const p = id >> 1
                const offset = (id & 1) / 2
                points.push([
                    (p % width) + 1 - offset,
                    Math.floor(p / width) + 0.5 + offset
                ])
                const following = next.get(id)
                next.delete(id)
                id = following
            }
            if (id === start) yield [...points, points[0]]
        }
    }

    /** Douglas-Peucker simplification keeps staircase pixels out of the STEP model. */
    static #simplify(points) {
        const [x, y] = points[0]
        const [u, v] = points.at(-1)
        const dx = u - x,
            dy = v - y
        const length = Math.hypot(dx, dy)
        let split = 0
        let maximum = 0.75
        for (let i = 1; i < points.length - 1; i++) {
            const [px, py] = points[i]
            const distance = length
                ? Math.abs((px - x) * dy - (py - y) * dx) / length
                : Math.hypot(px - x, py - y)
            if (distance > maximum) {
                split = i
                maximum = distance
            }
        }
        if (!split) return [points[0], points.at(-1)]
        return [
            ...BadgeGlyphs.#simplify(points.slice(0, split + 1)).slice(0, -1),
            ...BadgeGlyphs.#simplify(points.slice(split))
        ]
    }

    /** Workers without canvas support can still export the bundled KiCad stroke font. */
    static #strokes(text, size, width) {
        const height = size * 0.66
        const layout = PcbScene3dStrokeFont.layoutLine(text, {
            x: 0,
            y: 0,
            sizeX: height,
            sizeY: height
        })
        const scale = Math.min(1, width / layout.width)
        const map = ({ x, y }) => [
            (x - layout.width / 2) * scale,
            -y - height * 0.45
        ]
        const regions = []
        for (const stroke of layout.strokes) {
            for (let i = 1; i < stroke.length; i++) {
                regions.push({
                    outer: PcbAssemblyMeshUtils.capsulePoints(
                        ...map(stroke[i - 1]),
                        ...map(stroke[i]),
                        size * 0.055,
                        4
                    ),
                    holes: []
                })
            }
        }
        return regions
    }
}
