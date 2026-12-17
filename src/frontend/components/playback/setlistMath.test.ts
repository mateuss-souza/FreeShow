import { describe, expect, it } from "vitest"
import { nextPlayable, pickRecording, startIndex } from "./setlistMath"

describe("pickRecording", () => {
    const syncs = {
        old: { updated: 1, events: [1] },
        recent: { updated: 5, events: [1, 2] },
        empty: { updated: 9, events: [] }
    }

    it("uses the recording picked for the item", () => {
        expect(pickRecording("old", syncs)).toBe("old")
    })

    it("falls back to the most recent recording with slide changes", () => {
        expect(pickRecording(undefined, syncs)).toBe("recent")
        expect(pickRecording("gone", syncs)).toBe("recent")
        expect(pickRecording("empty", syncs)).toBe("recent")
    })

    it("is null without usable recordings", () => {
        expect(pickRecording(undefined, undefined)).toBeNull()
        expect(pickRecording(undefined, { empty: { events: [] } })).toBeNull()
    })
})

describe("nextPlayable", () => {
    const playable = [false, true, false, true]

    it("finds the next playable item, inclusive", () => {
        expect(nextPlayable(playable, 0)).toBe(1)
        expect(nextPlayable(playable, 1)).toBe(1)
        expect(nextPlayable(playable, 2)).toBe(3)
        expect(nextPlayable(playable, 4)).toBe(-1)
    })

    it("walks backwards", () => {
        expect(nextPlayable(playable, 2, -1)).toBe(1)
        expect(nextPlayable(playable, 0, -1)).toBe(-1)
        expect(nextPlayable(playable, -1, -1)).toBe(-1)
    })
})

describe("startIndex", () => {
    it("starts at the open item when it has a recording", () => {
        expect(startIndex([true, true], 1)).toBe(1)
    })
    it("otherwise starts at the first playable item", () => {
        expect(startIndex([false, true, true], 0)).toBe(1)
        expect(startIndex([false, true], -1)).toBe(1)
        expect(startIndex([false, false], -1)).toBe(-1)
    })
})
