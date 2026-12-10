import { describe, expect, it } from "vitest"
import { applyPlan, getKinds, getSections, groupKind, isChorus } from "./sectionMath"

// V1 C V2 C B C C  (the last two choruses are one run)
function song(extra: any = {}) {
    const slides: any = {
        v1: { group: "Verso 1", globalGroup: "verse" },
        v2: { group: "Verso 2", globalGroup: "verse" },
        c: { group: "Refrão", globalGroup: "chorus" },
        b: { group: "Ponte", globalGroup: "bridge" }
    }
    const order = ["v1", "c", "v2", "c", "b", "c", "c"]
    return { slides, layouts: { L: { name: "", notes: "", slides: order.map((id) => ({ id })) } }, media: {}, ...extra } as any
}

let n = 0
const newId = () => "m" + ++n

describe("groupKind", () => {
    it("uses the global group, or the name without its number", () => {
        expect(groupKind({ group: "Verso 2", globalGroup: "verse" })).toBe("verse")
        expect(groupKind({ group: "Verso 2" })).toBe("verso")
        expect(groupKind({ group: "Refrão" })).toBe("refrão")
        expect(groupKind(undefined)).toBe("")
    })
    it("knows a chorus in Portuguese and English", () => {
        expect(isChorus("chorus")).toBe(true)
        expect(isChorus("refrão")).toBe(true)
        expect(isChorus("refrao")).toBe(true)
        expect(isChorus("x", "Coro")).toBe(true)
        expect(isChorus("verse", "Verso")).toBe(false)
    })
})

describe("getSections", () => {
    it("marks where sections start and the last chorus run", () => {
        const s = getSections(song(), "L")
        expect(s.map((x) => x.starts)).toEqual([true, true, true, true, true, true, false])
        expect(s.findIndex((x) => x.lastChorus)).toBe(5)
    })
    it("skips disabled slides", () => {
        const show = song()
        show.layouts.L.slides[5].disabled = true
        const s = getSections(show, "L")
        expect(s.length).toBe(6)
        // the last chorus is now the lone one at the end
        expect(s[s.length - 1].lastChorus).toBe(true)
        expect(s[s.length - 1].layoutIndex).toBe(6)
    })
    it("lists each kind once, in order", () => {
        const kinds = getKinds(getSections(song(), "L"))
        expect(kinds.map((k) => [k.kind, k.count, k.chorus])).toEqual([
            ["verse", 2, false],
            ["chorus", 3, true],
            ["bridge", 1, false]
        ])
    })
    it("has no last chorus in a song without one", () => {
        const show = song()
        show.layouts.L.slides = [{ id: "v1" }, { id: "b" }]
        expect(getSections(show, "L").some((x) => x.lastChorus)).toBe(false)
    })
})

describe("applyPlan", () => {
    it("puts a background on the first slide of each planned section", () => {
        const r = applyPlan(song(), "L", { groups: { verse: "/a.mp4", chorus: "/b.mp4" } }, newId)
        const bg = r.layoutSlides.map((s) => s.background || "")
        const a = Object.keys(r.media).find((k) => r.media[k].path === "/a.mp4")
        const b = Object.keys(r.media).find((k) => r.media[k].path === "/b.mp4")
        expect(bg).toEqual([a, b, a, b, "", b, ""])
    })
    it("gives the last chorus its own background", () => {
        const r = applyPlan(song(), "L", { groups: { chorus: "/b.mp4" }, lastChorus: "/big.mp4" }, newId)
        const big = Object.keys(r.media).find((k) => r.media[k].path === "/big.mp4")
        expect(r.layoutSlides[5].background).toBe(big)
        expect(r.layoutSlides[3].background).not.toBe(big)
    })
    it("works with only a last-chorus background", () => {
        const r = applyPlan(song(), "L", { groups: {}, lastChorus: "/big.mp4" }, newId)
        expect(r.layoutSlides.filter((s) => s.background).length).toBe(1)
        expect(r.layoutSlides[5].background).toBeTruthy()
    })
    it("leaves kinds without a plan alone, and clears stale backgrounds of planned kinds", () => {
        const show = song({ media: { old: { path: "/old.jpg" } } })
        show.layouts.L.slides[4].background = "old" // bridge, not planned
        show.layouts.L.slides[6].background = "old" // second chorus of the run, planned
        const r = applyPlan(show, "L", { groups: { chorus: "/b.mp4" } }, newId)
        expect(r.layoutSlides[4].background).toBe("old")
        expect(r.layoutSlides[6].background).toBeUndefined()
    })
    it("reuses media the show already has", () => {
        const show = song({ media: { keep: { path: "/a.mp4" } } })
        const r = applyPlan(show, "L", { groups: { verse: "/a.mp4" } }, newId)
        expect(r.layoutSlides[0].background).toBe("keep")
        expect(Object.keys(r.media)).toEqual(["keep"])
    })
    it("does not change the show it was given", () => {
        const show = song()
        applyPlan(show, "L", { groups: { verse: "/a.mp4" } }, newId)
        expect(show.layouts.L.slides[0].background).toBeUndefined()
        expect(show.media).toEqual({})
    })
})
