// Library › Bíblia as a grid of slides (like ProPresenter): which passage is on screen, and the keys
// that move through it. Clicking a slide puts its verses on the screens with FreeShow's own scripture
// engine (`playScripture`, the "temp" output slide). While one of them is on screen, → ↓ space PageDown
// show the next slide and ← ↑ PageUp the previous one, instead of advancing the open song.
import { get, writable } from "svelte/store"
import { activeEdit, activePopup, activeScripture, drawerTabsData, outLocked, popupData } from "../../../stores"
import { playScripture } from "../../drawer/bible/scripture"
import { getFirstActiveOutput } from "../../helpers/output"
import { newInterface } from "../interface"
import { bibleKey, stepIndex } from "./bibleGridMath"

export type BiblePassage = { bibleId: string; book: number; chapter: number; groups: number[][] }
export const bibleLive = writable<(BiblePassage & { index: number }) | null>(null)

/** the engine reads the selection from these stores */
export function selectVerses(bibleId: string, book: number, chapter: number, verses: number[]) {
    if (!bibleId || !verses.length) return false
    if (get(drawerTabsData).scripture?.activeSubTab !== bibleId) {
        drawerTabsData.update((a) => ({ ...a, scripture: { ...(a.scripture || {}), enabled: a.scripture?.enabled ?? true, activeSubTab: bibleId } }))
    }
    activeScripture.set({ id: bibleId, reference: { book, chapters: [chapter], verses: [verses.map(String)] } } as any)
    return true
}

export function bibleIsOnScreen() {
    return getFirstActiveOutput()?.out?.slide?.id === "temp"
}

/** puts one slide of the passage on the screens */
export async function showBibleSlide(passage: BiblePassage, index: number) {
    if (get(outLocked)) return
    const group = passage.groups[index]
    if (!group?.length) return
    if (!selectVerses(passage.bibleId, passage.book, passage.chapter, group)) return
    bibleLive.set({ ...passage, index })
    await playScripture()
}

function isTyping(target: EventTarget | null) {
    const el = target as HTMLElement | null
    if (!el?.closest) return false
    return !!el.closest("input, textarea, select, [contenteditable=''], [contenteditable='true'], .edit")
}

function onKey(e: KeyboardEvent) {
    const live = get(bibleLive)
    if (!live || !get(newInterface)) return
    const dir = bibleKey(e)
    if (!dir || isTyping(e.target)) return
    if (get(activeEdit)?.items?.length) return
    // the operator moved on (a song, a clear): the keys go back to normal
    if (!bibleIsOnScreen()) {
        bibleLive.set(null)
        return
    }
    // runs before FreeShow's own shortcuts (capture), so the open song doesn't advance too
    e.preventDefault()
    e.stopImmediatePropagation()
    const next = stepIndex(live.index, live.groups.length, dir === "next")
    if (next === null) return
    showBibleSlide(live, next)
}

let installed = false
export function installBibleKeys() {
    if (installed || typeof window === "undefined") return
    installed = true
    window.addEventListener("keydown", onKey, true)
}

/** FreeShow's "Importar bíblia" popup, opened straight on the online list (API.Bible & YouVersion);
 *  its back button still leads to importing a Bible file */
export function addOnlineBible() {
    popupData.set({ importType: "api" })
    activePopup.set("import_scripture")
}
