// "Legenda para transmissão": a stage layout shown in OBS as a browser source over the camera.
// The stage web server (StageShow, port 5511) serves it; ?transparent makes the page see-through.
import { get } from "svelte/store"
import { Main } from "../../../types/IPC/Main"
import { requestMain, sendMain } from "../../IPC/main"
import { alertMessage, activePopup, disabledServers, maxConnections, obsData, ports, serverData } from "../../stores"
import { newToast } from "../../utils/common"
import { translateText } from "../../utils/language"
import { obsAddBrowserSource } from "../../utils/obsTalk"
import { addStreamLowerThird } from "./stageTemplate"

const SOURCE_NAME = "FreeShow · Legenda"

async function stageUrl(layoutId: string) {
    const obsHost = (get(obsData).ip || "localhost").trim()
    // OBS on this PC reaches FreeShow on 127.0.0.1; OBS on another PC needs this PC's network address
    const local = ["localhost", "127.0.0.1", "::1", ""].includes(obsHost)
    const host = local ? "127.0.0.1" : ((await requestMain(Main.IP)) || ["127.0.0.1"])[0]
    const port = get(ports).stage || 5511
    return `http://${host}:${port}/?id=${encodeURIComponent(layoutId)}&transparent=1`
}

export async function createStreamLowerThird() {
    const layoutId = addStreamLowerThird()
    if (!layoutId) return

    // the page comes from the stage server: turn it on if it was off
    if (get(disabledServers).stage) {
        disabledServers.update((a) => ({ ...a, stage: false }))
        sendMain(Main.START, { ports: get(ports), max: get(maxConnections), disabled: get(disabledServers), data: get(serverData) })
    }

    const url = await stageUrl(layoutId)

    if (get(obsData).enabled) {
        const result = await obsAddBrowserSource(SOURCE_NAME, url, 1920, 1080)
        if (result.scene) {
            newToast(translateText("stage.lower_third_added") + " " + result.scene)
            return
        }
    }

    // no OBS connection: show the address to paste into a browser source by hand
    try {
        await navigator.clipboard.writeText(url)
    } catch {
        // the address is in the message anyway
    }
    alertMessage.set(translateText("stage.lower_third_manual") + "<br><br><b>" + url + "</b>")
    activePopup.set("alert")
}
