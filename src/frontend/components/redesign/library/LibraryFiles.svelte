<script lang="ts">
    // Library › Mídia and › Áudio: the media/audio folders FreeShow knows, their files, and a preview.
    // Media: a click puts it on the screens (like ProPresenter, no separate button); right click gives a
    // large preview that stays in the app, and "add to service". Audio: play / stop.
    // Both drag into the service order.
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain } from "../../../IPC/main"
    import { AudioPlayer } from "../../../audio/audioPlayer"
    import { activeProject, audioFolders, media, mediaFolders, outputs, playingAudio, styles } from "../../../stores"
    import { getAllActiveOutputs, setOutput } from "../../helpers/output"
    import { getExtension, getFileName, getMediaStyle, getMediaType, isMediaExtension, loadThumbnail, removeExtension } from "../../helpers/media"
    import { addProjectItem } from "../../../converters/project"
    import SelectElem from "../../system/SelectElem.svelte"
    import MediaPreviewPopup from "./MediaPreviewPopup.svelte"
    import Canva from "../../drawer/media/Canva.svelte"
    import { addCanvaPresentationAsShow } from "../../../converters/canvaPresentation"
    import { activeCanvaPresentation } from "../../../stores"
    import { t } from "../shell/shell"
    import { translateText } from "../../../utils/language"

    export let kind: "media" | "audio" = "media"
    export let query = ""

    $: folderStore = kind === "audio" ? $audioFolders : $mediaFolders
    $: folders = Object.entries(folderStore || {})
        .filter(([, f]) => f?.path)
        .map(([id, f]) => ({ id, name: folderName(f.name, f.path), path: f.path as string }))

    // default folders are named with translation keys ("category.music")
    function folderName(name: string | undefined, path: string | undefined) {
        if (name && /^[a-z_]+\.[a-z_]+$/.test(name)) {
            const translated = translateText(name)
            if (translated && translated !== name) return translated
        }
        return name || getFileName(path || "")
    }

    let folderId = ""
    // Canva (media only): FreeShow's own Canva browser; a presentation becomes slides in the service
    let canvaOpen = false
    let converting = false
    async function canvaToService() {
        if (!$activeCanvaPresentation || converting) return
        converting = true
        try {
            await addCanvaPresentationAsShow($activeCanvaPresentation)
        } finally {
            converting = false
        }
    }
    $: if ((!folderId || !folders.find((f) => f.id === folderId)) && folders.length) folderId = folders[0].id
    $: folder = folders.find((f) => f.id === folderId)

    type FileItem = { path: string; name: string; type: string }
    let files: FileItem[] = []
    // Pictures/Movies usually keep everything in subfolders, so the library walks into them
    let subPath = ""
    let subfolders: { path: string; name: string }[] = []
    let lastFolderId = ""
    $: if (folderId !== lastFolderId) {
        lastFolderId = folderId
        subPath = ""
    }
    $: currentPath = subPath || folder?.path || ""
    function goUp() {
        if (!folder || !subPath) return
        const parent = subPath.replace(/[\\/][^\\/]+[\\/]?$/, "")
        subPath = !parent || parent.length <= folder.path.replace(/[\\/]$/, "").length ? "" : parent
    }
    let request = 0
    $: if (currentPath) readFolder(currentPath)
    async function readFolder(path: string) {
        const current = ++request
        const data: any = await requestMain(Main.READ_FOLDER, { path, depth: 0 })
        if (current !== request || !data) return
        subfolders = Object.values(data)
            .filter((a: any) => a?.isFolder && !(a.name || getFileName(a.path || "")).startsWith("."))
            .map((a: any) => ({ path: a.path, name: a.name || getFileName(a.path) }))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        files = Object.values(data)
            .filter((a: any) => a && !a.isFolder && isMediaExtension(getExtension(a.name || a.path), kind === "audio"))
            .filter((a: any) => (kind === "audio" ? getMediaType(getExtension(a.name || a.path)) === "audio" : getMediaType(getExtension(a.name || a.path)) !== "audio"))
            .map((a: any) => ({ path: a.path, name: removeExtension(a.name || getFileName(a.path)), type: getMediaType(getExtension(a.name || a.path)) }))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
        if (!subPath) counts = { ...counts, [folderId]: files.length + subfolders.length }
    }
    let counts: { [id: string]: number } = {}

    $: shown = query.trim() ? files.filter((f) => f.name.toLowerCase().includes(query.trim().toLowerCase())) : files

    let selected = ""
    // media has no "selected" panel any more (a click shows it), so only audio starts on the first file
    $: if (!files.find((f) => f.path === selected)) selected = kind === "audio" ? files[0]?.path || "" : ""

    // thumbnails, loaded as the tiles appear
    let thumbs: { [path: string]: string } = {}
    $: if (kind === "media") shown.slice(0, 80).forEach((f) => loadThumb(f.path))
    async function loadThumb(path: string) {
        if (thumbs[path] !== undefined) return
        thumbs[path] = ""
        const thumb = await loadThumbnail(path)
        thumbs = { ...thumbs, [path]: thumb || "" }
    }

    // MEDIA ACTIONS
    $: onScreen = new Set(Object.values($outputs).map((o) => o?.out?.background?.path).filter(Boolean))
    let loop = true
    let muted = true
    function backgroundNow(file: FileItem | undefined) {
        if (!file) return
        getAllActiveOutputs().forEach((output) => {
            const style = getMediaStyle($media[file.path], $styles[output.style || ""])
            setOutput("background", { path: file.path, type: file.type as any, loop, muted, startAt: 0, ...style }, false, output.id)
        })
    }
    function addToService(file: FileItem | undefined) {
        if (!file || !$activeProject) return
        addProjectItem({ id: file.path, name: file.name, type: file.type as any })
    }
    function clickTile(file: FileItem) {
        selected = file.path
        backgroundNow(file)
    }

    // RIGHT CLICK: a small menu at the pointer (Pré-visualizar, Adicionar ao culto)
    let menu: { x: number; y: number; file: FileItem } | null = null
    let previewFile: FileItem | null = null
    function openMenu(e: MouseEvent, file: FileItem) {
        selected = file.path
        menu = { x: Math.min(e.clientX, window.innerWidth - 240), y: Math.min(e.clientY, window.innerHeight - 120), file }
    }
    function closeMenu() {
        menu = null
    }
    function menuPreview() {
        previewFile = menu?.file || null
        closeMenu()
    }
    function menuAdd() {
        addToService(menu?.file)
        closeMenu()
    }
    function windowKey(e: KeyboardEvent) {
        if (menu && e.key === "Escape") closeMenu()
    }

    // AUDIO ACTIONS
    $: playing = new Set(Object.keys($playingAudio || {}))
    function togglePlay(file: FileItem) {
        if (playing.has(file.path)) AudioPlayer.stop(file.path)
        else AudioPlayer.start(file.path, { name: file.name })
    }
</script>

{#if !folders.length}
    <div class="emptyState"><p>{kind === "audio" ? t("no_audio_folders") : t("no_media_folders")}</p></div>
{:else}
    <div class="body">
        <div class="folders">
            {#each folders as f (f.id)}
                <button class="folder" class:on={f.id === folderId && !canvaOpen} on:click={() => ((folderId = f.id), (canvaOpen = false))}>
                    <span class="ellipsis">{f.name}</span>
                    {#if counts[f.id] !== undefined}<span class="faint num">{counts[f.id]}</span>{/if}
                </button>
            {/each}
            {#if kind === "media"}
                <span class="sep" aria-hidden="true"></span>
                <button class="folder" class:on={canvaOpen} on:click={() => (canvaOpen = true)}>
                    <span class="ellipsis">Canva</span>
                </button>
            {/if}
        </div>

        {#if canvaOpen}
            <div class="filesCol canvaBox">
                <Canva searchValue={query} />
            </div>
        {:else}
        <div class="filesCol">
        {#if subPath || subfolders.length}
            <div class="crumbs">
                {#if subPath}
                    <button class="chip back" on:click={goUp}>← {t("back")}</button>
                    <span class="faint ellipsis here">{getFileName(subPath)}</span>
                {/if}
                {#each subfolders as sf (sf.path)}
                    <button class="chip" on:click={() => (subPath = sf.path)}>▸ {sf.name}</button>
                {/each}
            </div>
        {/if}
        {#if kind === "media"}
            <div class="mediaBar">
                <span class="faint">{t("media_click_hint")}</span>
                <span class="toggles">
                    <button class="pill" aria-pressed={loop} class:on={loop} title={t("video_only")} on:click={() => (loop = !loop)}>{t("loop")}</button>
                    <button class="pill" aria-pressed={muted} class:on={muted} title={t("video_only")} on:click={() => (muted = !muted)}>{t("muted")}</button>
                </span>
            </div>
            <div class="grid">
                {#each shown as file (file.path)}
                    <SelectElem id="media" data={{ name: file.name, path: file.path, type: file.type }} draggable>
                        <button class="tile" class:sel={file.path === selected} class:live={onScreen.has(file.path)} title={t("media_click_hint")} on:click={() => clickTile(file)} on:contextmenu|preventDefault|stopPropagation={(e) => openMenu(e, file)}>
                            <span class="thumb">{#if thumbs[file.path]}<img src={thumbs[file.path]} alt="" loading="lazy" draggable="false" />{/if}</span>
                            <span class="tileMeta">
                                <span class="ellipsis">{file.name}</span>
                                {#if onScreen.has(file.path)}<span class="liveTag">{t("on_screen")}</span>{/if}
                            </span>
                        </button>
                    </SelectElem>
                {:else}
                    {#if query || !subfolders.length}<p class="empty">{query ? t("no_results") : t("empty_folder")}</p>{/if}
                {/each}
            </div>
        {:else}
            <div class="audioList">
                {#each shown as file (file.path)}
                    <SelectElem id="audio" data={{ path: file.path, name: file.name }} draggable>
                        <div class="audioRow" class:sel={file.path === selected}>
                            <button class="play" aria-label={playing.has(file.path) ? t("stop") : t("play")} on:click={() => togglePlay(file)}>{playing.has(file.path) ? "■" : "▶"}</button>
                            <button class="audioName" on:click={() => (selected = file.path)}>
                                <span class="ellipsis">{file.name}</span>
                                {#if playing.has(file.path)}<span class="liveTag">{t("playing")}</span>{/if}
                            </button>
                            <button class="iconBtn" aria-label={t("add_to_service")} title={t("add_to_service")} disabled={!$activeProject} on:click={() => addToService(file)}>+</button>
                        </div>
                    </SelectElem>
                {:else}
                    {#if query || !subfolders.length}<p class="empty">{query ? t("no_results") : t("empty_folder")}</p>{/if}
                {/each}
            </div>
        {/if}
        </div>

        {/if}

        {#if kind === "media" && canvaOpen}
            <section class="preview" aria-label={t("preview")}>
                {#if $activeCanvaPresentation}
                    {#if $activeCanvaPresentation.thumbnail}
                        <div class="bigThumb"><img src={$activeCanvaPresentation.thumbnail} alt="" draggable="false" /></div>
                    {/if}
                    <h3 class="ellipsis">{$activeCanvaPresentation.presentationName}</h3>
                    {#if $activeCanvaPresentation.slideCount}<p class="faint">{$activeCanvaPresentation.slideCount} {t("slides_many")}</p>{/if}
                    <div class="actions">
                        <button class="btn primary" disabled={!$activeProject || converting} title={$activeProject ? "" : t("pick_service_hint")} on:click={canvaToService}>{converting ? t("canva_converting") : t("add_to_service")}</button>
                    </div>
                {:else}
                    <p class="empty">{t("canva_pick")}</p>
                {/if}
            </section>
        {/if}
    </div>
{/if}

<svelte:window on:keydown={windowKey} on:blur={closeMenu} />

{#if menu}
    <!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
    <div class="menuCatcher" on:click={closeMenu} on:contextmenu|preventDefault|stopPropagation={closeMenu}></div>
    <div class="menu" role="menu" style="left: {menu.x}px; top: {menu.y}px;">
        <button role="menuitem" on:click={menuPreview}>{t("preview_large")}</button>
        <button role="menuitem" disabled={!$activeProject} title={$activeProject ? "" : t("pick_service_hint")} on:click={menuAdd}>{t("add_to_service")}</button>
    </div>
{/if}

{#if previewFile}
    <MediaPreviewPopup
        file={previewFile}
        onScreen={onScreen.has(previewFile.path)}
        on:close={() => (previewFile = null)}
        on:show={() => backgroundNow(previewFile || undefined)}
        on:add={() => {
            addToService(previewFile || undefined)
            previewFile = null
        }}
    />
{/if}

<style>
    .body {
        flex: 1;
        min-height: 0;
        display: flex;
        gap: 16px;
        padding: 0 16px 16px;
    }
    .sep {
        height: 1px;
        background: var(--line);
        margin: 6px 4px;
        flex: none;
    }
    /* FreeShow's Canva browser keeps its own look inside the library */
    .canvaBox {
        overflow: hidden;
        border: 1px solid var(--line);
        border-radius: 12px;
    }
    .folders {
        width: 220px;
        flex: none;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .folder {
        min-height: 44px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        padding: 0 12px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        cursor: pointer;
    }
    .folder:hover {
        background: var(--surface);
    }
    .folder.on {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .filesCol {
        flex: 1;
        min-width: 0;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .crumbs {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px;
        max-height: 96px;
        overflow-y: auto;
        flex: none;
    }
    .chip {
        min-height: 36px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--text);
        font: inherit;
        font-size: 13px;
        cursor: pointer;
    }
    .chip:hover {
        background: var(--surface-2);
    }
    .chip.back {
        border-color: var(--line-strong);
    }
    .here {
        max-width: 240px;
        font-size: 13px;
    }
    .grid {
        flex: 1;
        min-height: 0;
        min-width: 0;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(170px, 1fr));
        gap: 12px;
        align-content: start;
    }
    /* tile radius 12 = thumb radius 8 + padding 4 */
    .tile {
        width: 100%;
        padding: 4px;
        border-radius: 12px;
        border: 1px solid var(--line);
        background: var(--surface);
        color: var(--text);
        font: inherit;
        display: flex;
        flex-direction: column;
        cursor: pointer;
        text-align: left;
    }
    .tile.sel {
        border: 2px solid var(--accent);
        padding: 3px;
    }
    .tile.live {
        border: 2px solid var(--live);
        padding: 3px;
    }
    .thumb,
    .bigThumb {
        aspect-ratio: 16 / 9;
        border-radius: 8px;
        background-color: var(--wall);
        display: block;
        width: 100%;
        overflow: hidden;
    }
    .thumb img,
    .bigThumb img {
        width: 100%;
        height: 100%;
        object-fit: cover;
        display: block;
    }
    .tileMeta {
        display: flex;
        justify-content: space-between;
        gap: 8px;
        padding: 8px 4px 4px;
        font-size: 12px;
        min-width: 0;
    }
    .liveTag {
        color: var(--live-text);
        font-weight: 600;
        font-size: 12px;
        flex: none;
    }
    .audioList {
        flex: 1;
        min-height: 0;
        min-width: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .audioRow {
        display: flex;
        align-items: center;
        gap: 8px;
        border-radius: 8px;
        border: 1px solid transparent;
        padding: 2px 4px;
    }
    .audioRow.sel {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .play,
    .iconBtn {
        width: 44px;
        height: 44px;
        flex: none;
        border-radius: 8px;
        border: none;
        background: var(--surface-2);
        color: var(--text);
        font: inherit;
        cursor: pointer;
    }
    .iconBtn {
        background: transparent;
        font-size: 18px;
        color: var(--text-2);
    }
    .iconBtn:disabled {
        opacity: 0.35;
        cursor: default;
    }
    .audioName {
        flex: 1;
        min-width: 0;
        min-height: 44px;
        border: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        cursor: pointer;
    }
    .preview {
        width: 340px;
        flex: none;
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        box-sizing: border-box;
        overflow-y: auto;
    }
    h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
    }
    .toggles {
        display: flex;
        gap: 8px;
    }
    .mediaBar {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 8px;
        flex: none;
    }
    .menuCatcher {
        position: fixed;
        inset: 0;
        z-index: 90;
    }
    .menu {
        position: fixed;
        z-index: 91;
        min-width: 220px;
        padding: 4px;
        border-radius: 12px;
        border: 1px solid var(--line-strong);
        background: var(--surface);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .menu button {
        min-height: 40px;
        padding: 0 12px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .menu button:hover:not(:disabled),
    .menu button:focus-visible {
        background: var(--surface-2);
        outline: none;
    }
    .menu button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .pill {
        min-height: 36px;
        padding: 0 12px;
        border-radius: 999px;
        border: 1px solid var(--line-strong);
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
    }
    .pill.on {
        border-color: var(--accent-line);
        background: var(--accent-soft);
        color: var(--accent);
    }
    .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: auto;
    }
    button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .faint {
        color: var(--text-3);
        font-size: 12px;
    }
    .num {
        font-variant-numeric: tabular-nums;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        min-width: 0;
    }
    .empty {
        color: var(--text-2);
        padding: 16px 12px;
    }
    .emptyState {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-2);
        padding: 16px;
        text-align: center;
    }
</style>
