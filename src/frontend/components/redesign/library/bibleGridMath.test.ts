import { describe, expect, it } from "vitest"
import { bibleKey, groupVerses, slideOfVerse, stepIndex, thumbLook, thumbWidth, THUMB_MAX, THUMB_MIN } from "./bibleGridMath"

describe("bible grid helpers", () => {
    it("puts one verse on each slide by default", () => {
        expect(groupVerses([1, 2, 3], 1)).toEqual([[1], [2], [3]])
        expect(groupVerses([3, 1, 2, 2], 1)).toEqual([[1], [2], [3]])
        expect(groupVerses([], 1)).toEqual([])
    })
    it("groups verses per slide in order", () => {
        expect(groupVerses([1, 2, 3, 4, 5], 2)).toEqual([[1, 2], [3, 4], [5]])
        expect(groupVerses([5, 1, 3], 3)).toEqual([[1, 3, 5]])
        expect(groupVerses([1, 2], 0)).toEqual([[1], [2]])
    })
    it("steps through the passage and stops at the ends", () => {
        expect(stepIndex(0, 3, true)).toBe(1)
        expect(stepIndex(2, 3, true)).toBeNull()
        expect(stepIndex(0, 3, false)).toBeNull()
        expect(stepIndex(2, 3, false)).toBe(1)
        expect(stepIndex(0, 0, true)).toBeNull()
    })
    it("reads the advance keys and leaves shortcuts alone", () => {
        expect(bibleKey({ key: "ArrowRight" })).toBe("next")
        expect(bibleKey({ key: " " })).toBe("next")
        expect(bibleKey({ key: "PageDown" })).toBe("next")
        expect(bibleKey({ key: "ArrowLeft" })).toBe("previous")
        expect(bibleKey({ key: "PageUp" })).toBe("previous")
        expect(bibleKey({ key: "ArrowRight", ctrlKey: true })).toBeNull()
        expect(bibleKey({ key: "a" })).toBeNull()
    })
    it("sizes thumbnails from the slider", () => {
        expect(thumbWidth(0)).toBe(THUMB_MIN)
        expect(thumbWidth(100)).toBe(THUMB_MAX)
        expect(thumbWidth(200)).toBe(THUMB_MAX)
        expect(thumbWidth(-5)).toBe(THUMB_MIN)
    })
    it("finds the slide of a verse", () => {
        expect(slideOfVerse([[1, 2], [3]], 3)).toBe(1)
        expect(slideOfVerse([[1]], 9)).toBe(-1)
    })
    it("draws the slide on normal screens and a text card on the wide wall", () => {
        expect(thumbLook(1920, 1080)).toEqual({ mode: "slide", ratio: 1920 / 1080 })
        expect(thumbLook(1440, 1080).mode).toBe("slide")
        expect(thumbLook(4937, 1080)).toEqual({ mode: "text", ratio: 16 / 9 })
        expect(thumbLook(1920, 420).mode).toBe("text")
        expect(thumbLook(0, 0)).toEqual({ mode: "slide", ratio: 16 / 9 })
    })
})
