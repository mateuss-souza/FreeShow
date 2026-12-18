// Live actions of the new interface. They call FreeShow's own output functions, the same ones the
// classic slide grid and the API use, so transitions, slide actions and the stage screens behave the same.
import { get } from "svelte/store"
import { activeProject, activeShow, outputs, projects } from "../../../stores"
import { selectSlideByIndex } from "../../actions/apiHelper"
import { getActiveOutputs } from "../../helpers/output"

/** the slide on the first active output, or null */
export function liveSlide(all = get(outputs)) {
    const id = getActiveOutputs(all, true, true, true)[0]
    return (id && all[id]?.out?.slide) || null
}

export function liveOutputId(all = get(outputs)) {
    return getActiveOutputs(all, true, true, true)[0] || ""
}

/** opens a service item as the current one (shows its slides) without putting anything on screen */
export function openItem(projectId: string, index: number) {
    const item = get(projects)[projectId]?.shows?.[index]
    if (!item) return
    activeProject.set(projectId)
    activeShow.set({ ...item, index, type: item.type || "show" } as any)
}

export function showSlide(showId: string, index: number, layoutId?: string) {
    return selectSlideByIndex({ showId, index, layoutId })
}
