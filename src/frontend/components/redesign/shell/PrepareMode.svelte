<script lang="ts">
    // Preparar: pick or make a service, put it in order, look at each song before Sunday.
    import { _show } from "../../helpers/shows"
    import { loadShows } from "../../helpers/setShow"
    import { activeProject, activeShow, outputs, projects, shows, showsCache, stageShows, styles } from "../../../stores"
    import { applyReadableTheme, isReadableApplied, removeReadableTheme } from "../themes/readableTheme"
    import { projectorSetupOutput } from "../projectors/projectorSetup"
    import PlaybackSyncPanel from "../../playback/PlaybackSyncPanel.svelte"
    import Rundown from "./Rundown.svelte"
    import ServiceTree from "./ServiceTree.svelte"
    import SlideGrid from "./SlideGrid.svelte"
    import { arrangement, kindOf, slideCards } from "./rundownModel"
    import { openClassic, setMode, t } from "./shell"
    import { goLiveWith } from "./live"

    $: projectId = $activeProject || ""
    $: items = $projects[projectId]?.shows || []
    let selected = -1
    // a different service starts at its first item
    let shownProject = ""
    $: if (projectId !== shownProject) {
        shownProject = projectId
        selected = items.length ? 0 : -1
    }
    $: if (selected >= items.length || (selected < 0 && items.length)) selected = items.length ? 0 : -1

    // load the songs of the service so their slides and counts can be shown
    $: if (items.length) loadShows(items.filter((i) => (i.type || "show") === "show").map((i) => i.id))

    $: item = selected >= 0 ? items[selected] : null
    $: show = item ? $showsCache[item.id] : null
    $: kind = kindOf(item, show)
    $: ref = show && item ? _show(item.id).layouts("active").ref()[0] || [] : []
    $: cards = slideCards(show, ref)
    $: chips = arrangement(cards, ref)

    // the playback panel works on the active show, so the song on screen here is the active one
    // (only when the item changes here, so the library or the editor can still pick another song)
    let activeFor = ""
    $: itemKey = item ? `${projectId}:${selected}:${item.id}` : ""
    $: if (itemKey !== activeFor) {
        activeFor = itemKey
        if (item && (item.type || "show") === "show" && $activeShow?.id !== item.id) activeShow.set({ id: item.id, type: "show", index: selected, project: projectId } as any)
    }
    $: playbackCount = Object.keys(show?.playbackSyncs || {}).length
    let playbackOpen = false

    function select(i: number) {
        selected = i
        const it = items[i]
        if (it && (it.type || "show") === "show") activeShow.set({ id: it.id, type: "show", index: i, project: projectId } as any)
    }

    // LYRICS LOOK ("duas linhas com faixa")
    $: readable = $styles && $outputs && isReadableApplied()
    function toggleReadable() {
        if (readable) removeReadableTheme()
        else applyReadableTheme()
    }

    // SCREENS
    $: screenOutputs = Object.entries($outputs).filter(([, o]) => !o.stageOutput && !(o.blendGroup && o.blendGroup.index > 0))
    $: stageOutputs = Object.values($outputs).filter((o) => o.stageOutput)
    $: blendCount = (o: any) => o.blendGroup?.members?.length || 0
</script>

<div class="prepare">
    <aside class="col tree">
        <ServiceTree />
    </aside>

    <aside class="col list">
        <div class="serviceHead">
            <h1 class="ellipsis">{$projects[projectId]?.name || t("no_service_open")}</h1>
        </div>
        <Rundown {projectId} {selected} editable on:select={(e) => select(e.detail)} />
    </aside>

    <main class="col detail">
        {#if item}
            <div class="itemHead">
                <div class="titles">
                    <span class="kind">{t("kind_" + kind)} · {selected + 1} {t("of")} {items.length}</span>
                    <h2 class="ellipsis">{$shows[item.id]?.name || item.name || item.id}</h2>
                </div>
                <div class="actions">
                    {#if kind === "song" || kind === "scripture"}
                        <button class="btn" on:click={() => openClassic("edit")}>{t("edit")}</button>
                    {/if}
                    <button class="btn primary" on:click={() => goLiveWith(projectId, selected)}>{t("show_now")}</button>
                </div>
            </div>
            {#if chips.length > 1}
                <div class="chips" aria-label={t("arrangement")}>
                    {#each chips as chip}
                        <span class="chip" title={chip.name}>{chip.label}</span>
                    {/each}
                </div>
            {/if}
            {#if kind === "song"}
                <section class="playbackBox">
                    <button class="playbackHead" aria-expanded={playbackOpen} on:click={() => (playbackOpen = !playbackOpen)}>
                        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" /></svg>
                        <span class="pbTitle">{t("playback_title")}</span>
                        <span class="muted">{playbackCount ? `${playbackCount} ${playbackCount === 1 ? t("playback_one") : t("playback_many")}` : t("playback_none")}</span>
                        <span class="chev" aria-hidden="true">{playbackOpen ? "▾" : "▸"}</span>
                    </button>
                    {#if playbackOpen}
                        <div class="playbackBody">
                            <p class="muted">{t("playback_help")}</p>
                            <PlaybackSyncPanel />
                        </div>
                    {/if}
                </section>
            {/if}
            {#if kind === "song" || kind === "scripture"}
                <SlideGrid {cards} interactive={false} />
            {:else}
                <p class="muted">{t("not_a_song")}</p>
            {/if}
        {:else}
            <div class="emptyState">
                <h2>{projectId ? t("empty_service") : t("pick_service")}</h2>
                <p class="muted">{t("prepare_hint")}</p>
            </div>
        {/if}
    </main>

    <aside class="col screens">
        <section class="card">
            <h3>{t("screens")}</h3>
            {#each screenOutputs as [id, o] (id)}
                <div class="screenRow">
                    <span class="dot" class:on={o.enabled} aria-hidden="true"></span>
                    <span class="ellipsis">{o.name}{blendCount(o) ? ` · ${blendCount(o)} ${t("projectors")}` : ""}</span>
                </div>
            {/each}
            {#each stageOutputs as o}
                <div class="screenRow">
                    <span class="dot" class:on={o.enabled} aria-hidden="true"></span>
                    <span class="ellipsis">{o.name} · {$stageShows[o.stageOutput || ""]?.name || t("stage")}</span>
                </div>
            {/each}
            <button class="btn" on:click={() => projectorSetupOutput.set(screenOutputs[0]?.[0] || "_")}>{t("setup_projectors")}</button>
        </section>
        <section class="card">
            <h3>{t("lyrics_look")}</h3>
            <p class="muted">{t("lyrics_look_text")}</p>
            <button class="btn" class:primary={!readable} aria-pressed={readable} on:click={toggleReadable}>{readable ? t("lyrics_look_off") : t("lyrics_look_on")}</button>
        </section>
        <section class="card">
            <h3>{t("when_ready")}</h3>
            <p class="muted">{t("when_ready_text")}</p>
            <button class="btn primary" disabled={!items.length} on:click={() => setMode("live")}>{t("go_live")}</button>
        </section>
    </aside>
</div>

<style>
    .playbackBox {
        border: 1px solid var(--line);
        border-radius: 12px;
        background: var(--surface);
        margin-bottom: 16px;
        flex: none;
    }
    .playbackHead {
        width: 100%;
        min-height: 48px;
        display: flex;
        align-items: center;
        gap: 10px;
        padding: 0 14px;
        background: transparent;
        border: none;
        color: var(--text);
        font: inherit;
        font-size: 14px;
        cursor: pointer;
        text-align: left;
        border-radius: 12px;
    }
    .playbackHead:hover {
        background: var(--surface-2);
    }
    .playbackHead:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .pbTitle {
        font-weight: 600;
    }
    .chev {
        margin-left: auto;
        color: var(--text-2);
    }
    .playbackBody {
        padding: 0 14px 14px;
    }
    .playbackBody p {
        margin: 0 0 10px;
        font-size: 13px;
    }
    .prepare {
        flex: 1;
        min-height: 0;
        display: flex;
    }
    .col {
        min-height: 0;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 16px;
        padding: 16px;
    }
    .tree {
        width: 272px;
        flex: none;
        border-right: 1px solid var(--line);
        background: var(--bg-deep);
    }
    .list {
        width: 320px;
        flex: none;
        border-right: 1px solid var(--line);
    }
    .detail {
        flex: 1;
        min-width: 0;
        padding: 24px;
        overflow-y: auto;
    }
    .screens {
        width: 300px;
        flex: none;
        border-left: 1px solid var(--line);
    }
    .serviceHead h1 {
        margin: 0;
        font-size: 20px;
        font-weight: 600;
    }
    .itemHead {
        display: flex;
        align-items: flex-end;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
    }
    .titles {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }
    .kind {
        font-size: 12px;
        color: var(--text-3);
    }
    h2 {
        margin: 0;
        font-size: 28px;
        font-weight: 600;
    }
    h3 {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
    }
    .actions {
        display: flex;
        gap: 8px;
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
    .card {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .screenRow {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        min-height: 24px;
    }
    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--line-strong);
        flex: none;
    }
    .dot.on {
        background: var(--ok);
    }
    .emptyState {
        margin: auto;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 8px;
        max-width: 420px;
    }
    .emptyState h2 {
        font-size: 20px;
    }
    .muted {
        color: var(--text-2);
        line-height: 1.5;
        margin: 0;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
