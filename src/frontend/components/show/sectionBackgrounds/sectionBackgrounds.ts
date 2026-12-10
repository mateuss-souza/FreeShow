// Saves a song's section-background plan and writes it into the layout's slides, as one undoable step.
import { get } from "svelte/store"
import { uid } from "uid"
import { showsCache } from "../../../stores"
import { clone } from "../../helpers/array"
import { history } from "../../helpers/history"
import { applyPlan, type SectionPlan } from "./sectionMath"

export function setSectionPlan(showId: string, layoutId: string, plan: SectionPlan) {
    const show = get(showsCache)[showId]
    if (!show?.layouts?.[layoutId]) return

    const result = applyPlan(show, layoutId, plan, () => uid(5))
    const next = clone(show)
    next.layouts[layoutId].slides = result.layoutSlides
    next.media = result.media
    next.sectionBackgrounds = { ...(next.sectionBackgrounds || {}), [layoutId]: plan }

    // the whole show in one history entry: Ctrl+Z brings back the backgrounds and the plan together
    history({ id: "UPDATE", newData: { data: next }, oldData: { id: showId }, location: { page: "show", id: "show_key" } })
}
