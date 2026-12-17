// Actions for the Claude connector (MCP server in mcp/freeshow). They arrive through the normal
// API (REST on 5506 / WebSocket on 5505) and always answer, so Claude learns ids and results.
//
// Rule: every change to the library or a service goes through history(), so the operator can
// press Ctrl+Z (or Claude can call connector_undo) and get the previous state back.
// Live actions (showing a slide, clearing) use the existing API actions; they change what is on
// the screens, not saved data, so there is nothing to undo.

import { get } from "svelte/store"
import { uid } from "uid"
import { convertText } from "../../converters/txt"
import { activeProject, folders, outputs, projects, redoHistory, shows, textCache, undoHistory } from "../../stores"
import { clone } from "../helpers/array"
import { history, redo, undo } from "../helpers/history"
import { showMetaCache } from "../redesign/search/metaStore"
import { searchLibrary } from "../redesign/search/searchModel"
import { getOutputGroupName, getOutputSlideText } from "./apiGet"
import { activeShow, activeTimers, showsCache, timers } from "../../stores"
import { _show } from "../helpers/shows"
import { loadShows } from "../helpers/setShow"
import { startTimerById } from "../helpers/timerTick"
import { getCurrentTimerValue } from "../drawer/timers/timers"
import { resumeFollowing, stopFollowing, syncClock, syncSession } from "../playback/playbackSync"
import { itemRecording, loadServiceSongs, nextSong, pauseSetlist, playSetlist, previousSong, resumeSetlist, setlistRun, stopSetlist } from "../playback/setlistPlayer"
import { liveSlide, openItem, showSlide } from "../redesign/shell/live"
import { arrangement, kindOf, nextIndex, slideCards } from "../redesign/shell/rundownModel"
import { pauseTimerById } from "./apiHelper"

const plain = (parts: { text: string }[]) => parts.map((p) => p.text).join("")

type ItemRef = { id: string; type?: string; name?: string }

function itemName(item: ItemRef) {
    return get(shows)[item.id]?.name || item.name || item.type || item.id
}

function lastChange() {
    const last: any = get(undoHistory)[get(undoHistory).length - 1]
    return last ? `${last.id || ""} ${last.location?.id || last.location?.page || ""}`.trim() : ""
}

// SEARCH

function search(data: { query: string }) {
    const showList = Object.entries(get(shows)).map(([id, s]) => ({ id, name: s.name, category: s.category, private: s.private, timestamps: s.timestamps }))
    const r = searchLibrary({ query: data.query || "", shows: showList, text: get(textCache) || {}, meta: get(showMetaCache) || {} })
    return {
        songs: r.titles.map((t) => ({ id: t.id, name: t.name, artist: t.meta?.artist || t.meta?.author || "", key: t.meta?.key || "" })),
        lyrics: r.lyrics.map((l) => ({ id: l.id, name: l.name, match: plain(l.parts) })),
        artists: r.artists.map((a) => ({ name: a.name, songIds: a.showIds }))
    }
}

// SERVICES (FreeShow projects)

function listServices() {
    const list = Object.entries(get(projects))
        .filter(([, p]) => !p.deleted)
        .map(([id, p]) => ({ id, name: p.name, folder: get(folders)[p.parent]?.name || "", items: p.shows?.length || 0, modified: p.modified || p.created || 0 }))
        .sort((a, b) => b.modified - a.modified)
    return { open: get(activeProject) || null, services: list.slice(0, 50) }
}

function getService(data: { id: string }) {
    const p = get(projects)[data.id]
    if (!p) return { error: "service not found" }
    return { id: data.id, name: p.name, items: (p.shows || []).map((item: any, index: number) => ({ index, id: item.id, type: item.type || "show", name: itemName(item) })) }
}

function createService(data: { name: string }) {
    const id = uid()
    const current = get(projects)[get(activeProject) || ""]
    const parent = current && get(folders)[current.parent] ? current.parent : "/"
    history({ id: "UPDATE", newData: { replace: { parent, name: data.name || "" } }, oldData: { id }, location: { page: "show", id: "project" } })
    return { id }
}

function setServiceItems(serviceId: string, items: any[]) {
    history({ id: "UPDATE", newData: { key: "shows", data: items }, oldData: { id: serviceId }, location: { page: "show", id: "project_key" } })
}

function addToService(data: { serviceId: string; songId: string; index?: number }) {
    const p = get(projects)[data.serviceId]
    if (!p) return { error: "service not found" }
    if (!get(shows)[data.songId]) return { error: "song not found" }
    const items = clone(p.shows || [])
    const index = data.index === undefined ? items.length : Math.max(0, Math.min(items.length, data.index))
    items.splice(index, 0, { id: data.songId })
    setServiceItems(data.serviceId, items)
    return { index }
}

function removeFromService(data: { serviceId: string; index: number }) {
    const p = get(projects)[data.serviceId]
    if (!p?.shows?.[data.index]) return { error: "item not found" }
    const items = clone(p.shows)
    const [removed] = items.splice(data.index, 1)
    setServiceItems(data.serviceId, items)
    return { removed: itemName(removed) }
}

function moveInService(data: { serviceId: string; from: number; to: number }) {
    const p = get(projects)[data.serviceId]
    if (!p?.shows?.[data.from]) return { error: "item not found" }
    const items = clone(p.shows)
    const [moved] = items.splice(data.from, 1)
    items.splice(Math.max(0, Math.min(items.length, data.to)), 0, moved)
    setServiceItems(data.serviceId, items)
    return { order: items.map((i: any) => itemName(i)) }
}

// SONGS

/** lyrics: verses separated by a blank line; a line like "[Chorus]" names the next section */
function createSong(data: { name: string; lyrics: string; serviceId?: string }) {
    const created: any = convertText({ name: data.name, text: data.lyrics || "", noFormatting: true, returnData: true })
    if (!created?.id) return { error: "could not create the song" }
    // one history entry: undo removes the song and takes it out of the service
    const remember = data.serviceId && get(projects)[data.serviceId] ? { project: data.serviceId } : undefined
    history({ id: "UPDATE", newData: { data: created.show, remember }, oldData: { id: created.id }, location: { page: "show", id: "show" } })
    return { id: created.id, slides: Object.keys(created.show?.slides || {}).length }
}

// LIVE STATE

function status() {
    const live = Object.values(get(outputs)).find((o) => o.enabled && !o.stageOutput && o.out?.slide?.id)
    const slide = live?.out?.slide
    return {
        openService: get(activeProject) || null,
        live: slide ? { songId: slide.id, song: get(shows)[slide.id]?.name || "", index: slide.index ?? null, group: getOutputGroupName(), text: getOutputSlideText() } : null,
        canUndo: get(undoHistory).length > 0,
        canRedo: get(redoHistory).length > 0
    }
}

// UNDO

function undoLast() {
    const before = lastChange()
    if (!before) return { undone: null }
    undo()
    return { undone: before }
}

function redoLast() {
    if (!get(redoHistory).length) return { redone: null }
    redo()
    return { redone: lastChange() }
}

// PHONE REMOTE (RemoteShow "Ao vivo" page): one state call, a few small actions

const loadedServices = new Set<string>()

function remoteState() {
    const all = get(outputs)
    const out = liveSlide(all)
    const projectId = get(activeProject) || ""
    const project = get(projects)[projectId]
    const items: any[] = project?.shows || []
    const openIndex = get(activeShow)?.index ?? -1
    const liveRow = !out?.id ? -1 : items[openIndex]?.id === out.id ? openIndex : items.findIndex((i) => i.id === out.id)

    const openItem = openIndex >= 0 ? items[openIndex] : null
    const show = openItem ? get(showsCache)[openItem.id] : null
    const ref: any[] = show ? _show(openItem.id).layouts("active").ref()[0] || [] : []
    const cards = slideCards(show, ref)
    const layoutId = show?.settings?.activeLayout || ""
    const liveIndex = out?.id && openItem && out.id === openItem.id && (!out.layout || out.layout === layoutId) ? (out.index ?? -1) : -1
    const next = liveIndex >= 0 ? nextIndex(cards, liveIndex) : -1

    const now = new Date()
    const timerList = Object.entries(get(timers))
        .filter(([, tm]) => tm && tm.type !== "clock")
        .slice(0, 4)
        .map(([id, tm]) => ({ id, name: tm.name, seconds: Math.round(getCurrentTimerValue(tm, { id }, now)), running: get(activeTimers).some((a) => a.id === id && !a.paused) }))

    const session = get(syncSession)
    const clockState = get(syncClock)

    // the service's songs are loaded once, so the phone knows which have a playback recording
    if (project && !loadedServices.has(projectId)) {
        loadedServices.add(projectId)
        loadServiceSongs(projectId)
    }
    const run = get(setlistRun)
    const setlist =
        run && run.projectId === projectId
            ? { index: run.index, song: itemName(items[run.index] || { id: "" }), loading: run.loading, playing: clockState.playing, time: clockState.time, duration: clockState.duration, mode: session?.mode || "" }
            : null

    return {
        service: project ? { id: projectId, name: project.name, items: items.map((item, index) => ({ index, id: item.id, name: itemName(item), kind: kindOf(item, get(showsCache)[item.id]), recording: !!itemRecording(item) })) } : null,
        setlist,
        liveRow,
        open: openItem ? { index: openIndex, showId: openItem.id, name: itemName(openItem), kind: kindOf(openItem, show), slides: cards, chips: arrangement(cards, ref), live: liveIndex, next } : null,
        live: out?.id ? { song: get(shows)[out.id]?.name || "", group: getOutputGroupName(), text: getOutputSlideText() } : null,
        nextText: next >= 0 ? cards[next]?.text || "" : "",
        timers: timerList,
        playback: session && openItem && session.showId === openItem.id ? { mode: session.mode, time: clockState.time, duration: clockState.duration } : null
    }
}

async function remoteOpen(data: { index: number }) {
    const projectId = get(activeProject) || ""
    const item = get(projects)[projectId]?.shows?.[data.index]
    if (!item) return { error: "item not found" }
    if ((item.type || "show") === "show") await loadShows([item.id])
    openItem(projectId, data.index)
    return remoteState()
}

async function remoteSlide(data: { index: number }) {
    const index = get(activeShow)?.index ?? -1
    const item = get(projects)[get(activeProject) || ""]?.shows?.[index]
    if (!item) return { error: "no open song" }
    await showSlide(item.id, data.index)
    return remoteState()
}

function remoteTimer(data: { id: string; run: boolean }) {
    if (data.run) startTimerById(data.id)
    else pauseTimerById(data.id)
    return remoteState()
}

function remotePlayback(data: { action: "take" | "resume" }) {
    if (data.action === "take") stopFollowing()
    else resumeFollowing()
    return remoteState()
}

// SETLIST: play the open service's playback recordings in a row
async function remoteSetlist(data: { action: "play" | "pause" | "resume" | "next" | "previous" | "stop"; index?: number }) {
    if (data.action === "play") {
        const ok = await playSetlist(get(activeProject) || "", data.index, get(activeShow)?.index ?? -1)
        if (!ok) return { error: "no song with a playback recording" }
    } else if (data.action === "pause") pauseSetlist()
    else if (data.action === "resume") resumeSetlist()
    else if (data.action === "next") nextSong()
    else if (data.action === "previous") previousSong()
    else if (data.action === "stop") stopSetlist()
    return remoteState()
}

function remoteService(data: { id: string }) {
    if (!get(projects)[data.id]) return { error: "service not found" }
    activeProject.set(data.id)
    return remoteState()
}

export const CONNECTOR_ACTIONS = {
    connector_remote_state: remoteState,
    connector_remote_open: remoteOpen,
    connector_remote_slide: remoteSlide,
    connector_remote_timer: remoteTimer,
    connector_remote_playback: remotePlayback,
    connector_remote_service: remoteService,
    connector_remote_setlist: remoteSetlist,
    connector_search: search,
    connector_list_services: listServices,
    connector_get_service: getService,
    connector_create_service: createService,
    connector_add_to_service: addToService,
    connector_remove_from_service: removeFromService,
    connector_move_in_service: moveInService,
    connector_create_song: createSong,
    connector_status: status,
    connector_undo: undoLast,
    connector_redo: redoLast
}
