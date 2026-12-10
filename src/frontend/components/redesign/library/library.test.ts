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
