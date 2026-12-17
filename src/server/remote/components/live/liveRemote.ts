// The "Ao vivo" phone remote: state comes from FreeShow's connector_remote_* API actions.
import { writable } from "svelte/store"
import { receiver } from "../../util/receiver"
import { send } from "../../util/socket"

export interface RemoteState {
    service: { id: string; name: string; items: { index: number; id: string; name: string; kind: string; recording?: boolean }[] } | null
    /** the service playing its playback recordings in a row */
    setlist?: { index: number; song: string; loading: boolean; playing: boolean; time: number; duration: number; mode: string } | null
    liveRow: number
    open: {
        index: number
        showId: string
        name: string
        kind: string
        slides: { index: number; text: string; group: string; color: string | null; disabled: boolean }[]
        chips: { label: string; name: string; start: number; end: number }[]
        live: number
        next: number
    } | null
    live: { song: string; group: string; text: string } | null
    nextText: string
    timers: { id: string; name: string; seconds: number; running: boolean }[]
    playback: { mode: string; time: number; duration: number } | null
}

export const remoteState = writable<RemoteState | null>(null)
export const services = writable<{ id: string; name: string; items: number }[]>([])

/** classic full remote or the new live page (remembered on this phone) */
export const remoteMode = writable<"live" | "full">((typeof localStorage !== "undefined" && (localStorage.getItem("remoteMode") as any)) || "live")
remoteMode.subscribe((m) => {
    try {
        localStorage.setItem("remoteMode", m)
    } catch {
        // private mode
    }
})

const setState = (data: any) => {
    if (data && !data.error && "liveRow" in data) remoteState.set(data)
}

// answers to the API calls below (registered on the remote's receiver)
const handlers: { [key: string]: (data: any) => void } = {
    "API:connector_remote_state": setState,
    "API:connector_remote_open": setState,
    "API:connector_remote_slide": setState,
    "API:connector_remote_timer": setState,
    "API:connector_remote_playback": setState,
    "API:connector_remote_service": setState,
    "API:connector_remote_setlist": setState,
    "API:connector_list_services": (data: any) => services.set(data?.services || [])
}
Object.assign(receiver as any, handlers)

export const refresh = () => send("API:connector_remote_state")
export const openItem = (index: number) => send("API:connector_remote_open", { index })
export const showSlide = (index: number) => send("API:connector_remote_slide", { index })
export const runTimer = (id: string, run: boolean) => send("API:connector_remote_timer", { id, run })
export const playback = (action: "take" | "resume") => send("API:connector_remote_playback", { action })
export const setlist = (action: "play" | "pause" | "resume" | "next" | "previous" | "stop", index?: number) => send("API:connector_remote_setlist", { action, index })
export const pickService = (id: string) => send("API:connector_remote_service", { id })
export const loadServices = () => send("API:connector_list_services")

export function api(action: string) {
    send("API:" + action)
    setTimeout(refresh, 150)
}

export function formatSeconds(total: number) {
    const sign = total < 0 ? "-" : ""
    const s = Math.abs(Math.round(total))
    const h = Math.floor(s / 3600)
    const m = Math.floor((s % 3600) / 60)
    const pad = (n: number) => String(n).padStart(2, "0")
    return sign + (h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`)
}
