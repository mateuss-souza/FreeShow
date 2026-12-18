// Library › Bíblia as a grid of slides (like ProPresenter): pure helpers, tested in bibleGridMath.test.ts.

/** the passage's verses in slides of `perSlide` verses, in reading order */
export function groupVerses(verses: number[], perSlide: number): number[][] {
    const size = Math.max(1, Math.floor(perSlide) || 1)
    const sorted = [...new Set(verses.filter((v) => Number.isFinite(v) && v > 0))].sort((a, b) => a - b)
    const groups: number[][] = []
    sorted.forEach((v, i) => {
        if (i % size === 0) groups.push([])
        groups[groups.length - 1].push(v)
    })
    return groups
}

/** the next or previous slide; null past either end (the screen stays on the last verse) */
export function stepIndex(index: number, length: number, next: boolean): number | null {
    if (length <= 0) return null
    const target = index + (next ? 1 : -1)
    if (target < 0 || target >= length) return null
    return target
}

export type BibleKey = "next" | "previous" | null

/** keys that move through the passage while a verse is on screen: the same ones that advance a song */
export function bibleKey(e: { key: string; ctrlKey?: boolean; metaKey?: boolean; altKey?: boolean }): BibleKey {
    if (e.ctrlKey || e.metaKey || e.altKey) return null
    if (e.key === "ArrowRight" || e.key === "ArrowDown" || e.key === "PageDown" || e.key === " ") return "next"
    if (e.key === "ArrowLeft" || e.key === "ArrowUp" || e.key === "PageUp") return "previous"
    return null
}

/** thumbnail width in px from the size slider (0–100) */
export const THUMB_MIN = 200
export const THUMB_MAX = 640
export function thumbWidth(size: number): number {
    const s = Math.max(0, Math.min(100, Number(size) || 0))
    return Math.round(THUMB_MIN + ((THUMB_MAX - THUMB_MIN) * s) / 100)
}

/** the slide that holds a verse, or -1 */
export function slideOfVerse(groups: number[][], verse: number): number {
    return groups.findIndex((g) => g.includes(verse))
}
