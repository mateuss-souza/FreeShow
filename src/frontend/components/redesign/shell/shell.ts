// The new interface (Interface: Nova): two modes, Preparar and Ao vivo, drawn over the classic
// FreeShow layout. Classic stays mounted underneath, so outputs, shortcuts, popups, the editor and
// settings keep working; "Editar" and "Configurações" just peek into it.

import { get, writable } from "svelte/store"
import { activeEdit, activePage, activePopup, activeProject, activeShow, projects, projectTemplates, selected, settingsTab, folders } from "../../../stores"
import { confirmCustom } from "../../../utils/popup"
import { deleteAction } from "../../helpers/clipboard"
import { clone } from "../../helpers/array"
import { history } from "../../helpers/history"
import { uid } from "uid"
import { translateText } from "../../../utils/language"

export type ShellMode = "prepare" | "live"
export const shellMode = writable<ShellMode>("prepare")

/** true while the operator is in the classic screens (editor, settings) */
export const classicPeek = writable(false)

/** when Live mode was entered (for "ao vivo há 12:30") */
export const liveSince = writable(0)

export const t = (key: string) => translateText("redesign.shell_" + key)

export function setMode(mode: ShellMode) {
    shellMode.set(mode)
    if (mode === "live") {
        if (!get(liveSince)) liveSince.set(Date.now())
        // the classic shortcuts (arrows, space) work on the show page
        activePage.set("show")
    }
}

export function openClassic(page: "edit" | "settings" | "show" = "show") {
    if (page === "edit") {
        const show = get(activeShow)
        if (show?.id) activeEdit.set({ type: "show", slide: 0, items: [], showId: show.id })
    }
    if (page === "settings") settingsTab.set("general")
    classicPeek.set(true)
    activePage.set(page)
}

export function backToNew() {
    activePage.set("show")
    classicPeek.set(false)
}

// SERVICES

function newName(base: string) {
    const date = new Date().toLocaleDateString(undefined, { day: "2-digit", month: "2-digit" })
    return `${base} ${date}`
}

export function createService(parent = "/") {
    const id = uid()
    history({ id: "UPDATE", newData: { replace: { parent, name: newName(t("new_service_name")) } }, oldData: { id }, location: { page: "show", id: "project" } })
    activeProject.set(id)
    return id
}

/** a new service from a project template (placeholder songs are left out) */
export function createFromTemplate(templateId: string) {
    const template = get(projectTemplates)[templateId]
    if (!template) return ""
    const project = clone(template)
    const current = get(projects)[get(activeProject) || ""]
    project.parent = current && get(folders)[current.parent] ? current.parent : "/"
    project.name = newName(template.name)
    project.created = Date.now()
    project.shows = (project.shows || []).filter((item) => item.type !== "show_placeholder")
    const id = uid()
    history({ id: "UPDATE", newData: { data: project }, oldData: { id }, location: { page: "show", id: "project" } })
    activeProject.set(id)
    return id
}

export function moveItem(projectId: string, from: number, to: number) {
    const project = get(projects)[projectId]
    if (!project?.shows?.[from] || to < 0 || to >= project.shows.length) return
    const items = clone(project.shows)
    const [moved] = items.splice(from, 1)
    items.splice(to, 0, moved)
    history({ id: "UPDATE", newData: { key: "shows", data: items }, oldData: { id: projectId }, location: { page: "show", id: "project_key" } })
}

export function removeItem(projectId: string, index: number) {
    const project = get(projects)[projectId]
    if (!project?.shows?.[index]) return
    const items = clone(project.shows)
    items.splice(index, 1)
    history({ id: "UPDATE", newData: { key: "shows", data: items }, oldData: { id: projectId }, location: { page: "show", id: "project_key" } })
}

/** deletes a service after a confirmation; undoable (Ctrl+Z), like the classic project delete */
export async function deleteService(projectId: string) {
    const project = get(projects)[projectId]
    if (!project) return
    const ok = await confirmCustom(`${t("delete_service_confirm")}<br><b>${project.name}</b>`)
    if (!ok) return
    if (get(activeProject) === projectId) activeProject.set(null)
    deleteAction({ id: "project", data: [{ id: projectId }] } as any)
}

/** deletes songs from the library with FreeShow's own confirmation (lists them; undoable) */
export async function deleteSongs(showIds: string[]) {
    const ids = showIds.filter(Boolean)
    if (!ids.length) return
    selected.set({ id: "show_drawer", data: ids.map((id) => ({ id })) } as any)
    activePopup.set("delete_show")
}
