// Edge blend groups: several outputs, one per projector, that together show one wide image.
//
// Every member output carries the whole group (BlendGroupMember), because each output window only
// receives its own output's data. Changes are always written to all members at once.
// The group also owns a style whose resolution is the full blended canvas, so slides are laid out
// for the wide screen; members switch to it, and get their previous style back when the group is removed.

import { get } from "svelte/store"
import { uid } from "uid"
import type { BlendGroupConfig, BlendGroupMember, BlendPattern, BlendProjectorAdjust, Output, Outputs } from "../../../../types/Output"
import { outputs, saved, styles } from "../../../stores"
import { OUTPUT } from "../../../../types/Channels"
import { send } from "../../../utils/request"
import { clone } from "../../helpers/array"
import { toggleOutputs } from "../../helpers/output"
import { canvasSize, DEFAULT_BLEND_GROUP, normalizeBlendGroup } from "./blendMath"

export function blendGroupOf(output: Output | undefined | null): BlendGroupMember | null {
    const group = output?.blendGroup
    if (!group?.groupId || !Array.isArray(group.members)) return null
    return group
}

/** outputs that can join a group: enabled, on a real screen, not a stage display */
export function blendCandidates(all: Outputs = get(outputs)) {
    return Object.entries(all)
        .filter(([, o]) => !o.stageOutput && !o.invisible)
        .map(([id, o]) => ({ id, name: o.name, x: o.bounds?.x ?? 0, inGroup: !!blendGroupOf(o) }))
        .sort((a, b) => a.x - b.x)
}

/** members are ordered left to right by where their screens are */
export function createBlendGroup(memberIds: string[]): string | null {
    const all = get(outputs)
    const members = memberIds.filter((id) => all[id]).sort((a, b) => (all[a].bounds?.x ?? 0) - (all[b].bounds?.x ?? 0))
    if (members.length < 2) return null

    const first = all[members[0]]
    const config = normalizeBlendGroup({
        ...DEFAULT_BLEND_GROUP,
        projectors: members.length,
        projectorWidth: first.bounds?.width || DEFAULT_BLEND_GROUP.projectorWidth,
        projectorHeight: first.bounds?.height || DEFAULT_BLEND_GROUP.projectorHeight,
        // a starting guess: 15% overlap, tuned on site
        overlaps: members.slice(1).map(() => Math.round((first.bounds?.width || 1920) * 0.15)),
        adjust: members.map(() => ({}))
    })

    const groupId = uid()
    const styleId = createCanvasStyle(first.style, config)

    markUnsaved()
    outputs.update((a) => {
        members.forEach((id, index) => {
            if (!a[id]) return
            const group: BlendGroupMember = { groupId, index, members, config: clone(config), pattern: "none", styleId, previousStyle: a[id].style }
            a[id].blendGroup = group
            a[id].style = styleId
            // the old single-output fade would apply on top of the real blend
            delete a[id].blending
        })
        return a
    })

    return groupId
}

export function removeBlendGroup(groupId: string) {
    let styleId = ""
    markUnsaved()
    outputs.update((a) => {
        Object.values(a).forEach((output) => {
            const group = blendGroupOf(output)
            if (group?.groupId !== groupId) return
            styleId = group.styleId || styleId
            if (output.style === group.styleId) {
                if (group.previousStyle) output.style = group.previousStyle
                else delete output.style
            }
            delete output.blendGroup
        })
        return a
    })

    // the group's own style goes with it, unless something else started using it
    if (!styleId) return
    const stillUsed = Object.values(get(outputs)).some((o) => o.style === styleId)
    if (stillUsed) return
    markUnsaved()
    styles.update((a) => {
        delete a[styleId]
        return a
    })
}

export function setBlendConfig(groupId: string, change: Partial<BlendGroupConfig>) {
    updateGroup(groupId, (group) => {
        const c = group.config
        // groups made before the used area existed: the display is what the projector size was
        const display = { displayWidth: c.displayWidth || c.projectorWidth, displayHeight: c.displayHeight || c.projectorHeight }
        group.config = normalizeBlendGroup({ ...c, ...display, ...change })
    })
}

export function setBlendOverlap(groupId: string, seam: number, value: number) {
    updateGroup(groupId, (group) => {
        const overlaps = [...group.config.overlaps]
        overlaps[seam] = value
        group.config = normalizeBlendGroup({ ...group.config, overlaps })
    })
}

export function setBlendAdjust(groupId: string, index: number, change: Partial<BlendProjectorAdjust>) {
    updateGroup(groupId, (group) => {
        const adjust = [...(group.config.adjust || [])]
        adjust[index] = { ...(adjust[index] || {}), ...change }
        group.config = normalizeBlendGroup({ ...group.config, adjust })
    })
}

export function setBlendPattern(groupId: string, pattern: BlendPattern) {
    updateGroup(groupId, (group) => {
        group.pattern = pattern
    })
}

// writes the same change to every member, then keeps the group's style at the canvas size
function updateGroup(groupId: string, change: (group: BlendGroupMember) => void) {
    let config: BlendGroupConfig | null = null
    let before = null as BlendGroupConfig | null
    let styleId = ""
    markUnsaved()
    outputs.update((a) => {
        Object.values(a).forEach((output) => {
            const group = blendGroupOf(output)
            if (group?.groupId !== groupId) return
            if (!before) before = clone(group.config)
            change(group)
            config = group.config
            styleId = group.styleId || ""
        })
        return a
    })
    if (config && styleId) fitCanvasStyle(styleId, config, before)
}

function createCanvasStyle(baseStyleId: string | undefined, config: BlendGroupConfig): string {
    const id = uid()
    const size = canvasSize(config)
    markUnsaved()
    styles.update((a) => {
        const base = baseStyleId && a[baseStyleId] ? clone(a[baseStyleId]) : { name: "" }
        a[id] = { ...base, name: `Edge blend ${size.width}×${size.height}`, aspectRatio: { width: size.width, height: size.height } }
        return a
    })
    return id
}

// the style follows the wall's size only while it still has the size the app gave it: a proportion the
// operator chose in Settings › Styles (e.g. 100:15 to fit the screen) is kept
function fitCanvasStyle(styleId: string, config: BlendGroupConfig, before: BlendGroupConfig | null = null) {
    const size = canvasSize(config)
    const current = get(styles)[styleId]
    if (!current) return
    const ratio = current.aspectRatio
    if (ratio?.width === size.width && ratio?.height === size.height) return
    if (before && ratio?.width && ratio?.height) {
        const old = canvasSize(normalizeBlendGroup(before))
        const sameShape = Math.abs(ratio.width / ratio.height - old.width / old.height) < 0.001
        if (!sameShape) return
    }
    markUnsaved()
    styles.update((a) => {
        if (!a[styleId]) return a
        a[styleId].aspectRatio = { ...(a[styleId].aspectRatio || {}), width: size.width, height: size.height, outputResolutionAsRatio: false }
        a[styleId].name = `Edge blend ${size.width}×${size.height}`
        return a
    })
}

// DISPLAYS (visual setup)

export interface DisplayInfo {
    id: number | string
    label?: string
    bounds: { x: number; y: number; width: number; height: number }
    scaleFactor?: number
}

/** puts one projector of the group on a Windows display, and keeps the group's projector size in step */
export function assignBlendDisplay(groupId: string, index: number, display: DisplayInfo) {
    const all = get(outputs)
    const member = Object.entries(all).find(([, o]) => blendGroupOf(o)?.groupId === groupId)?.[1]
    const outputId = blendGroupOf(member)?.members[index]
    if (!outputId || !all[outputId]) return

    const bounds = { x: display.bounds.x, y: display.bounds.y, width: display.bounds.width, height: display.bounds.height }
    markUnsaved()
    outputs.update((a) => {
        if (!a[outputId]) return a
        a[outputId].bounds = bounds
        a[outputId].screen = String(display.id)
        return a
    })
    setTimeout(() => {
        toggleOutputs([outputId], { state: true })
        send(OUTPUT, ["UPDATE_BOUNDS"], { id: outputId, ...get(outputs)[outputId] })
    }, 100)

    syncBlendSize(groupId, bounds.width, bounds.height)
}

/** the group's display size follows the real displays; the used area and overlaps keep their share of it */
export function syncBlendSize(groupId: string, width: number, height: number) {
    updateGroup(groupId, (group) => {
        const config = group.config
        const oldWidth = config.displayWidth || config.projectorWidth
        const oldHeight = config.displayHeight || config.projectorHeight
        if (oldWidth === width && oldHeight === height) return
        const rx = oldWidth ? width / oldWidth : 1
        const ry = oldHeight ? height / oldHeight : 1
        group.config = normalizeBlendGroup({
            ...config,
            displayWidth: width,
            displayHeight: height,
            projectorWidth: Math.round(config.projectorWidth * rx),
            projectorHeight: Math.round(config.projectorHeight * ry),
            overlaps: config.overlaps.map((o) => Math.round(o * rx)),
            adjust: (config.adjust || []).map((a) => ({ ...a, areaX: Math.round((a?.areaX || 0) * rx), areaY: Math.round((a?.areaY || 0) * ry) }))
        })
    })
}

// outputs and styles are not watched for unsaved changes (their live "out" state changes all the time),
// so without this the blend settings were lost when FreeShow was closed or updated
function markUnsaved() {
    saved.set(false)
}
