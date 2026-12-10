import { uid } from "uid"
import type { StageItem, StageLayout } from "../../../types/Stage"
import { translateText } from "../../utils/language"
import { history } from "../helpers/history"

// A ready stage screen for the pastor and the band (1920 × 1080):
// current slide and next slide on the left, timer, clock and the slide notes on the right.
// Created through history, so Ctrl+Z removes it.

const box = (left: number, top: number, width: number, height: number, extra = "") => `left: ${left}px;top: ${top}px;width: ${width}px;height: ${height}px;${extra}`

export function stageTemplateLayout(): StageLayout {
    const parts: [string, StageItem][] = [
        ["current", { type: "slide_text", slideOffset: 0, style: box(20, 20, 1220, 600, "font-size: 800px;"), align: "" }],
        ["next", { type: "slide_text", slideOffset: 1, style: box(20, 640, 1220, 420, "font-size: 800px;color: #a8adb7;"), align: "" }],
        // no timer id: shows the first timer that is running
        ["timer", { type: "timer", timer: {}, style: box(1260, 20, 640, 240, "font-size: 160px;font-weight: bold;"), align: "" }],
        ["clock", { type: "clock", clock: { seconds: false }, style: box(1260, 280, 640, 120, "font-size: 80px;color: #a8adb7;"), align: "" }],
        ["notes", { type: "slide_notes", slideOffset: 0, style: box(1260, 420, 640, 640, "font-size: 50px;"), align: "" }]
    ]
    // random ids: some older stage code looks for words like "notes" or "slide" inside the id
    const ids = parts.map(() => uid(5))
    const items: { [key: string]: StageItem } = {}
    parts.forEach(([, item], i) => (items[ids[i]] = item))

    return {
        name: translateText("stage.template_name") || "Pastor stage",
        disabled: false,
        password: "",
        settings: { background: false, color: "#000000", labels: true, showLabelIfEmptySlide: true },
        items,
        itemOrder: ids
    }
}

export function addStageTemplate() {
    history({ id: "UPDATE", newData: { data: stageTemplateLayout() }, location: { page: "stage", id: "stage" } })
}
