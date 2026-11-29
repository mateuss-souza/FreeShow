// Fork fix: deleting an output removed it from the list but left its window open on the projector,
// frozen on its last frame, out of reach of "Clear all". Close the window of any output that disappears.

import { OUTPUT } from "../../../types/Channels"
import { outputs } from "../../stores"
import { send } from "../../utils/request"

let known: Set<string> | null = null

let started = false
/** call once from the main window, after the saved outputs are loaded */
export function closeDeletedOutputs() {
    if (started) return
    started = true
    outputs.subscribe((all) => {
        const ids = new Set(Object.keys(all || {}))
        // the first value is the saved list (windows not created yet): nothing to compare with
        if (known && ids.size) {
            known.forEach((id) => {
                if (!ids.has(id)) send(OUTPUT, ["REMOVE"], { id })
            })
        }
        known = ids
    })
}
