import { get } from "svelte/store"
import { activePopup, alertUpdates, isDev, os, popupData, special } from "./../stores"
import { FORK_REPO } from "./forkInfo"

interface UpdateData {
    latestVersion: string
    changelog: string
    hasUpdate: boolean
    /** the Mac installer of that version (the Mac build can't update itself: it isn't signed by Apple) */
    macInstaller?: string
}

/** a release is offered only once this platform's build is in it: Windows needs blend.yml, the Mac the .dmg */
function readyFor(release: any, platform: string) {
    const names: string[] = (release?.assets || []).map((a: any) => a.name || "")
    if (platform === "darwin") return names.some((n) => n.endsWith(".dmg"))
    if (platform === "win32") return names.includes("blend.yml") || names.includes("latest.yml")
    return true
}

export async function getUpdateData(currentVersion: string, includeBeta: boolean): Promise<UpdateData> {
    const response = await fetch(`https://api.github.com/repos/${FORK_REPO}/releases`)
    const data = await response.json()
    const platform = get(os).platform

    // a new release exists as soon as CI starts; skip it until this platform's installer is uploaded
    const ready = (Array.isArray(data) ? data : []).filter((a: any) => a.draft === false && readyFor(a, platform))
    const latestAll = ready[0]
    const latestRelease = ready.filter((a: any) => a.prerelease === false)[0]

    const latestVersionAll = latestAll?.tag_name?.slice(1) || ""
    const latestVersionStable = latestRelease?.tag_name?.slice(1) || latestVersionAll
    const latestVersion = includeBeta ? latestVersionAll : latestVersionStable
    const changelog = includeBeta ? latestAll?.body || "" : latestRelease?.body || latestAll?.body || ""

    const release = includeBeta ? latestAll : latestRelease || latestAll
    const macInstaller = (release?.assets || []).find((a: any) => (a.name || "").endsWith(".dmg"))?.browser_download_url

    return {
        latestVersion,
        changelog,
        hasUpdate: !!latestVersion && currentVersion !== latestVersion,
        macInstaller
    }
}

export function checkForUpdates(currentVersion: string) {
    if (get(isDev) || get(alertUpdates) === false) return
    // fork builds are versioned x.y.z-blend.N and published as pre-releases
    const includeBeta = currentVersion.includes("-beta") || currentVersion.includes("-blend") || get(special).betaVersionAlert

    getUpdateData(currentVersion, includeBeta)
        .then(({ latestVersion, changelog, hasUpdate, macInstaller }) => {
            if (get(activePopup) !== null) return
            if (!hasUpdate) return

            popupData.set({ changelog, latestVersion, macInstaller })
            activePopup.set("new_update")
        })
        .catch((error) => {
            console.warn(error)
        })
}
