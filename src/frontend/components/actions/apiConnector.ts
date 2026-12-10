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

export const CONNECTOR_ACTIONS = {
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
