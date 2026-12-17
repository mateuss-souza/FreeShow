// Pure helpers for playing a whole service (setlist) of playback recordings in a row.

export interface RecordingInfo {
    updated?: number
    events?: unknown[]
}

/**
 * The recording a service item plays: the one picked for this item if it still has slide changes,
 * otherwise the most recently updated recording that has any. null when the song has none.
 */
export function pickRecording(chosen: string | undefined, syncs: { [id: string]: RecordingInfo } | undefined): string | null {
    const all = syncs || {}
    if (chosen && all[chosen]?.events?.length) return chosen
    const usable = Object.entries(all)
        .filter(([, sync]) => sync?.events?.length)
        .sort((a, b) => (b[1].updated || 0) - (a[1].updated || 0))
    return usable[0]?.[0] || null
}

/** the next item (from "from", inclusive, in direction "step") that can be played, or -1 */
export function nextPlayable(playable: boolean[], from: number, step: 1 | -1 = 1): number {
    for (let i = Math.max(-1, from); i >= 0 && i < playable.length; i += step) {
        if (playable[i]) return i
    }
    return -1
}

/** where "play" starts: the open item when it can be played, otherwise the first one that can */
export function startIndex(playable: boolean[], open: number): number {
    if (open >= 0 && playable[open]) return open
    return nextPlayable(playable, 0)
}
