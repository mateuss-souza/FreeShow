// Setlist: play a whole service of playback recordings in a row. Each song opens its recording and
// follows the YouTube video; when the video ends the slide clears and the next song with a recording
// starts. Songs without a recording are skipped. Started from the app or the phone remote.

import { get, writable } from "svelte/store"
import { activeProject, projects, showsCache } from "../../stores"
import { clone } from "../helpers/array"
import { history } from "../helpers/history"
import { loadShows } from "../helpers/setShow"
import { clearSlide } from "../output/clear"
import { openItem } from "../redesign/shell/live"
import { closeSession, openSession, playerControl, startFollowing, syncClock, syncSession } from "./playbackSync"
import { nextPlayable, pickRecording, startIndex } from "./setlistMath"

export interface SetlistRun {
    projectId: string
    /** the service item playing now */
    index: number
    /** true while the next song's video is loading */
    loading: boolean
}

/** the setlist being played, null when none */
export const setlistRun = writable<SetlistRun | null>(null)

type Item = { id: string; type?: string; playbackSyncId?: string }

function items(projectId: string): Item[] {
    return (get(projects)[projectId]?.shows as Item[]) || []
}

const isSong = (item: Item | undefined) => !!item && (item.type || "show") === "show"

/** the recording an item plays (songs must be loaded) */
export function itemRecording(item: Item | undefined): string | null {
    if (!isSong(item)) return null
    return pickRecording(item!.playbackSyncId, get(showsCache)[item!.id]?.playbackSyncs)
}

/** loads the service's songs, so their recordings are known */
export async function loadServiceSongs(projectId: string) {
    const ids = items(projectId).filter(isSong).map((i) => i.id)
    if (ids.length) await loadShows(ids)
}

function playableList(projectId: string): boolean[] {
    return items(projectId).map((item) => !!itemRecording(item))
}

// each start gets a number, so a song that finishes loading late never replaces a newer choice
let startCount = 0

async function startAt(projectId: string, from: number, step: 1 | -1 = 1) {
    const run = ++startCount
    await loadServiceSongs(projectId)
    if (run !== startCount) return

    const index = nextPlayable(playableList(projectId), from, step)
    if (index < 0) {
        finish()
        return
    }

    const item = items(projectId)[index]
    const syncId = itemRecording(item)!
    setlistRun.set({ projectId, index, loading: true })
    clearSlide()
    openItem(projectId, index)
    if (!openSession(item.id, syncId, true)) {
        // the recording has no video: try the next song
        startAt(projectId, index + step, step)
    }
}

function finish() {
    startCount++
    setlistRun.set(null)
    closeSession()
    clearSlide()
}

// CONTROLS

/** plays the open service from "index" (default: the open song, else the first one with a recording) */
export async function playSetlist(projectId = get(activeProject) || "", index?: number, openIndex = -1) {
    if (!get(projects)[projectId]) return false
    await loadServiceSongs(projectId)
    const from = index ?? startIndex(playableList(projectId), openIndex)
    if (from < 0) return false
    await startAt(projectId, from)
    return true
}

export function pauseSetlist() {
    playerControl.pause()
}

export function resumeSetlist() {
    const session = get(syncSession)
    if (session?.mode === "ready") startFollowing()
    else playerControl.play()
}

export function nextSong() {
    const run = get(setlistRun)
    if (run) startAt(run.projectId, run.index + 1, 1)
}

export function previousSong() {
    const run = get(setlistRun)
    if (!run) return
    // a few seconds in, "previous" starts the song again (like a music player)
    if (get(syncClock).time > 5) startAt(run.projectId, run.index, 1)
    else startAt(run.projectId, run.index - 1, -1)
}

export function stopSetlist() {
    if (get(setlistRun)) finish()
}

// FROM THE PLAYER

/** the video of the playing song ended: on to the next song */
export function onVideoEnded() {
    const run = get(setlistRun)
    if (!run || run.loading) return
    startAt(run.projectId, run.index + 1, 1)
}

/** the video can't be played (removed, private, embedding blocked): skip it */
export function onVideoError() {
    const run = get(setlistRun)
    if (run) startAt(run.projectId, run.index + 1, 1)
}

syncClock.subscribe((clock) => {
    const run = get(setlistRun)
    if (run?.loading && clock.playing) setlistRun.set({ ...run, loading: false })
})

// the operator closed the player: the setlist stops
syncSession.subscribe((session) => {
    const run = get(setlistRun)
    if (run && !session) {
        startCount++
        setlistRun.set(null)
    }
})

// PICKING THE RECORDING OF A SERVICE ITEM (undoable)

export function setItemRecording(projectId: string, index: number, syncId: string) {
    const list = items(projectId)
    if (!list[index]) return
    const changed = clone(list)
    changed[index] = { ...changed[index], playbackSyncId: syncId }
    history({ id: "UPDATE", newData: { key: "shows", data: changed }, oldData: { id: projectId }, location: { page: "show", id: "project_key" } })
}
