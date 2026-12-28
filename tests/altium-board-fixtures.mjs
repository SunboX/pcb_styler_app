// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/**
 * Creates a small normalized Altium PCB model with board and component artwork.
 * @returns {object}
 */
export function createAltiumBoard() {
    return {
        kind: 'pcb',
        fileType: 'PcbDoc',
        fileName: 'amplifier.PcbDoc',
        pcb: {
            boardOutline: {
                minX: 0,
                minY: 0,
                widthMil: 1000,
                heightMil: 600,
                segments: [
                    { x1: 0, y1: 0, x2: 1000, y2: 0 },
                    { x1: 1000, y1: 0, x2: 1000, y2: 600 },
                    { x1: 1000, y1: 600, x2: 0, y2: 600 },
                    { x1: 0, y1: 600, x2: 0, y2: 0 }
                ]
            },
            layers: [{ id: 1, name: 'Top Layer' }],
            primitiveLayers: [],
            polygons: [],
            fills: [
                {
                    x1: 100,
                    y1: 100,
                    x2: 220,
                    y2: 180,
                    rotation: 0,
                    layerId: 1,
                    layerCode: 1
                }
            ],
            tracks: [
                {
                    x1: 110,
                    y1: 250,
                    x2: 350,
                    y2: 250,
                    width: 12,
                    layerId: 1,
                    layerCode: 1
                }
            ],
            arcs: [],
            vias: [
                {
                    x: 430,
                    y: 250,
                    diameter: 70,
                    holeDiameter: 28
                }
            ],
            pads: [
                {
                    name: '1',
                    x: 520,
                    y: 310,
                    sizeTopX: 90,
                    sizeTopY: 55,
                    holeDiameter: 30,
                    shapeTop: 1,
                    rotation: 0
                }
            ],
            components: [
                {
                    designator: 'U1',
                    x: 300,
                    y: 350,
                    rotation: 0,
                    layer: 'Top',
                    pattern: 'QFN'
                },
                {
                    designator: 'R1',
                    x: 700,
                    y: 350,
                    rotation: 0,
                    layer: 'Top',
                    pattern: '0603'
                }
            ]
        }
    }
}

/**
 * Creates a compact two-sided Altium board for render side switching.
 * @returns {object}
 */
export function createTwoSidedAltiumBoard() {
    const board = createAltiumBoard()
    board.pcb.components = [
        {
            designator: 'U1',
            x: 180,
            y: 180,
            rotation: 0,
            layer: 'Top',
            pattern: '0603'
        },
        {
            designator: 'U2',
            x: 820,
            y: 420,
            rotation: 180,
            layer: 'Bottom',
            pattern: '0603'
        }
    ]
    board.pcb.primitiveLayers = [
        { layerId: 33, name: 'Top Overlay' },
        { layerId: 34, name: 'Bottom Overlay' }
    ]
    board.pcb.tracks = [
        {
            x1: 100,
            y1: 300,
            x2: 220,
            y2: 300,
            width: 12,
            layerId: 1,
            layerCode: 1
        },
        {
            x1: 780,
            y1: 300,
            x2: 900,
            y2: 300,
            width: 12,
            layerId: 32,
            layerCode: 32
        },
        {
            x1: 110,
            y1: 140,
            x2: 150,
            y2: 140,
            width: 6,
            layerId: 33,
            layerCode: 33
        },
        {
            x1: 850,
            y1: 460,
            x2: 890,
            y2: 460,
            width: 6,
            layerId: 34,
            layerCode: 34
        }
    ]
    board.pcb.pads = [
        {
            x: 120,
            y: 360,
            sizeTopX: 24,
            sizeTopY: 24,
            holeDiameter: 0,
            shapeTop: 2,
            rotation: 0,
            layerId: 1,
            layerCode: 1
        },
        {
            x: 880,
            y: 360,
            sizeBottomX: 24,
            sizeBottomY: 24,
            holeDiameter: 0,
            shapeBottom: 2,
            rotation: 0,
            layerId: 32,
            layerCode: 32
        },
        {
            x: 500,
            y: 360,
            sizeTopX: 32,
            sizeTopY: 32,
            sizeBottomX: 32,
            sizeBottomY: 32,
            holeDiameter: 12,
            shapeTop: 1,
            shapeBottom: 1,
            rotation: 0,
            layerId: 74,
            layerCode: 74
        }
    ]
    board.pcb.vias = [
        {
            x: 430,
            y: 250,
            diameter: 70,
            holeDiameter: 28,
            layerStartId: 1,
            layerEndId: 32
        },
        {
            x: 180,
            y: 500,
            diameter: 28,
            holeDiameter: 10,
            layerStartId: 1,
            layerEndId: 8
        },
        {
            x: 820,
            y: 500,
            diameter: 28,
            holeDiameter: 10,
            layerStartId: 12,
            layerEndId: 32
        },
        {
            x: 500,
            y: 500,
            diameter: 28,
            holeDiameter: 10,
            layerStartId: 4,
            layerEndId: 12
        }
    ]
    return board
}
