<script lang="ts">
    // The one live screen, ProPresenter style: services and the service order on the left (both editable,
    // the order changes during the service), the open item's slides in the middle (click = on screen),
    // what is on screen on the right. Opening an item never puts it on screen; only a slide click does.
    import { onDestroy } from "svelte"
    import { activeProject, activeShow, activeTimers, outputs, projects, shows, showsCache, timers } from "../../../stores"
    import { clearAudio } from "../../../audio/audioFading"
    import { pauseTimerById } from "../../actions/apiHelper"
    import { getCurrentTimerValue } from "../../drawer/timers/timers"
    import { _show } from "../../helpers/shows"
    import { loadShows } from "../../helpers/setShow"
    import { joinTimeBig } from "../../helpers/time"
    import { startTimerById } from "../../helpers/timerTick"
    import { clearAll, clearBackground, clearOverlays, clearSlide } from "../../output/clear"
    import PreviewOutput from "../../output/preview/PreviewOutput.svelte"
    import { openSession, resumeFollowing, stopFollowing, syncClock, syncSession } from "../../playback/playbackSync"
    import { formatTime } from "../../playback/syncMath"
    import { itemRecording, playSetlist, setItemRecording, setlistRun } from "../../playback/setlistPlayer"
    import PlaybackSyncPanel from "../../playback/PlaybackSyncPanel.svelte"
    import Rundown from "./Rundown.svelte"
    import ServiceTree from "./ServiceTree.svelte"
    import SlideGrid from "./SlideGrid.svelte"
    import { liveOutputId, liveSlide, openItem, showSlide } from "./live"
    import { arrangement, chipAt, kindOf, nextIndex, slideCards } from "./rundownModel"
    import { openClassic, t } from "./shell"

    $: projectId = $activeProject || ""
    $: items = $projects[projectId]?.shows || []
    $: if (items.length) loadShows(items.filter((i) => (i.type || "show") === "show").map((i) => i.id))

    // what is on screen
    $: out = liveSlide($outputs)
    $: outputId = liveOutputId($outputs)
    // the rundown row on screen: the open item if it is the one on screen, else the first item with that song
    $: liveRow = !out?.id ? -1 : items[$activeShow?.index ?? -1]?.id === out.id ? ($activeShow?.index ?? -1) : items.findIndex((i) => i.id === out?.id)

    // the item whose slides are shown: the open one
    $: selected = $activeShow?.index ?? -1
    $: item = selected >= 0 ? items[selected] : null
    $: showId = item?.id || ""
    $: show = $showsCache[showId]
    $: kind = kindOf(item, show)
    $: layoutId = show?.settings?.activeLayout || ""
    $: ref = show ? _show(showId).layouts("active").ref()[0] || [] : []
    $: cards = slideCards(show, ref)
    $: chips = arrangement(cards, ref)
    $: liveIndex = out?.id === showId && (!out.layout || out.layout === layoutId) ? (out.index ?? -1) : -1
    $: next = liveIndex >= 0 ? nextIndex(cards, liveIndex) : -1
    $: liveChip = chipAt(chips, liveIndex)
    $: nextText = next >= 0 ? cards[next]?.text : ""

    function pick(index: number) {
        if (!showId) return
        showSlide(showId, index, layoutId)
    }

    // PLAYBACK (the YouTube playback recording, when its player is open for this song)
    $: playback = $syncSession && $syncSession.showId === showId ? $syncSession : null
    // recordings this song has, to open one when none is playing
    $: recordings = Object.entries(($showsCache[showId] as any)?.playbackSyncs || {}).map(([id, s]: [string, any]) => ({ id, name: s.name || "YouTube" }))
    // the recording this item plays in the setlist (re-read when the song or the service changes)
    $: setlistChoice = $showsCache && $projects && item ? itemRecording(item as any) : null

    // RECORDING (the playback panel, in a sheet over the right column; it works on the open song)
    let recordOpen = false
    $: if (kind !== "song") recordOpen = false
    $: recordingCount = recordings.length

    // TIMERS
    let now = new Date()
    const tick = setInterval(() => (now = new Date()), 500)
    onDestroy(() => clearInterval(tick))
    $: timerList = Object.entries($timers)
        .filter(([, tm]) => tm && tm.type !== "clock")
        .slice(0, 3)
    $: running = (id: string) => $activeTimers.some((a) => a.id === id && !a.paused)
    $: timerValue = (id: string) => {
        const timer = $timers[id]
        if (!timer) return "--:--"
        // now is read so the value refreshes every half second
        return joinTimeBig(getCurrentTimerValue(timer, { id }, now), false)
    }
</script>

<div class="live">
    <aside class="col list">
        <div class="services">
            <ServiceTree />
        </div>
        <div class="order">
            <div class="serviceHead">
                <h1 class="ellipsis">{$projects[projectId]?.name || t("no_service_open")}</h1>
            </div>
            <Rundown {projectId} selected={selected} live={liveRow} editable on:select={(e) => openItem(projectId, e.detail)} />
        </div>
    </aside>

    <main class="col center">
        {#if item}
            <div class="itemHead">
                <div class="titles">
                    <span class="kind">{t("kind_" + kind)} · {selected + 1} {t("of")} {items.length}</span>
                    <h2 class="ellipsis">{$shows[showId]?.name || item.name || showId}</h2>
                </div>
                {#if kind === "song" || kind === "scripture"}
                    <div class="itemActions">
                        {#if kind === "song"}
                            <button class="btn" aria-pressed={recordOpen} class:on={recordOpen} on:click={() => (recordOpen = !recordOpen)}>
                                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" /></svg>
                                {t("record_playback")}{recordingCount ? ` · ${recordingCount}` : ""}
                            </button>
                        {/if}
                        <button class="btn" title={t("edit_hint")} on:click={() => openClassic("edit")}>{t("edit")}</button>
                    </div>
                {/if}
                {#if chips.length > 1}
                    <div class="chips" aria-label={t("arrangement")}>
                        {#each chips as chip, i}
                            <button class="chip" class:done={liveChip >= 0 && i < liveChip} class:on={i === liveChip} title={chip.name} on:click={() => pick(chip.start)}>{chip.label}</button>
                        {/each}
                    </div>
                {/if}
            </div>

            {#if playback}
                <div class="playback">
                    <span class="pbState" class:following={playback.mode === "following"}>
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" /></svg>
                        {t("playback_" + playback.mode)}
                    </span>
                    <div class="bar" aria-hidden="true"><div class="fill" style="width: {$syncClock.duration ? ($syncClock.time / $syncClock.duration) * 100 : 0}%;"></div></div>
                    <span class="num muted">{formatTime($syncClock.time)} / {formatTime($syncClock.duration)}</span>
                    {#if playback.mode === "following"}
                        <button class="btn" on:click={stopFollowing}>{t("take_control")}</button>
                    {:else if playback.mode === "manual"}
                        <button class="btn" on:click={resumeFollowing}>{t("resume_following")}</button>
                    {/if}
                </div>
            {:else if recordings.length}
                <div class="playback">
                    <span class="pbState">
                        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M3 12h2M7 8v8M11 5v14M15 9v6M19 11v2" /></svg>
                        {t("playback_title")}
                    </span>
                    {#each recordings as rec (rec.id)}
                        <button class="btn" on:click={() => openSession(showId, rec.id)}>▶ {rec.name}</button>
                    {/each}
                    {#if setlistChoice && !$setlistRun}
                        <button class="btn primary" on:click={() => playSetlist(projectId, selected)}>{t("setlist_play_from_here")}</button>
                    {/if}
                    {#if recordings.length > 1}
                        <label class="muted setlistPick">
                            {t("setlist_version")}
                            <select value={setlistChoice || ""} on:change={(e) => setItemRecording(projectId, selected, e.currentTarget.value)}>
                                {#each recordings as rec (rec.id)}
                                    <option value={rec.id}>{rec.name}</option>
                                {/each}
                            </select>
                        </label>
                    {/if}
                </div>
            {/if}

            {#if kind === "song" || kind === "scripture"}
                <SlideGrid {cards} live={liveIndex} {next} on:pick={(e) => pick(e.detail)} />
                <p class="muted keys">{t("keys_hint")}</p>
            {:else}
                <p class="muted">{t("not_a_song_live")}</p>
            {/if}
        {:else}
            <div class="emptyState">
                <h2>{projectId ? t("pick_item") : t("no_service_open")}</h2>
                <p class="muted">{projectId ? t("live_hint") : t("pick_service_hint")}</p>
            </div>
        {/if}
    </main>

    <aside class="col outputs">
        <section class="stack">
            <div class="labelRow"><span class="onScreen">{t("on_screen")}</span></div>
            <div class="preview" class:active={!!out}>
                {#if outputId}
                    <PreviewOutput {outputId} disableTransitions />
                {:else}
                    <span class="muted">{t("no_output")}</span>
                {/if}
            </div>
        </section>
        <section class="stack">
            <div class="labelRow"><span class="nextLabel">{t("next")}</span></div>
            <div class="nextBox">{nextText || "—"}</div>
        </section>

        <div class="clearGrid">
            <button class="btn" on:click={() => clearSlide()}>{t("clear_text")}</button>
            <button class="btn" on:click={() => clearBackground()}>{t("clear_background")}</button>
            <button class="btn" on:click={() => clearOverlays()}>{t("clear_overlays")}</button>
            <button class="btn" on:click={() => clearAudio("", { clearPlaylist: true, commonClear: true })}>{t("stop_audio")}</button>
            <button class="btn danger wide" on:click={() => clearAll(true)}>{t("clear_all")}</button>
        </div>

        {#if recordOpen && item}
            <section class="recordSheet" aria-label={t("record_playback")}>
                <div class="sheetHead">
                    <h3>{t("record_playback")}</h3>
                    <button class="iconBtn" aria-label={t("close")} on:click={() => (recordOpen = false)}>×</button>
                </div>
                <p class="muted small">{t("playback_help")}</p>
                <PlaybackSyncPanel />
            </section>
        {/if}

        {#if timerList.length}
            <section class="card">
                <h3>{t("timers")}</h3>
                {#each timerList as [id, timer] (id)}
                    <div class="timerRow">
                        <span class="ellipsis">{timer.name}</span>
                        <span class="num timerValue">{timerValue(id)}</span>
                        {#if running(id)}
                            <button class="iconBtn" aria-label={t("pause")} on:click={() => pauseTimerById(id)}>❚❚</button>
                        {:else}
                            <button class="iconBtn" aria-label={t("start")} on:click={() => startTimerById(id)}>▶</button>
                        {/if}
                    </div>
                {/each}
            </section>
        {/if}
    </aside>
</div>



<style>
    .live {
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
    .list {
        width: 320px;
        flex: none;
        border-right: 1px solid var(--line);
        padding: 0;
        gap: 0;
    }
    /* services above, the open service's order below (it gets the rest of the height) */
    .services {
        flex: 0 1 auto;
        max-height: 40%;
        min-height: 120px;
        padding: 16px 16px 8px;
        border-bottom: 1px solid var(--line);
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }
    .services :global(.tree) {
        flex: 1;
        min-height: 0;
        height: auto;
    }
    .order {
        flex: 1;
        min-height: 0;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;
    }
    .itemActions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }
    .itemActions .btn.on {
        border-color: var(--accent);
        background: var(--accent-soft);
        color: var(--accent-text);
    }
    .outputs {
        position: relative;
    }
    /* the recording panel covers the right column while it is open */
    .recordSheet {
        position: absolute;
        inset: 0;
        z-index: 2;
        background: var(--bg);
        padding: 16px;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
        box-sizing: border-box;
    }
    .sheetHead {
        display: flex;
        align-items: center;
        justify-content: space-between;
    }
    .small {
        font-size: 13px;
    }
    .center {
        flex: 1;
        min-width: 0;
        padding: 24px;
        overflow-y: auto;
    }
    .outputs {
        width: 360px;
        flex: none;
        border-left: 1px solid var(--line);
        overflow-y: auto;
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
    .chips {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
    }
    .chip {
        min-width: 44px;
        height: 44px;
        padding: 0 8px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-size: 12px;
        font-weight: 600;
        cursor: pointer;
        transition:
            transform 150ms var(--ease),
            background-color 150ms var(--ease);
    }
    .chip.done {
        border-color: transparent;
        background: var(--surface-2);
        color: var(--text-3);
    }
    .chip.on {
        border-color: var(--live);
        background: var(--live);
        color: var(--live-ink);
    }
    .chip:active {
        transform: scale(0.97);
    }
    .chip:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .playback {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 12px;
        padding: 8px 8px 8px 16px;
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
    }
    .setlistPick {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .setlistPick select {
        background: var(--surface-2, #1f2228);
        color: inherit;
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 4px 8px;
    }
    .pbState {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
        color: var(--text-2);
    }
    .pbState.following {
        color: var(--ok);
    }
    .bar {
        flex: 1 1 160px;
        height: 4px;
        border-radius: 2px;
        background: var(--line);
        position: relative;
        overflow: hidden;
    }
    .fill {
        position: absolute;
        inset: 0 auto 0 0;
        background: var(--accent);
    }
    .stack {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .labelRow {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        font-weight: 600;
    }
    .onScreen {
        color: var(--live-text);
    }
    .nextLabel {
        color: var(--accent);
    }
    .preview {
        aspect-ratio: 16 / 9;
        border-radius: 8px;
        border: 2px solid var(--line-strong);
        background: #000;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
    }
    .preview.active {
        border-color: var(--live);
    }
    .preview > :global(*) {
        width: 100%;
        height: 100%;
    }
    .nextBox {
        min-height: 64px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: var(--wall);
        color: #d8dce6;
        padding: 12px;
        font-size: 14px;
        line-height: 1.4;
        white-space: pre-line;
        text-align: center;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .clearGrid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
    }
    .clearGrid .btn {
        justify-content: center;
    }
    .wide {
        grid-column: span 2;
        min-height: 48px;
    }
    .card {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .timerRow {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .timerRow .ellipsis {
        flex: 1;
    }
    .timerValue {
        font-size: 20px;
        font-weight: 600;
    }
    .iconBtn {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: var(--surface-2);
        color: var(--text);
        font: inherit;
        cursor: pointer;
    }
    .iconBtn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .keys {
        font-size: 12px;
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
    .num {
        font-variant-numeric: tabular-nums;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
