// Redesign › Library: the drawer of the new interface (Músicas, Bíblia, Mídia, Áudio, Sobreposições).
// Follows the "Biblioteca" boards of the design canvas. It replaces the classic drawer under the new shell.
import { writable } from "svelte/store"

export type LibraryTab = "songs" | "bible" | "media" | "audio" | "overlays"
export const LIBRARY_TABS: LibraryTab[] = ["songs", "bible", "media", "audio", "overlays"]

function persisted<T>(key: string, initial: T) {
    let start = initial
    try {
        const saved = localStorage.getItem(key)
        if (saved !== null) start = JSON.parse(saved)
    } catch {
        // no storage: start with the default
    }
    const store = writable<T>(start)
    store.subscribe((value) => {
        try {
            localStorage.setItem(key, JSON.stringify(value))
        } catch {
            // ignore
        }
    })
    return store
}

export const libraryOpen = persisted<boolean>("fork.library.open", true)
export const libraryTab = persisted<LibraryTab>("fork.library.tab", "songs")
export const libraryHeight = persisted<number>("fork.library.height", 420)
export const LIBRARY_MIN = 220
export const LIBRARY_CLOSED = 0

/** "há 2 dias" style, from a timestamp */
export function relativeDay(ms: number | null | undefined, t: (key: string) => string) {
    if (!ms) return t("never")
    const days = Math.floor((Date.now() - ms) / 86400000)
    if (days <= 0) return t("today")
    if (days === 1) return t("yesterday")
    if (days < 7) return t("days_ago").replace("{}", String(days))
    const weeks = Math.floor(days / 7)
    if (weeks < 5) return t("weeks_ago").replace("{}", String(weeks))
    return new Date(ms).toLocaleDateString(undefined, { day: "2-digit", month: "short" })
}

/** contiguous verse ranges as text: [1,2,3,5] -> "1–3, 5" */
export function verseRanges(verses: number[]) {
    const sorted = [...new Set(verses)].sort((a, b) => a - b)
    const parts: string[] = []
    let start = sorted[0]
    let prev = sorted[0]
    for (let i = 1; i <= sorted.length; i++) {
        const v = sorted[i]
        if (v === prev + 1) {
            prev = v
            continue
        }
        if (start !== undefined) parts.push(start === prev ? String(start) : `${start}–${prev}`)
        start = v
        prev = v
    }
    return parts.join(", ")
}

/** selecting verses: a click toggles one; shift selects the range from the last one */
export function toggleVerse(selected: number[], verse: number, range: boolean, last: number | null) {
    if (range && last !== null) {
        const [a, b] = last < verse ? [last, verse] : [verse, last]
        const add = Array.from({ length: b - a + 1 }, (_, i) => a + i)
        return [...new Set([...selected, ...add])].sort((x, y) => x - y)
    }
    return selected.includes(verse) ? selected.filter((v) => v !== verse) : [...selected, verse].sort((x, y) => x - y)
}

// "João 3:16", "Jo 3.16-18", "Sl 23 1-6", "Sl 23" → chapter and verses (empty verses = whole chapter)
export function parseChapterVerses(text: string): { chapter: number; verses: number[] } | null {
    const m = text.trim().match(/(\d+)\s*(?:[:.,]\s*|\s+)(\d+)(?:\s*-\s*(\d+))?\s*$/)
    if (m && /\D/.test(text.trim().slice(0, m.index || 0)) && (m.index || 0) > 0) {
        const chapter = Number(m[1])
        const start = Number(m[2])
        const end = m[3] ? Number(m[3]) : start
        if (chapter > 0 && start > 0 && end >= start) return { chapter, verses: Array.from({ length: end - start + 1 }, (_, i) => start + i) }
    }
    const c = text.trim().match(/\D\s*(\d+)\s*$/)
    if (c) return { chapter: Number(c[1]), verses: [] }
    return null
}
