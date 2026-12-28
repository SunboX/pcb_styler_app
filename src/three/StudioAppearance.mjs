// SPDX-FileCopyrightText: 2026 André Fiedler
// SPDX-License-Identifier: AGPL-3.0-or-later

/** Adapts the generated board materials and the two opposed studio lights. */
export class StudioAppearance {
    /** Use distinct starting materials even if a design has identical trace and zone colors. */
    static palette(style) {
        const color = (key) => Number.parseInt(style[key].slice(1), 16)
        const track = color('tracks')
        const fill = color('fills')
        return {
            surfaceColor: color('surface'),
            edgeColor: color('edge'),
            coveredTrackColor: track,
            coveredFillColor: fill === track ? fill ^ 1 : fill
        }
    }

    /** Skip the potentially large STEP tree when only light or shadow sliders move. */
    static needsPaint(previous, style) {
        return (
            !previous ||
            previous.surface !== style.surface ||
            previous.edge !== style.edge ||
            previous.tracks !== style.tracks ||
            previous.fills !== style.fills ||
            previous.back?.tracks !== style.back?.tracks ||
            previous.back?.fills !== style.back?.fills
        )
    }

    /** Skip placed models even if a component mesh shares a generated board name. */
    static paint(node, style) {
        if (node.userData?.scene3dSelection) return
        if (node.material) StudioAppearance.#paintMesh(node, style)
        for (const child of node.children) StudioAppearance.paint(child, style)
    }

    /** Single-piece outlines are unnamed siblings of the generated board body. */
    static #isBoardOutline(mesh) {
        return (
            mesh.isLineLoop &&
            (mesh.name.startsWith('board-contour-outline-') ||
                (!mesh.name &&
                    mesh.parent?.children.some(
                        (child) => child.userData?.scene3dBoardFaceMaterial
                    )))
        )
    }

    /** Recolor generated substrate, mask and covered copper without changing exposed metal. */
    static #paintMesh(mesh, style) {
        const material = mesh.material
        if (
            mesh.userData?.scene3dBoardFaceMaterial &&
            Array.isArray(material)
        ) {
            // Separate assembly mask caps leave the bare core in slot zero.
            const bare = Number.isInteger(
                mesh.userData.scene3dAssemblyMaskColor
            )
            material[0].color.set(bare ? style.edge : style.surface)
            material[1].color.set(style.edge)
            // Slot two holds plated walls. Slot three is the shaded floor of mask openings.
            material[3]?.color.set(style.edge).multiplyScalar(0.3)
        } else if (
            mesh.name.startsWith('board-solder-mask-') ||
            mesh.name === 'solder-mask-taper' ||
            mesh.name === 'drill-void-interior' ||
            mesh.name === 'mask-covered-via'
        ) {
            // Drill interiors use the board surface tint and retain their vertex shading.
            material.color.set(style.surface)
        } else if (StudioAppearance.#isBoardOutline(mesh)) {
            material.color.set(style.edge)
        } else if (mesh.name.startsWith('mask-covered-copper-')) {
            // The viewer mirrors the underside relief group around its X axis.
            const copper =
                style.back && mesh.parent?.rotation.x === Math.PI
                    ? style.back
                    : style
            material.color.set(
                mesh.name === 'mask-covered-copper-fills'
                    ? copper.fills
                    : copper.tracks
            )
        }
    }

    /** Keep each light on its original side so the runtime can swap the shadow map while orbiting. */
    static light(scene, renderer, style) {
        renderer.toneMappingExposure = style.brightness / 100
        const radians = Math.PI / 180
        const angle = style.angle * radians
        const elevation = style.elevation * radians
        const power = style.shadows ? style.shadow / 100 : 0
        for (const light of scene.children) {
            if (!light.isDirectionalLight) continue
            const radius = light.position.length()
            const xy = radius * Math.cos(elevation)
            const x = xy * Math.cos(angle)
            const y = xy * Math.sin(angle)
            const z = Math.sign(light.position.z) * radius * Math.sin(elevation)
            if (
                Math.hypot(
                    light.position.x - x,
                    light.position.y - y,
                    light.position.z - z
                ) > 0.001
            ) {
                light.position.set(x, y, z)
                light.updateMatrixWorld()
                renderer.shadowMap.needsUpdate = true
            }
            light.shadow.intensity = power
            light.shadow.radius = 0.24 + style.softness * 0.045
            const temp = style.warmth / 100
            light.color.setRGB(
                1 + 0.52 * temp,
                1 - 0.16 * Math.abs(temp),
                1 - 0.64 * temp
            )
        }
    }

    /** Match the ECAD Forge backdrop at the default light position in both themes. */
    static shadow(style, camera) {
        if (!style.shadows || !style.shadow) return null
        const axis = camera.matrixWorld.elements
        const angle = (style.angle * Math.PI) / 180
        const distance = 20 * Math.cos((style.elevation * Math.PI) / 180)
        // The studio's fixed drop shadow is independent of the inspection angle.
        // Project the offset from its initial light direction as the light moves.
        const origin = 20 * Math.cos((67 * Math.PI) / 180)
        const x =
            distance * Math.cos(angle) -
            origin * Math.cos((123 * Math.PI) / 180)
        const y =
            distance * Math.sin(angle) -
            origin * Math.sin((123 * Math.PI) / 180)
        const alpha = Math.min(
            1,
            (((style.dark ? 138 : 59) / 255) * style.shadow) / 55
        )
        const rgb = style.dark ? '2, 7, 18' : '14, 38, 75'
        return {
            dx: -(axis[0] * x + axis[1] * y),
            dy: 28 + axis[4] * x + axis[5] * y,
            blur: 2 + style.softness * 0.375,
            color: `rgba(${rgb}, ${alpha})`
        }
    }

    /** Use the same shadow parameters as the PNG compositor. */
    static dropShadow(style, camera) {
        const shadow = StudioAppearance.shadow(style, camera)
        if (!shadow) return 'none'
        const { dx, dy, blur, color } = shadow
        return `drop-shadow(${dx.toFixed(2)}px ${dy.toFixed(2)}px ${blur}px ${color})`
    }

    /** Composite WebGL immediately after a draw while its default framebuffer is still valid. */
    static image(canvas, background, shadow) {
        const image = document.createElement('canvas')
        image.width = canvas.width
        image.height = canvas.height
        const context = image.getContext('2d')
        context.fillStyle = background
        context.fillRect(0, 0, image.width, image.height)
        const scale = image.width / (canvas.clientWidth || image.width)
        if (shadow) {
            context.shadowColor = shadow.color
            context.shadowOffsetX = shadow.dx * scale
            context.shadowOffsetY = shadow.dy * scale
            context.shadowBlur = 2 * shadow.blur * scale
        }
        context.drawImage(canvas, 0, 0)
        return image
    }
}
