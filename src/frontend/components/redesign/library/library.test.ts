import { describe, expect, it } from "vitest"
import { relativeDay, toggleVerse, verseRanges } from "./library"

const t = (k: string) => ({ never: "nunca", today: "hoje", yesterday: "ontem", days_ago: "há {} dias", weeks_ago: "há {} semanas" })[k] || k

describe("library helpers", () => {
    it("writes verse ranges", () => {
        expect(verseRanges([1, 2, 3, 5])).toBe("1–3, 5")
        expect(verseRanges([7])).toBe("7")
        expect(verseRanges([3, 1, 2, 2])).toBe("1–3")
        expect(verseRanges([])).toBe("")
    })
    it("toggles and range-selects verses", () => {
        expect(toggleVerse([], 3, false, null)).toEqual([3])
        expect(toggleVerse([3], 3, false, 3)).toEqual([])
        expect(toggleVerse([2], 6, true, 2)).toEqual([2, 3, 4, 5, 6])
        expect(toggleVerse([8], 5, true, 8)).toEqual([5, 6, 7, 8])
    })
    it("says when a song was last used", () => {
        expect(relativeDay(null, t)).toBe("nunca")
        expect(relativeDay(Date.now(), t)).toBe("hoje")
        expect(relativeDay(Date.now() - 86400000 * 1.2, t)).toBe("ontem")
        expect(relativeDay(Date.now() - 86400000 * 3.5, t)).toBe("há 3 dias")
        expect(relativeDay(Date.now() - 86400000 * 15, t)).toBe("há 2 semanas")
    })
})

import { parseChapterVerses } from "./library"
describe("parseChapterVerses", () => {
    it("reads chapter and verses in the usual forms", () => {
        expect(parseChapterVerses("John 3:16")).toEqual({ chapter: 3, verses: [16] })
        expect(parseChapterVerses("João 3:16-18")).toEqual({ chapter: 3, verses: [16, 17, 18] })
        expect(parseChapterVerses("Sl 23 1-6")).toEqual({ chapter: 23, verses: [1, 2, 3, 4, 5, 6] })
        expect(parseChapterVerses("Jo 3.16")).toEqual({ chapter: 3, verses: [16] })
        expect(parseChapterVerses("1 Co 13:4")).toEqual({ chapter: 13, verses: [4] })
        expect(parseChapterVerses("Sl 23")).toEqual({ chapter: 23, verses: [] })
        expect(parseChapterVerses("John")).toBeNull()
    })
})

import { ptBookNumber } from "./library"
describe("ptBookNumber", () => {
    it("knows Portuguese names and abbreviations", () => {
        expect(ptBookNumber("Salmos 91")).toBe(19)
        expect(ptBookNumber("Sl 23 1-6")).toBe(19)
        expect(ptBookNumber("salmo 23")).toBe(19)
        expect(ptBookNumber("João 3:16")).toBe(43)
        expect(ptBookNumber("Jo 3:16")).toBe(43)
        expect(ptBookNumber("Jó 1")).toBe(18)
        expect(ptBookNumber("1 Co 13:4")).toBe(46)
        expect(ptBookNumber("1Jo 4:8")).toBe(62)
        expect(ptBookNumber("Gn 1")).toBe(1)
        expect(ptBookNumber("Apocalipse 21")).toBe(66)
        expect(ptBookNumber("Fil 4:13")).toBe(50)
        expect(ptBookNumber("Psalms 91")).toBe(0)
        expect(ptBookNumber("")).toBe(0)
    })
})
