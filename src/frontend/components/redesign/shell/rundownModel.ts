// Pure helpers for the new Prepare and Live screens (tested in rundownModel.test.ts).
// They read FreeShow's own data: projects are services, project items are the rundown,
// a show's layout reference is the order of its slides.

export type ItemKind = "song" | "scripture" | "media" | "section" | "overlay" | "pdf" | "other"

export interface RefLike {
    id: string
    type?: "parent" | "child" | string
    parent?: { id: string; index: number } | any
    data?: { disabled?: boolean } | any
}

export interface SlideCard {
    index: number
    text: string
    group: string
    color: string | null
    disabled: boolean
}

export interface ArrangementChip {
    label: string
    name: string
    /** flat slide index where this section starts */
    start: number
    /** flat index of its last slide */
    end: number
}

/** what kind of thing a project item is */
export function kindOf(item: { type?: string; id: string } | null | undefined, show?: { reference?: { type?: string } } | null): ItemKind {
    if (!item) return "other"
    const type = item.type || "show"
    if (type === "section") return "section"
    if (type === "overlay") return "overlay"
    if (type === "pdf" || type === "ppt") return "pdf"
    if (type === "video" || type === "image" || type === "audio" || type === "player") return "media"
    if (type === "show" || type === "show_placeholder") return show?.reference?.type === "scripture" ? "scripture" : "song"
    return "other"
}

/** two letters for the rundown badge */
export const KIND_BADGE: Record<ItemKind, string> = { song: "♪", scripture: "Bb", media: "▶", section: "§", overlay: "Ov", pdf: "Pdf", other: "•" }

function lineText(line: any) {
    return (line?.text || []).map((t: any) => t?.value || "").join("")
}

/** a slide's text, one line per line, without empty lines */
export function slideText(slide: any): string {
    return (slide?.items || [])
        .filter((item: any) => !item?.type || item.type === "text")
        .flatMap((item: any) => (item?.lines || []).map(lineText))
        .map((l: string) => l.trim())
        .filter(Boolean)
        .join("\n")
}

/** the slides of a show in play order, as cards (the group of a child slide is its parent's) */
export function slideCards(show: { slides?: { [id: string]: any } } | null | undefined, ref: RefLike[]): SlideCard[] {
    if (!show) return []
    return ref.map((r, index) => {
        const slide = show.slides?.[r.id]
        const parentSlide = r.type === "child" && r.parent ? show.slides?.[r.parent.id] : slide
        return {
            index,
            text: slideText(slide),
            group: (parentSlide?.group || "").trim(),
            color: parentSlide?.color || null,
            disabled: !!r.data?.disabled
        }
    })
}

/** short label for a section: "Verso 2" -> "V2", "Refrão" -> "R", "Pre-Chorus" -> "PC" */
export function shortLabel(name: string): string {
    const clean = name.trim()
    if (!clean) return "•"
    const number = clean.match(/(\d+)\s*$/)?.[1] || ""
    const words = clean
        .replace(/\d+\s*$/, "")
        .split(/[\s-]+/)
        .filter(Boolean)
    const letters = words
        .slice(0, 2)
        .map((w) => w[0].toUpperCase())
        .join("")
    return letters + number
}

/**
 * the song's sections in order, each with the slide range it covers.
 * A section starts at every parent slide (children carry their parent's group), so "chorus, chorus"
 * is two sections; without a ref, a change of group starts one.
 */
export function arrangement(cards: SlideCard[], ref?: RefLike[]): ArrangementChip[] {
    const chips: ArrangementChip[] = []
    cards.forEach((card, i) => {
        const last = chips[chips.length - 1]
        const startsHere = !last || (ref ? ref[i]?.type !== "child" : card.group !== cards[i - 1].group)
        if (startsHere) chips.push({ label: shortLabel(card.group), name: card.group, start: i, end: i })
        else last.end = i
    })
    return chips
}

/** which chip holds a slide index */
export function chipAt(chips: ArrangementChip[], index: number | null | undefined) {
    if (index === null || index === undefined) return -1
    return chips.findIndex((c) => index >= c.start && index <= c.end)
}

/** the next slide that is not disabled, or -1 */
export function nextIndex(cards: SlideCard[], index: number | null | undefined) {
    const from = index === null || index === undefined ? -1 : index
    for (let i = from + 1; i < cards.length; i++) if (!cards[i].disabled) return i
    return -1
}

/** services: newest use or change first */
export function sortServices<T extends { used?: number; modified?: number; created?: number; deleted?: boolean; archived?: boolean }>(list: (T & { id: string })[]) {
    return list.filter((p) => !p.deleted).sort((a, b) => (b.used || b.modified || b.created || 0) - (a.used || a.modified || a.created || 0))
}

/** folders as a tree, children sorted by name */
export interface TreeNode {
    id: string
    name: string
    kind: "folder" | "service"
    depth: number
    count?: number
}
export function buildTree(folders: { [id: string]: { name: string; parent: string; deleted?: boolean } }, services: { [id: string]: { name: string; parent: string; deleted?: boolean; archived?: boolean; shows?: any[] } }, open: Set<string>): TreeNode[] {
    const out: TreeNode[] = []
    const byName = (a: [string, { name: string }], b: [string, { name: string }]) => (a[1].name || "").localeCompare(b[1].name || "", undefined, { numeric: true })
    const walk = (parent: string, depth: number) => {
        Object.entries(folders)
            .filter(([, f]) => !f.deleted && (f.parent || "/") === parent)
            .sort(byName)
            .forEach(([id, f]) => {
                const count = Object.values(services).filter((s) => !s.deleted && s.parent === id).length
                out.push({ id, name: f.name, kind: "folder", depth, count })
                if (open.has(id)) walk(id, depth + 1)
            })
        Object.entries(services)
            .filter(([, s]) => !s.deleted && !s.archived && (s.parent || "/") === parent)
            .sort(byName)
            .forEach(([id, s]) => out.push({ id, name: s.name, kind: "service", depth, count: s.shows?.length || 0 }))
    }
    walk("/", 0)
    return out
}

/** "running 42:10" */
export function clock(ms: number) {
    const total = Math.max(0, Math.floor(ms / 1000))
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    const pad = (n: number) => String(n).padStart(2, "0")
    return h ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`
}
