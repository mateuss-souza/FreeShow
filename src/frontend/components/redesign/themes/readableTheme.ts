// "Duas linhas com faixa": the church's ProPresenter look in FreeShow terms.
// A slide template (white text on a black bar that hugs each line, near the bottom) plus the output
// style set to show two lines at a time. Both are normal FreeShow data: the template can be changed
// in the classic editor (Templates), the style in Settings › Styles.
import { get } from "svelte/store"
import type { Template } from "../../../../types/Show"
import { outputs, styles, templates } from "../../../stores"
import { translateText } from "../../../utils/language"
import { WALL_TEMPLATE_ID, wallStyleIds } from "../../output/blend/wallTemplate"

export const READABLE_TEMPLATE_ID = "fork_two_lines_bar"

export function readableTemplate(): Template {
    return {
        name: translateText("redesign.theme_two_lines") || "Two lines with bar",
        color: "#f5b544",
        category: "song",
        items: [
            {
                type: "text",
                style: "top: 700px;left: 60px;width: 1800px;height: 340px;",
                // text sits at the bottom of the box
                align: "align-items: flex-end;",
                lines: [
                    {
                        align: "text-align: center;",
                        text: [
                            {
                                value: "",
                                // the bar follows each line (box-decoration-break), like ProPresenter's text background
                                style: "font-size: 80px;font-weight: 600;color: #FFFFFF;line-height: 1.5;background-color: rgba(0, 0, 0, 0.85);padding: 2px 28px;border-radius: 8px;box-decoration-break: clone;-webkit-box-decoration-break: clone;"
                            }
                        ]
                    }
                ]
            } as any
        ]
    }
}

/** the styles used by the screens (not stage outputs) */
export function screenStyleIds() {
    const ids = Object.values(get(outputs))
        .filter((o) => o && !o.stageOutput && o.enabled)
        .map((o) => o.style || "default")
    return [...new Set(ids)]
}

export function isReadableApplied() {
    const all = get(styles)
    const ids = screenStyleIds()
    return ids.length > 0 && ids.every((id) => all[id]?.template === READABLE_TEMPLATE_ID && all[id]?.lines === 2)
}

/** creates the template (if missing) and puts it, with two lines per slide, on the screens' styles */
export function applyReadableTheme() {
    if (!get(templates)[READABLE_TEMPLATE_ID]) {
        templates.update((a) => {
            a[READABLE_TEMPLATE_ID] = readableTemplate()
            return a
        })
    }
    const ids = screenStyleIds()
    styles.update((a) => {
        ids.forEach((id) => {
            if (!a[id]) a[id] = { name: translateText("example.default") || "Default" } as any
            a[id].template = READABLE_TEMPLATE_ID
            a[id].lines = 2
        })
        return a
    })
    return ids.length
}

/** back to whole slides with the template they had before (none) */
export function removeReadableTheme() {
    const walls = wallStyleIds()
    styles.update((a) => {
        screenStyleIds().forEach((id) => {
            if (!a[id]) return
            // a wall goes back to its own text box template
            if (a[id].template === READABLE_TEMPLATE_ID) {
                if (walls.includes(id)) a[id].template = WALL_TEMPLATE_ID
                else delete a[id].template
            }
            delete a[id].lines
        })
        return a
    })
}
