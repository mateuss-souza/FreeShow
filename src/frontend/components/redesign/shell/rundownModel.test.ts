import { describe, expect, it } from "vitest"
import { arrangement, buildTree, chipAt, clock, kindOf, nextIndex, shortLabel, slideCards, slideText, sortServices } from "./rundownModel"

const line = (t: string) => ({ text: [{ value: t }] })
const slide = (group: string | null, ...lines: string[]) => ({ group, items: [{ lines: lines.map(line) }] })

describe("kindOf", () => {
    it("tells songs, scripture and media apart", () => {
        expect(kindOf({ id: "a" })).toBe("song")
        expect(kindOf({ id: "a" }, { reference: { type: "scripture" } })).toBe("scripture")
        expect(kindOf({ id: "a", type: "video" })).toBe("media")
        expect(kindOf({ id: "a", type: "section" })).toBe("section")
        expect(kindOf(null)).toBe("other")
    })
})

describe("slides", () => {
    const show = {
        slides: {
            v: { ...slide("Verso 1", "Na beira do caminho", "", "Tua voz me alcançou"), children: ["v2"] },
            v2: slide(null, "segunda parte"),
            c: slide("Refrão", "Teu amor corre como um rio")
        }
    }
    const ref = [
        { id: "v", type: "parent" },
        { id: "v2", type: "child", parent: { id: "v", index: 0 } },
        { id: "c", type: "parent" },
        { id: "c", type: "parent", data: { disabled: true } },
        { id: "c", type: "parent" }
    ]
    const cards = slideCards(show, ref)

    it("reads the text without empty lines", () => {
        expect(slideText(show.slides.v)).toBe("Na beira do caminho\nTua voz me alcançou")
    })
    it("gives child slides their parent's group", () => {
        expect(cards.map((c) => c.group)).toEqual(["Verso 1", "Verso 1", "Refrão", "Refrão", "Refrão"])
    })
    it("starts a section at every parent slide", () => {
        const chips = arrangement(cards, ref)
        expect(chips.map((c) => [c.label, c.start, c.end])).toEqual([
            ["V1", 0, 1],
            ["R", 2, 2],
            ["R", 3, 3],
            ["R", 4, 4]
        ])
        expect(chipAt(chips, 1)).toBe(0)
        expect(chipAt(chips, null)).toBe(-1)
    })
    it("without a ref, a change of group starts a section", () => {
        expect(arrangement(cards).map((c) => c.label)).toEqual(["V1", "R"])
    })
    it("skips disabled slides for next", () => {
        expect(nextIndex(cards, 2)).toBe(4)
        expect(nextIndex(cards, 4)).toBe(-1)
        expect(nextIndex(cards, null)).toBe(0)
    })
})

describe("labels and lists", () => {
    it("shortens section names", () => {
        expect(shortLabel("Verso 2")).toBe("V2")
        expect(shortLabel("Refrão")).toBe("R")
        expect(shortLabel("Pre-Chorus")).toBe("PC")
        expect(shortLabel("")).toBe("•")
    })
    it("sorts services by last use and drops deleted ones", () => {
        const list = sortServices([
            { id: "a", used: 1 },
            { id: "b", used: 5 },
            { id: "c", used: 9, deleted: true }
        ] as any)
        expect(list.map((p) => p.id)).toEqual(["b", "a"])
    })
    it("builds the folder tree, opening only open folders", () => {
        const folders = { f: { name: "Eventos", parent: "/" }, g: { name: "Conferência", parent: "f" } }
        const services = { s1: { name: "Culto", parent: "/", shows: [1, 2] }, s2: { name: "Sexta", parent: "g" } }
        expect(buildTree(folders, services, new Set()).map((n) => n.name)).toEqual(["Eventos", "Culto"])
        const open = buildTree(folders, services, new Set(["f", "g"]))
        expect(open.map((n) => [n.name, n.depth])).toEqual([
            ["Eventos", 0],
            ["Conferência", 1],
            ["Sexta", 2],
            ["Culto", 0]
        ])
    })
    it("formats a running clock", () => {
        expect(clock(42 * 60000 + 10000)).toBe("42:10")
        expect(clock(3600000 + 5000)).toBe("1:00:05")
    })
})
