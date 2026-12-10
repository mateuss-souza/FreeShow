#!/usr/bin/env node
// FreeShow connector for Claude (MCP over stdio, no dependencies).
// Talks to FreeShow's own API (REST, port 5506 by default), which must be on:
// FreeShow › Settings › Connection › API.
//
// Changes to songs and services are undoable in FreeShow (Ctrl+Z, or the "undo" tool).
// Live tools change what is on the screens right now; Claude is told to ask the operator first.

const HOST = process.env.FREESHOW_HOST || "127.0.0.1"
const PORT = Number(process.env.FREESHOW_PORT || 5506)
const PASSWORD = process.env.FREESHOW_PASSWORD || ""
const URL_BASE = `http://${HOST}:${PORT}/`

const SERVER_INFO = { name: "freeshow", version: "0.1.0" }
const PROTOCOL = "2025-06-18"

// FREESHOW API

async function call(action, data = {}) {
    let res
    try {
        res = await fetch(URL_BASE, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...(PASSWORD ? { Authorization: `Bearer ${PASSWORD}` } : {}) },
            body: JSON.stringify({ action, ...data }),
            signal: AbortSignal.timeout(15000)
        })
    } catch (err) {
        throw new Error(`FreeShow is not answering at ${HOST}:${PORT}. Is FreeShow open, with Settings › Connection › API turned on? (${err.message})`)
    }
    if (res.status === 401) throw new Error("FreeShow refused the password. Check the API password in the connector settings.")
    if (res.status === 204) return { ok: true }
    if (!res.ok) throw new Error(`FreeShow answered ${res.status}`)
    const json = await res.json()
    // the API wraps answers as { ...request, data: result }
    const result = json && typeof json === "object" && "data" in json ? json.data : json
    if (result && result.error) throw new Error(result.error)
    return result
}

// TOOLS

const str = (description) => ({ type: "string", description })
const int = (description) => ({ type: "integer", description, minimum: 0 })
const READ = { readOnlyHint: true, openWorldHint: false }
const CHANGE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
const LIVE = { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
const LIVE_NOTE = " This changes what the congregation sees right now: during a service, only do it when the operator asked for it."

const tools = [
    {
        name: "status",
        title: "What FreeShow is doing",
        description: "The open service, what is on the screens now (song, slide index, section, text), and whether there is something to undo.",
        inputSchema: { type: "object", properties: {} },
        annotations: READ,
        run: () => call("connector_status")
    },
    {
        name: "search_songs",
        title: "Search songs",
        description: "Search the song library by title, a phrase of the lyrics, or an artist/band. Returns song ids to use with the other tools.",
        inputSchema: { type: "object", properties: { query: str("Title, lyrics phrase or artist") }, required: ["query"] },
        annotations: READ,
        run: (a) => call("connector_search", { query: a.query })
    },
    {
        name: "get_song_text",
        title: "Read a song",
        description: "The full text of a song, section by section.",
        inputSchema: { type: "object", properties: { song_id: str("Song id from search_songs") }, required: ["song_id"] },
        annotations: READ,
        run: (a) => call("get_plain_text", { id: a.song_id })
    },
    {
        name: "list_services",
        title: "List services",
        description: "Services (FreeShow projects), most recently changed first, with which one is open.",
        inputSchema: { type: "object", properties: {} },
        annotations: READ,
        run: () => call("connector_list_services")
    },
    {
        name: "get_service",
        title: "Read a service",
        description: "The items of a service in order. Each item has an index used by the other service tools.",
        inputSchema: { type: "object", properties: { service_id: str("Service id") }, required: ["service_id"] },
        annotations: READ,
        run: (a) => call("connector_get_service", { id: a.service_id })
    },
    {
        name: "create_service",
        title: "Create a service",
        description: "Create an empty service (FreeShow project), e.g. 'Culto de domingo 14/12'. Undoable.",
        inputSchema: { type: "object", properties: { name: str("Service name") }, required: ["name"] },
        annotations: CHANGE,
        run: (a) => call("connector_create_service", { name: a.name })
    },
    {
        name: "add_song_to_service",
        title: "Add a song to a service",
        description: "Add a song from the library to a service, at the end or at an index. Undoable.",
        inputSchema: { type: "object", properties: { service_id: str("Service id"), song_id: str("Song id"), index: int("Position (0 = first). Leave out to add at the end.") }, required: ["service_id", "song_id"] },
        annotations: CHANGE,
        run: (a) => call("connector_add_to_service", { serviceId: a.service_id, songId: a.song_id, index: a.index })
    },
    {
        name: "remove_from_service",
        title: "Remove an item from a service",
        description: "Remove the item at an index from a service (the song stays in the library). Undoable.",
        inputSchema: { type: "object", properties: { service_id: str("Service id"), index: int("Item index from get_service") }, required: ["service_id", "index"] },
        annotations: CHANGE,
        run: (a) => call("connector_remove_from_service", { serviceId: a.service_id, index: a.index })
    },
    {
        name: "move_in_service",
        title: "Reorder a service",
        description: "Move a service item from one index to another. Undoable.",
        inputSchema: { type: "object", properties: { service_id: str("Service id"), from: int("Current index"), to: int("New index") }, required: ["service_id", "from", "to"] },
        annotations: CHANGE,
        run: (a) => call("connector_move_in_service", { serviceId: a.service_id, from: a.from, to: a.to })
    },
    {
        name: "create_song",
        title: "Create a song",
        description: "Create a song in the library from lyrics. Separate slides with a blank line; a line like [Verse 1] or [Chorus] names the section below it. Optionally add it to a service in the same step. Check search_songs first so you don't duplicate a song the library already has. Undoable.",
        inputSchema: { type: "object", properties: { name: str("Song title"), lyrics: str("Lyrics, slides separated by blank lines"), service_id: str("Optional: add to this service") }, required: ["name", "lyrics"] },
        annotations: CHANGE,
        run: (a) => call("connector_create_song", { name: a.name, lyrics: a.lyrics, serviceId: a.service_id })
    },
    {
        name: "undo",
        title: "Undo",
        description: "Undo the last change in FreeShow (the same as Ctrl+Z there). Undoes the operator's changes too, so check status first if unsure.",
        inputSchema: { type: "object", properties: {} },
        annotations: CHANGE,
        run: () => call("connector_undo")
    },
    {
        name: "redo",
        title: "Redo",
        description: "Redo the last undone change.",
        inputSchema: { type: "object", properties: {} },
        annotations: CHANGE,
        run: () => call("connector_redo")
    },
    {
        name: "open_service",
        title: "Open a service",
        description: "Open a service in FreeShow so the operator sees it. Does not show anything on the screens.",
        inputSchema: { type: "object", properties: { service_id: str("Service id") }, required: ["service_id"] },
        annotations: CHANGE,
        run: (a) => call("id_select_project", { id: a.service_id })
    },
    {
        name: "show_song",
        title: "Show a song on the screens",
        description: "Put a song on the screens, from its first slide or a given slide index." + LIVE_NOTE,
        inputSchema: { type: "object", properties: { song_id: str("Song id"), slide: int("Slide index, 0 = first") }, required: ["song_id"] },
        annotations: LIVE,
        run: async (a) => {
            await call("start_show", { id: a.song_id })
            if (a.slide) await call("index_select_slide", { showId: a.song_id, index: a.slide })
            return call("connector_status")
        }
    },
    {
        name: "next_slide",
        title: "Next slide",
        description: "Go to the next slide on the screens." + LIVE_NOTE,
        inputSchema: { type: "object", properties: {} },
        annotations: LIVE,
        run: async () => (await call("next_slide"), call("connector_status"))
    },
    {
        name: "previous_slide",
        title: "Previous slide",
        description: "Go back one slide on the screens." + LIVE_NOTE,
        inputSchema: { type: "object", properties: {} },
        annotations: LIVE,
        run: async () => (await call("previous_slide"), call("connector_status"))
    },
    {
        name: "clear_screens",
        title: "Clear the screens",
        description: "Clear the slide text, the background, the overlays, or everything." + LIVE_NOTE,
        inputSchema: { type: "object", properties: { what: { type: "string", enum: ["all", "slide", "background", "overlays"], description: "What to clear" } }, required: ["what"] },
        annotations: LIVE,
        run: (a) => call({ all: "clear_all", slide: "clear_slide", background: "clear_background", overlays: "clear_overlays" }[a.what] || "clear_slide")
    },
    {
        name: "start_timer",
        title: "Start a timer",
        description: "Start a FreeShow timer by its name (for example the sermon timer shown on the stage screen).",
        inputSchema: { type: "object", properties: { name: str("Timer name") }, required: ["name"] },
        annotations: LIVE,
        run: (a) => call("name_start_timer", { value: a.name })
    },
    {
        name: "stop_timers",
        title: "Stop timers",
        description: "Stop all running timers.",
        inputSchema: { type: "object", properties: {} },
        annotations: LIVE,
        run: () => call("stop_timers")
    }
]

const INSTRUCTIONS = `FreeShow is church presentation software. A "service" is a FreeShow project: an ordered list of songs and other items.
Prepare services freely: every change to songs and services can be undone (undo tool, or Ctrl+Z in FreeShow).
Before showing anything on the screens (show_song, next_slide, previous_slide, clear_screens), remember people may be watching: during a service act only when the operator asks.
Search the library before creating a song, and reuse what is there. Keep the language of the church (usually Portuguese) for names you create.`

// JSON-RPC OVER STDIO

function reply(id, result) {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, result }) + "\n")
}
function fail(id, code, message) {
    process.stdout.write(JSON.stringify({ jsonrpc: "2.0", id, error: { code, message } }) + "\n")
}

async function handle(msg) {
    const { id, method, params } = msg
    const isRequest = id !== undefined && id !== null
    try {
        if (method === "initialize") {
            return reply(id, { protocolVersion: params?.protocolVersion || PROTOCOL, capabilities: { tools: {} }, serverInfo: SERVER_INFO, instructions: INSTRUCTIONS })
        }
        if (method === "ping") return reply(id, {})
        if (method === "tools/list") {
            return reply(id, { tools: tools.map(({ run, ...t }) => t) })
        }
        if (method === "tools/call") {
            const tool = tools.find((t) => t.name === params?.name)
            if (!tool) return fail(id, -32602, `Unknown tool: ${params?.name}`)
            try {
                const result = await tool.run(params?.arguments || {})
                return reply(id, { content: [{ type: "text", text: JSON.stringify(result ?? { ok: true }) }] })
            } catch (err) {
                return reply(id, { content: [{ type: "text", text: err.message }], isError: true })
            }
        }
        // notifications (initialized, cancelled, …) need no answer
        if (isRequest) fail(id, -32601, `Method not found: ${method}`)
    } catch (err) {
        if (isRequest) fail(id, -32603, err.message)
    }
}

let buffer = ""
process.stdin.setEncoding("utf8")
process.stdin.on("data", (chunk) => {
    buffer += chunk
    let newline
    while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim()
        buffer = buffer.slice(newline + 1)
        if (!line) continue
        let msg
        try {
            msg = JSON.parse(line)
        } catch {
            fail(null, -32700, "Parse error")
            continue
        }
        const job = handle(msg).finally(() => pending.delete(job))
        pending.add(job)
    }
})
// answer what is still running before leaving
const pending = new Set()
process.stdin.on("end", async () => {
    await Promise.allSettled([...pending])
    process.exit(0)
})

// exported for the test
if (process.env.FREESHOW_MCP_EXPORT) module.exports = { tools, call }
