// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

import { Euler, Quaternion, MathUtils } from 'three'

/** Carry the viewer's origin repair into exports so labels stay over their packages. */
export class AssemblyPlacements {
    /**
     * The 2.2.19 viewer can turn an off-centre embedded STEP model by 180 degrees
     * while loading it. Its assembly writer only knows the authored transform.
     * Read the actual model-local rotation once, before the user moves the camera.
     * @param {object} description Prepared, unmodified PCB.
     * @param {import('three').Scene} scene Loaded viewer scene.
     * @returns {object} Description for the export worker.
     */
    static resolve(description, scene) {
        if (
            description.sourceFormat !== 'altium' ||
            !description.externalPlacements?.length
        )
            return description
        const models = new Map()
        scene.traverse((node) => {
            if (!node.userData.scene3dModel) return
            let root = node.parent
            while (root && !root.userData.scene3dSelection) root = root.parent
            const owner = root?.userData.scene3dSelection
            if (owner?.sourceType !== 'external-model') return
            const key = this.#key(owner.designator, root.position)
            // Co-located variants can share an anchor. Never guess which is which.
            models.set(key, models.has(key) ? null : node)
        })
        const externalPlacements = description.externalPlacements.map(
            (placement) => {
                const {
                    externalModel,
                    positionMil,
                    modelTransform: transform
                } = placement
                if (
                    externalModel?.origin !== 'embedded' ||
                    externalModel.preserveSourceOrigin ||
                    !positionMil ||
                    !transform?.rotationDeg
                )
                    return placement
                const model = models.get(
                    this.#key(
                        placement.componentKey || placement.designator,
                        positionMil
                    )
                )
                // A translated or realigned model requires its own reference frame.
                if (
                    !model ||
                    model.position.x ||
                    model.position.y ||
                    transform.offsetMil ||
                    transform.dxMil ||
                    transform.dyMil ||
                    transform.originAlignment ||
                    transform.originPositionMil
                )
                    return placement
                const { x = 0, y = 0, z = 0 } = transform.rotationDeg
                const turned = new Quaternion().setFromEuler(
                    new Euler(
                        -MathUtils.degToRad(x),
                        -MathUtils.degToRad(y),
                        -MathUtils.degToRad(z + 180),
                        'ZYX'
                    )
                )
                if (turned.angleTo(model.quaternion) > 1e-6) return placement
                return {
                    ...placement,
                    modelTransform: {
                        ...transform,
                        rotationDeg: { x, y, z: z + 180 }
                    }
                }
            }
        )
        return { ...description, externalPlacements }
    }

    /** A component may use several separate placements such as individual header pins. */
    static #key(id, position) {
        return JSON.stringify([id, position.x, position.y])
    }
}
