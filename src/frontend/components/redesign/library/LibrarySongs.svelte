<script lang="ts">
    // Library › Músicas: the song list (title, artist, key, last used) and a preview of the selected one.
    import { activeProject, activeShow, projects, shows, showsCache, textCache } from "../../../stores"
    import { history } from "../../helpers/history"
    import { clone } from "../../helpers/array"
    import { loadShows } from "../../helpers/setShow"
    import { _show } from "../../helpers/shows"
    import { startShow } from "../../helpers/showActions"
    import SelectElem from "../../system/SelectElem.svelte"
    import { showMetaCache } from "../search/metaStore"
    import { searchLibrary } from "../search/searchModel"
    import { arrangement, slideCards } from "../shell/rundownModel"
    import { deleteSongs, openClassic, t } from "../shell/shell"
    import { relativeDay } from "./library"

    export let query = ""

    $: all = Object.entries($shows)
        .filter(([, s]) => s && !s.private)
        .map(([id, s]) => ({ id, ...s }))
    // with a query: the same search as Ctrl+F (titles, a phrase of the lyrics, artists); without: most recently used first
    $: list = query.trim()
        ? (() => {
              const r = searchLibrary({ query, shows: all as any, text: $textCache || {}, meta: $showMetaCache || {} })
              const ids = [...r.titles.map((a) => a.id), ...r.lyrics.map((a) => a.id), ...r.artists.flatMap((a) => a.showIds)]
              return [...new Set(ids)].map((id) => all.find((s) => s.id === id)).filter(Boolean) as typeof all
          })()
        : [...all].sort((a, b) => (b.timestamps?.used || b.timestamps?.modified || 0) - (a.timestamps?.used || a.timestamps?.modified || 0))

    $: inService = new Set(($projects[$activeProject || ""]?.shows || []).map((i) => i.id))

    let selectedId = ""
    $: if (!selectedId && list.length) selectedId = list[0].id
    $: if (selectedId) loadShows([selectedId])
    $: show = $showsCache[selectedId]
    $: ref = show ? _show(selectedId).layouts("active").ref()[0] || [] : []
    $: cards = slideCards(show, ref)
    $: chips = arrangement(cards, ref)
    $: meta = ($showMetaCache || {})[selectedId] || {}

    function addToService(id: string) {
        const projectId = $activeProject
        if (!projectId || !$projects[projectId]) return
        const items = clone($projects[projectId].shows || [])
        items.push({ id })
        history({ id: "UPDATE", newData: { key: "shows", data: items }, oldData: { id: projectId }, location: { page: "show", id: "project_key" } })
    }
    function edit(id: string) {
        activeShow.set({ id, type: "show" } as any)
        openClassic("edit")
    }
</script>

<div class="body">
    <div class="list" role="grid" aria-label={t("tab_songs")}>
        <div class="head" role="row">
            <span>{t("col_title")}</span><span>{t("col_artist")}</span><span>{t("col_key")}</span><span>{t("col_used")}</span><span></span>
        </div>
        {#each list.slice(0, 300) as song (song.id)}
            {@const m = ($showMetaCache || {})[song.id] || {}}
            <SelectElem id="show_drawer" data={{ id: song.id }} draggable>
                <button class="row" class:selected={selectedId === song.id} role="row" on:click={() => (selectedId = song.id)} on:dblclick={() => startShow(song.id)}>
                    <span class="title">{song.name}</span>
                    <span class="muted ellipsis">{m.artist || m.author || "—"}</span>
                    <span class="muted num">{m.key || "—"}</span>
                    <span class="faint">{relativeDay(song.timestamps?.used, t)}</span>
                    {#if inService.has(song.id)}<span class="tag">{t("in_service")}</span>{:else}<span></span>{/if}
                </button>
            </SelectElem>
        {:else}
            <p class="empty">{query ? t("no_results") : t("no_songs")}</p>
        {/each}
    </div>

    <section class="preview" aria-label={t("preview")}>
        {#if show}
            <div class="titles">
                <h3 class="ellipsis">{show.name}</h3>
                <span class="faint">{[meta.artist || meta.author, meta.key ? t("col_key") + " " + meta.key : "", chips.length + " " + t("parts")].filter(Boolean).join(" · ")}</span>
            </div>
            {#if chips.length}
                <div class="chips">
                    {#each chips as chip}<span class="chip" title={chip.name}>{chip.label}</span>{/each}
                </div>
            {/if}
            <div class="slides">
                {#each cards.slice(0, 3) as card (card.index)}
                    <div class="slide"><span>{card.text || "—"}</span></div>
                {/each}
            </div>
            <div class="actions">
                <button class="btn primary" disabled={!$activeProject} title={$activeProject ? "" : t("open_in_prepare")} on:click={() => addToService(selectedId)}>{t("add_to_service")}</button>
                <button class="btn" on:click={() => startShow(selectedId)}>{t("show_now")}</button>
                <button class="btn" on:click={() => edit(selectedId)}>{t("edit")}</button>
                <button class="btn danger" disabled={!!$shows[selectedId]?.locked} title={$shows[selectedId]?.locked ? t("song_locked") : t("delete_song_hint")} on:click={() => deleteSongs([selectedId])}>{t("delete_song")}</button>
            </div>
        {:else}
            <p class="empty">{t("pick_song")}</p>
        {/if}
    </section>
</div>

<style>
    .body {
        flex: 1;
        min-height: 0;
        display: flex;
        gap: 16px;
        padding: 0 16px 16px;
    }
    .list {
        flex: 1;
        min-width: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .head,
    .row {
        display: grid;
        grid-template-columns: 2fr 1.4fr 56px 120px 88px;
        gap: 12px;
        align-items: center;
    }
    .head {
        padding: 0 12px 8px;
        font-size: 12px;
        color: var(--text-3);
        position: sticky;
        top: 0;
        background: var(--drawer-bg);
        z-index: 1;
    }
    .row {
        width: 100%;
        min-height: 48px;
        padding: 0 12px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        cursor: pointer;
    }
    .row:hover {
        background: var(--surface);
    }
    .row.selected {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .row:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .title {
        font-weight: 500;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .muted {
        color: var(--text-2);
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
    }
    .tag {
        font-size: 12px;
        font-weight: 600;
        color: var(--accent);
    }
    .preview {
        width: 400px;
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
    .titles {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }
    h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
    }
    .chips {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
    }
    .chip {
        min-width: 32px;
        height: 32px;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        color: var(--text-2);
        font-size: 12px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        box-sizing: border-box;
    }
    .slides {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 8px;
    }
    .slide {
        aspect-ratio: 16 / 9;
        border-radius: 8px;
        background: var(--wall);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 8px;
        box-sizing: border-box;
        overflow: hidden;
    }
    .slide span {
        color: #fff;
        font-size: 11px;
        line-height: 1.35;
        text-align: center;
        white-space: pre-line;
        display: -webkit-box;
        -webkit-line-clamp: 4;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        margin-top: auto;
    }
    .empty {
        color: var(--text-2);
        padding: 16px 12px;
    }
</style>
