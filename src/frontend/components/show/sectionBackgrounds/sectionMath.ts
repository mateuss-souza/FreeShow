// Backgrounds that change through a song: one background per kind of section (verse, chorus, bridge…),
// with an optional different one for the last chorus (the big moment).
//
// The plan only writes FreeShow's normal per-slide backgrounds: the first slide of each section gets
// the background of its kind. A background stays on screen until another slide sets one, so sections
// without a background in the plan keep the one before them.
// Pure functions (tested in sectionMath.test.ts); sectionBackgrounds.ts applies the result through history.

import type { Media, Show, SlideData } from "../../../../types/Show"

export interface SectionPlan {
    /** group kind (see groupKind) -> media path; "" or missing = leave those sections alone */
    groups: { [kind: string]: string }
    /** a different background for the last chorus; "" = same as the other choruses */
    lastChorus?: string
}

export interface Section {
    /** index in layout.slides (parent slides only) */
    layoutIndex: number
    slideId: string
    kind: string
    /** the group's name as shown in FreeShow, e.g. "Refrão" */
    name: string
    /** the slide starts a new section (the one before it was another kind) */
    starts: boolean
    lastChorus: boolean
}

const CHORUS = /^(chorus|refr[aã]o|coro|estribillo|refrain)\b/i

/** one key per kind of section: the global group if the slide has one, otherwise its name without the number */
export function groupKind(slide: { group?: string | null; globalGroup?: string } | undefined): string {
    if (!slide) return ""
    if (slide.globalGroup) return slide.globalGroup.toLowerCase()
    return (slide.group || "")
        .replace(/\s*\d+\s*$/, "")
        .trim()
        .toLowerCase()
}

export function isChorus(kind: string, name = "") {
    return kind === "chorus" || CHORUS.test(kind) || CHORUS.test(name)
}

/** the sections of a layout, in order; disabled slides are skipped */
export function getSections(show: Pick<Show, "slides" | "layouts">, layoutId: string): Section[] {
    const layoutSlides: SlideData[] = show.layouts?.[layoutId]?.slides || []
    const sections: Section[] = []
    let previousKind: string | null = null
    layoutSlides.forEach((ref, layoutIndex) => {
        if (!ref || ref.disabled) return
        const slide = show.slides?.[ref.id]
        if (!slide) return
        const kind = groupKind(slide)
        const name = (slide.group || "").replace(/\s*\d+\s*$/, "").trim() || kind
        sections.push({ layoutIndex, slideId: ref.id, kind, name, starts: kind !== previousKind, lastChorus: false })
        previousKind = kind
    })

    // the last run of choruses: its first slide is where the big background goes
    for (let i = sections.length - 1; i >= 0; i--) {
        if (!sections[i].starts || !isChorus(sections[i].kind, sections[i].name)) continue
        sections[i].lastChorus = true
        break
    }
    return sections
}

/** kinds in the order they first appear, with how many times each starts a section */
export function getKinds(sections: Section[]) {
    const kinds: { kind: string; name: string; count: number; chorus: boolean }[] = []
    sections.forEach((s) => {
        if (!s.starts) return
        const existing = kinds.find((k) => k.kind === s.kind)
        if (existing) existing.count++
        else kinds.push({ kind: s.kind, name: s.name, count: 1, chorus: isChorus(s.kind, s.name) })
    })
    return kinds
}

const fileName = (path: string) => path.split(/[\\/]/).pop() || path

/**
 * The show's layout slides and media with the plan applied.
 * Only kinds that have a background in the plan are touched: their old backgrounds are removed and
 * the first slide of each of their sections gets the new one. Media already in the show is reused.
 */
export function applyPlan(show: Pick<Show, "slides" | "layouts" | "media">, layoutId: string, plan: SectionPlan, newId: () => string) {
    const sections = getSections(show, layoutId)
    const layoutSlides: SlideData[] = JSON.parse(JSON.stringify(show.layouts?.[layoutId]?.slides || []))
    const media: { [key: string]: Media } = JSON.parse(JSON.stringify(show.media || {}))

    const mediaIdFor = (path: string) => {
        const existing = Object.entries(media).find(([, m]) => m?.path === path)
        if (existing) return existing[0]
        const id = newId()
        media[id] = { path, name: fileName(path), loop: true, muted: true }
        return id
    }

    const planned = (kind: string) => !!plan.groups[kind]
    const lastChorusPath = plan.lastChorus || ""

    let changed = 0
    sections.forEach((s) => {
        const ref = layoutSlides[s.layoutIndex]
        const usesLast = s.lastChorus && !!lastChorusPath
        if (!planned(s.kind) && !usesLast) return

        const path = usesLast ? lastChorusPath : s.starts ? plan.groups[s.kind] : ""
        if (path) {
            ref.background = mediaIdFor(path)
            changed++
        } else if (ref.background) {
            delete ref.background
            changed++
        }
    })

    return { layoutSlides, media, changed, sections }
}
