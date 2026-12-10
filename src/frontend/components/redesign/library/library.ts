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

// Portuguese book names and the usual Brazilian abbreviations, in Bible order (1 = Gênesis … 66 = Apocalipse).
// Lets "Salmos 91", "Sl 91", "1 Co 13" or "João 3:16" work on any Bible, whatever its book names.
const PT_BOOKS: [string, string[]][] = [
    ["Gênesis", ["gn", "gen"]], ["Êxodo", ["êx", "ex"]], ["Levítico", ["lv", "lev"]], ["Números", ["nm", "num"]], ["Deuteronômio", ["dt", "deut"]],
    ["Josué", ["js", "jos"]], ["Juízes", ["jz", "juiz"]], ["Rute", ["rt"]], ["1 Samuel", ["1sm", "1sam"]], ["2 Samuel", ["2sm", "2sam"]],
    ["1 Reis", ["1rs"]], ["2 Reis", ["2rs"]], ["1 Crônicas", ["1cr", "1cron"]], ["2 Crônicas", ["2cr", "2cron"]], ["Esdras", ["ed", "esd"]],
    ["Neemias", ["ne", "nee"]], ["Ester", ["et", "est"]], ["Jó", ["jó"]], ["Salmos", ["sl", "sal", "salmo"]], ["Provérbios", ["pv", "prov"]],
    ["Eclesiastes", ["ec", "ecl"]], ["Cânticos", ["ct", "cant", "cantares", "cântico dos cânticos"]], ["Isaías", ["is", "isa"]], ["Jeremias", ["jr", "jer"]], ["Lamentações", ["lm", "lam"]],
    ["Ezequiel", ["ez", "eze"]], ["Daniel", ["dn", "dan"]], ["Oseias", ["os", "oséias"]], ["Joel", ["jl"]], ["Amós", ["am"]],
    ["Obadias", ["ob", "obd"]], ["Jonas", ["jn"]], ["Miqueias", ["mq", "miquéias"]], ["Naum", ["na"]], ["Habacuque", ["hc", "hab"]],
    ["Sofonias", ["sf", "sof"]], ["Ageu", ["ag"]], ["Zacarias", ["zc", "zac"]], ["Malaquias", ["ml", "mal"]], ["Mateus", ["mt"]],
    ["Marcos", ["mc"]], ["Lucas", ["lc"]], ["João", ["jo", "joao"]], ["Atos", ["at"]], ["Romanos", ["rm", "rom"]],
    ["1 Coríntios", ["1co", "1cor"]], ["2 Coríntios", ["2co", "2cor"]], ["Gálatas", ["gl", "gal"]], ["Efésios", ["ef"]], ["Filipenses", ["fp", "fil"]],
    ["Colossenses", ["cl", "col"]], ["1 Tessalonicenses", ["1ts"]], ["2 Tessalonicenses", ["2ts"]], ["1 Timóteo", ["1tm"]], ["2 Timóteo", ["2tm"]],
    ["Tito", ["tt"]], ["Filemom", ["fm", "flm"]], ["Hebreus", ["hb", "heb"]], ["Tiago", ["tg"]], ["1 Pedro", ["1pe", "1pd"]],
    ["2 Pedro", ["2pe", "2pd"]], ["1 João", ["1jo"]], ["2 João", ["2jo"]], ["3 João", ["3jo"]], ["Judas", ["jd"]],
    ["Apocalipse", ["ap", "apoc"]]
]
const squash = (s: string) => s.toLowerCase().replace(/\./g, "").replace(/\s+/g, "")
const unaccent = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "")

/** the book number for a Portuguese name or abbreviation at the start of a reference, or 0 */
export function ptBookNumber(text: string): number {
    const m = text.trim().match(/^((?:[123]\s*)?[^\d\s:.,][^\d:,]*?)\s*(?:\d|$)/)
    if (!m) return 0
    const typed = squash(m[1])
    if (!typed) return 0
    // exact abbreviation or name, with accents (so "jó" is Jó and "jo" is João)
    for (let i = 0; i < PT_BOOKS.length; i++) {
        const [name, abbr] = PT_BOOKS[i]
        if (squash(name) === typed || abbr.some((a) => squash(a) === typed)) return i + 1
    }
    // same without accents
    const plain = unaccent(typed)
    for (let i = 0; i < PT_BOOKS.length; i++) {
        const [name, abbr] = PT_BOOKS[i]
        if (unaccent(squash(name)) === plain || abbr.some((a) => unaccent(squash(a)) === plain)) return i + 1
    }
    // a unique start of a full name ("sal" is ambiguous with nothing, "jo" is handled above)
    if (plain.length >= 3) {
        const hits = PT_BOOKS.map(([name], i) => [unaccent(squash(name)), i + 1] as [string, number]).filter(([n]) => n.startsWith(plain))
        if (hits.length === 1) return hits[0][1]
    }
    return 0
}
