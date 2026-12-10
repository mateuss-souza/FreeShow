// The text box of a blended wall.
//
// Songs are laid out for a 16:9 screen, and songs imported from ProPresenter keep the text box
// positions of the ProPresenter slide. On the wide canvas of a wall that puts the text low and off
// centre. The wall's style therefore gets a template in "item" mode: it only moves every slide's text
// box to one place (centred, with a margin) and keeps the song's own font, colour and size.
// Because the style then has a template, the text size is measured on the wall itself instead of
// reusing the size measured on a 16:9 slide.
//
// Applied once per wall style (marked with `wallTemplateApplied`), so a template the operator chooses
// for that style afterwards is kept.

import { get } from "svelte/store"
import type { Template } from "../../../../types/Show"
import { loaded, outputs, styles, templates } from "../../../stores"
import { translateText } from "../../../utils/language"
import { blendGroupOf } from "./blendGroups"

export const WALL_TEMPLATE_ID = "fork_wall_text"

export function wallTemplate(): Template {
    return {
        name: translateText("redesign.wall_template") || "Wall text",
        color: "#f5b544",
        category: "song",
        settings: { mode: "item" } as any,
        items: [
            {
                type: "text",
                // in FreeShow's 1920×1080 units; mapped to the wall's shape, so this is a 3% margin all round
                style: "top: 32px;left: 58px;width: 1804px;height: 1016px;",
                align: "align-items: center;",
                lines: [{ align: "text-align: center;", text: [{ value: "", style: "" }] }]
            } as any
        ]
    }
}

/** the style ids used by wall outputs */
export function wallStyleIds(all = get(outputs)) {
    const ids = Object.values(all)
        .map((o) => blendGroupOf(o)?.styleId || "")
        .filter(Boolean)
    return [...new Set(ids)]
}

/** creates the template if a style points at it, and gives each wall style the template once */
export function ensureWallTemplates() {
    const ids = wallStyleIds()
    if (!ids.length) return

    const allStyles = get(styles)
    const needsTemplate = ids.filter((id) => allStyles[id] && !(allStyles[id] as any).wallTemplateApplied)
    const usesTemplate = ids.some((id) => allStyles[id]?.template === WALL_TEMPLATE_ID)

    if ((needsTemplate.length || usesTemplate) && !get(templates)[WALL_TEMPLATE_ID]) {
        templates.update((a) => {
            a[WALL_TEMPLATE_ID] = wallTemplate()
            return a
        })
    }

    if (!needsTemplate.length) return
    styles.update((a) => {
        needsTemplate.forEach((id) => {
            if (!a[id]) return
            // a template the operator already picked for the wall stays
            if (!a[id].template) a[id].template = WALL_TEMPLATE_ID
            ;(a[id] as any).wallTemplateApplied = true
        })
        return a
    })
}

// templates, styles and outputs arrive separately at startup, so check whenever one of them changes
let watching = false
export function watchWallTemplates() {
    if (watching) return
    watching = true
    let timer: ReturnType<typeof setTimeout> | null = null
    const check = () => {
        if (!get(loaded)) return
        if (timer) clearTimeout(timer)
        timer = setTimeout(ensureWallTemplates, 500)
    }
    loaded.subscribe(check)
    outputs.subscribe(check)
    templates.subscribe(check)
}
