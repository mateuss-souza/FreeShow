<script lang="ts">
    // RemoteShow › Ao vivo: run the service from a phone or tablet.
    // Phone: what is on screen, big previous/next, then tabs (slides, service, more).
    // Tablet (wide): service | slides | on screen side by side.
    import { onDestroy, onMount } from "svelte"
    import { translate } from "../../util/helpers"
    import { dictionary } from "../../util/stores"
    import { api, formatSeconds, loadServices, openItem, pickService, playback, refresh, remoteMode, remoteState, runTimer, services, setlist, showSlide } from "./liveRemote"

    const t = (key: string, fallback: string) => translate("redesign.shell_" + key, $dictionary, fallback)

    let tab: "slides" | "service" | "more" = "slides"
    let picking = false

    onMount(refresh)
    const poll = setInterval(refresh, 1000)
    onDestroy(() => clearInterval(poll))

    $: s = $remoteState
    $: open = s?.open || null
    $: playableCount = s?.service?.items.filter((i) => i.recording).length || 0
    $: run = s?.setlist || null

    function choose(index: number) {
        openItem(index)
        tab = "slides"
    }
    function openPicker() {
        loadServices()
        picking = true
    }
    function choosePicked(id: string) {
        pickService(id)
        picking = false
        tab = "service"
    }

    // keyboard (tablets with a keyboard, or a presenter clicker)
    function keydown(e: KeyboardEvent) {
        if ((e.target as HTMLElement)?.closest("input, textarea")) return
        if ([" ", "ArrowRight", "PageDown"].includes(e.key)) {
            e.preventDefault()
            api("next_slide")
        } else if (["ArrowLeft", "PageUp"].includes(e.key)) {
            e.preventDefault()
            api("previous_slide")
        }
    }
</script>

<svelte:window on:keydown={keydown} />

<div class="remote">
    <header>
        <button class="service" on:click={openPicker} aria-haspopup="dialog">
            <span class="label">{t("rundown", "Service order")}</span>
            <span class="name">{s?.service?.name || t("no_service_open", "No service open")}</span>
        </button>
        <button class="link" on:click={() => remoteMode.set("full")}>{t("remote_full", "Full remote")}</button>
    </header>

    <!-- setlist: the whole service plays its YouTube playbacks in a row, slides following each video -->
    {#if run}
        <section class="setlist on" aria-label={t("setlist", "Setlist")}>
            <div class="setlistInfo">
                <span class="tag liveText">{t("setlist", "Setlist")} · {run.index + 1}/{s?.service?.items.length || 0}</span>
                <span class="setlistSong">{run.song}</span>
                <span class="muted small">
                    {#if run.loading}{t("setlist_loading", "Loading the video…")}{:else}{formatSeconds(run.time)} / {formatSeconds(run.duration)}{#if run.mode === "manual"} · {t("playback_manual", "Manual control")}{/if}{/if}
                </span>
            </div>
            <div class="setlistButtons">
                <button class="round" aria-label={t("previous", "Previous")} on:click={() => setlist("previous")}>⏮</button>
                {#if run.playing}
                    <button class="round main" aria-label={t("pause", "Pause")} on:click={() => setlist("pause")}>❚❚</button>
                {:else}
                    <button class="round main" aria-label={t("setlist_resume", "Play")} on:click={() => setlist("resume")}>▶</button>
                {/if}
                <button class="round" aria-label={t("setlist_next_song", "Next song")} on:click={() => setlist("next")}>⏭</button>
                <button class="round danger" aria-label={t("setlist_stop", "Stop the setlist")} on:click={() => setlist("stop")}>■</button>
            </div>
        </section>
    {:else if playableCount}
        <section class="setlist">
            <button class="btn primary wide" on:click={() => setlist("play")}>▶ {t("setlist_play", "Play the setlist")}</button>
            <span class="muted small">{playableCount} {t("setlist_with_recording", "songs with a YouTube recording")}</span>
        </section>
    {/if}

    <div class="body">
        <!-- service (tablet: always visible; phone: a tab) -->
        <section class="pane servicePane" class:show={tab === "service"} aria-label={t("rundown", "Service order")}>
            {#if s?.service?.items.length}
                <ol class="items">
                    {#each s.service.items as item (item.index)}
                        <li>
                            <div class="itemRow">
                                <button class="item" class:live={s.liveRow === item.index} class:open={open?.index === item.index} on:click={() => choose(item.index)}>
                                    <span class="itemName">{item.name}</span>
                                    {#if run?.index === item.index}<span class="state liveText">{t("setlist_playing", "Playing")}</span>
                                    {:else if s.liveRow === item.index}<span class="state liveText">{t("live", "Live")}</span>{/if}
                                </button>
                                {#if item.recording}
                                    <button class="round" aria-label={t("setlist_play_from_here", "Play the setlist from here")} title={t("setlist_play_from_here", "Play the setlist from here")} on:click={() => setlist("play", item.index)}>▶</button>
                                {/if}
                            </div>
                        </li>
                    {/each}
                </ol>
            {:else if s?.service}
                <p class="muted">{t("empty_service", "This service is still empty")}</p>
            {:else}
                <p class="muted">{t("open_in_prepare", "Pick a service in the list on the left.")}</p>
                <button class="btn" on:click={openPicker}>{t("services_events", "Services and events")}</button>
            {/if}
        </section>

        <!-- slides of the open song -->
        <section class="pane slidesPane" class:show={tab === "slides"} aria-label={open?.name || ""}>
            {#if open}
                <h2>{open.name}</h2>
                {#if open.chips.length > 1}
                    <div class="chips">
                        {#each open.chips as chip}
                            <button class="chip" class:on={open.live >= chip.start && open.live <= chip.end} on:click={() => showSlide(chip.start)}>{chip.label}</button>
                        {/each}
                    </div>
                {/if}
                <div class="slides">
                    {#each open.slides as slide (slide.index)}
                        <button class="slide" class:live={slide.index === open.live} class:next={slide.index === open.next} class:disabled={slide.disabled} on:click={() => showSlide(slide.index)}>
                            <span class="slideText">{slide.text || "—"}</span>
                            <span class="slideMeta">{slide.group}</span>
                        </button>
                    {/each}
                </div>
            {:else}
                <p class="muted">{t("pick_item", "Pick an item of the service")}</p>
                <button class="btn" on:click={() => (tab = "service")}>{t("rundown", "Service order")}</button>
            {/if}
        </section>

        <!-- on screen, next, clears, timers -->
        <section class="pane morePane" class:show={tab === "more"}>
            <div class="screen" class:on={!!s?.live}>
                <span class="tag liveText">{t("on_screen", "On screen")}</span>
                <p class="screenText">{s?.live?.text || "—"}</p>
                {#if s?.live?.song}<span class="muted small">{s.live.song}{s.live.group ? " · " + s.live.group : ""}</span>{/if}
            </div>
            <div class="nextBox">
                <span class="tag nextText">{t("next", "Next")}</span>
                <p>{s?.nextText || "—"}</p>
            </div>

            {#if s?.playback}
                <div class="card">
                    <span>{t("playback_" + s.playback.mode, s.playback.mode)} · {formatSeconds(s.playback.time)} / {formatSeconds(s.playback.duration)}</span>
                    {#if s.playback.mode === "following"}
                        <button class="btn" on:click={() => playback("take")}>{t("take_control", "Take control")}</button>
                    {:else if s.playback.mode === "manual"}
                        <button class="btn" on:click={() => playback("resume")}>{t("resume_following", "Follow the playback again")}</button>
                    {/if}
                </div>
            {/if}

            <div class="clears">
                <button class="btn" on:click={() => api("clear_slide")}>{t("clear_text", "Clear text")}</button>
                <button class="btn" on:click={() => api("clear_background")}>{t("clear_background", "Clear background")}</button>
                <button class="btn" on:click={() => api("clear_overlays")}>{t("clear_overlays", "Clear overlays")}</button>
                <button class="btn" on:click={() => api("clear_audio")}>{t("stop_audio", "Stop audio")}</button>
                <button class="btn danger wide" on:click={() => api("clear_all")}>{t("clear_all", "Clear all screens")}</button>
            </div>

            {#if s?.timers.length}
                <div class="card">
                    {#each s.timers as timer (timer.id)}
                        <div class="timer">
                            <span class="timerName">{timer.name}</span>
                            <span class="timerValue">{formatSeconds(timer.seconds)}</span>
                            <button class="round" aria-label={timer.running ? t("pause", "Pause") : t("start", "Start")} on:click={() => runTimer(timer.id, !timer.running)}>{timer.running ? "❚❚" : "▶"}</button>
                        </div>
                    {/each}
                </div>
            {/if}
        </section>
    </div>

    <!-- phone: always reachable with the thumb -->
    <footer>
        <div class="nav">
            <button class="big" aria-label={t("previous", "Previous")} on:click={() => api("previous_slide")}>◀</button>
            <button class="big primary" aria-label={t("next", "Next")} on:click={() => api("next_slide")}>{t("next", "Next")} ▶</button>
        </div>
        <div class="tabs" role="tablist">
            <button role="tab" aria-selected={tab === "slides"} class:on={tab === "slides"} on:click={() => (tab = "slides")}>{t("tab_slides", "Slides")}</button>
            <button role="tab" aria-selected={tab === "service"} class:on={tab === "service"} on:click={() => (tab = "service")}>{t("tab_service", "Service")}</button>
            <button role="tab" aria-selected={tab === "more"} class:on={tab === "more"} on:click={() => (tab = "more")}>{t("tab_screen", "Screen")}</button>
        </div>
    </footer>

    {#if picking}
        <div class="sheetBackdrop" on:click={() => (picking = false)} aria-hidden="true"></div>
        <div class="sheet" role="dialog" aria-label={t("services_events", "Services and events")}>
            <h2>{t("services_events", "Services and events")}</h2>
            <div class="sheetList">
                {#each $services as service (service.id)}
                    <button class="item" class:open={s?.service?.id === service.id} on:click={() => choosePicked(service.id)}>
                        <span class="itemName">{service.name}</span>
                        <span class="muted small">{service.items}</span>
                    </button>
                {:else}
                    <p class="muted">…</p>
                {/each}
            </div>
            <button class="btn" on:click={() => (picking = false)}>{t("close", "Close")}</button>
        </div>
    {/if}
</div>

<style>
    /* tokens from DESIGN.md */
    .remote {
        --bg: #0d0e11;
        --surface: #16181d;
        --surface-2: #1f2228;
        --line: #2a2e36;
        --line-strong: #3a3f49;
        --text: #eef0f3;
        --text-2: #a3a8b3;
        --text-3: #8a8f99;
        --accent: #f5b544;
        --accent-ink: #241703;
        --accent-soft: #1f1a0e;
        --live: #e5484d;
        --live-soft: #2a1214;
        --live-line: #5a2226;
        --live-text: #ff8a8a;
        --wall: #1b2340;
        --ease: cubic-bezier(0.2, 0, 0, 1);

        position: fixed;
        inset: 0;
        display: flex;
        flex-direction: column;
        background: var(--bg);
        color: var(--text);
        font-family: Inter, system-ui, -apple-system, sans-serif;
        font-size: 16px;
        -webkit-tap-highlight-color: transparent;
    }
    button {
        font: inherit;
        color: inherit;
        cursor: pointer;
        transition:
            transform 150ms var(--ease),
            background-color 150ms var(--ease);
    }
    button:active {
        transform: scale(0.97);
    }
    button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    h2 {
        margin: 0;
        font-size: 20px;
        font-weight: 600;
        color: var(--text);
    }
    p {
        margin: 0;
        white-space: normal;
    }
    .muted {
        color: var(--text-2);
    }
    .small {
        font-size: 12px;
    }

    header {
        display: flex;
        align-items: center;
        gap: 12px;
        padding: 8px 12px;
        padding-top: max(8px, env(safe-area-inset-top));
        border-bottom: 1px solid var(--line);
    }
    .service {
        flex: 1;
        min-width: 0;
        min-height: 48px;
        border: none;
        background: transparent;
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 2px;
        padding: 4px;
        border-radius: 8px;
    }
    .service .label {
        font-size: 12px;
        color: var(--text-3);
    }
    .service .name {
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .link {
        min-height: 44px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font-size: 14px;
        padding: 0 8px;
    }

    .body {
        flex: 1;
        min-height: 0;
        display: flex;
    }
    .pane {
        display: none;
        flex-direction: column;
        gap: 12px;
        padding: 12px;
        overflow-y: auto;
        flex: 1;
        min-width: 0;
    }
    .pane.show {
        display: flex;
    }

    .items {
        list-style: none;
        padding: 0;
        margin: 0;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .item {
        width: 100%;
        min-height: 56px;
        padding: 8px 12px;
        border-radius: 12px;
        border: 1px solid transparent;
        background: var(--surface);
        display: flex;
        align-items: center;
        gap: 12px;
        text-align: left;
    }
    .item.open {
        border-color: var(--line-strong);
        background: var(--surface-2);
    }
    .item.live {
        border-color: var(--live-line);
        background: var(--live-soft);
    }
    .itemName {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .state {
        font-size: 12px;
        font-weight: 600;
    }
    .liveText {
        color: var(--live-text);
    }
    .nextText {
        color: var(--accent);
    }

    .chips {
        display: flex;
        gap: 4px;
        flex-wrap: wrap;
    }
    .chip {
        min-width: 44px;
        height: 44px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: transparent;
        font-size: 14px;
        font-weight: 600;
        color: var(--text-2);
    }
    .chip.on {
        background: var(--live);
        border-color: var(--live);
        color: #2a0a0b;
    }
    .slides {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(150px, 1fr));
        gap: 8px;
    }
    .slide {
        min-height: 96px;
        border-radius: 12px;
        border: 1px solid var(--line);
        background: var(--wall);
        padding: 10px;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        gap: 8px;
        text-align: center;
    }
    .slide.live {
        border: 2px solid var(--live);
    }
    .slide.next {
        border: 2px solid var(--accent);
    }
    .slide.disabled {
        opacity: 0.45;
    }
    .slideText {
        font-size: 14px;
        line-height: 1.35;
        white-space: pre-line;
        color: #fff;
        display: -webkit-box;
        -webkit-line-clamp: 4;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    .slideMeta {
        font-size: 12px;
        color: var(--text-2);
    }

    .screen,
    .nextBox {
        border-radius: 12px;
        border: 2px solid var(--line-strong);
        background: var(--wall);
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
        text-align: center;
    }
    .screen.on {
        border-color: var(--live);
    }
    .nextBox {
        border-width: 1px;
    }
    .tag {
        font-size: 12px;
        font-weight: 600;
        text-align: left;
    }
    .screenText {
        font-size: 18px;
        font-weight: 500;
        line-height: 1.4;
        white-space: pre-line;
        color: #fff;
    }
    .nextBox p {
        white-space: pre-line;
        color: #d8dce6;
    }
    .card {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 16px;
        padding: 12px;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .clears {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 8px;
    }
    .btn {
        min-height: 48px;
        padding: 0 12px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: transparent;
        font-weight: 500;
    }
    .btn.danger {
        border-color: var(--live-line);
        background: var(--live-soft);
        color: var(--live-text);
        font-weight: 600;
    }
    .wide {
        grid-column: span 2;
    }
    .timer {
        display: flex;
        align-items: center;
        gap: 12px;
    }
    .timerName {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .timerValue {
        font-size: 22px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .round {
        width: 48px;
        height: 48px;
        border-radius: 8px;
        border: none;
        background: var(--surface-2);
    }

    /* setlist bar (above the panes, visible on every tab) */
    .setlist {
        margin: 8px 12px 0;
        padding: 12px;
        border-radius: 12px;
        border: 1px solid var(--line);
        background: var(--surface);
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .setlist.on {
        border-color: var(--live-line);
        background: var(--live-soft);
    }
    .setlistInfo {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }
    .setlistSong {
        font-size: 18px;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .setlistButtons {
        display: grid;
        grid-template-columns: 1fr 1.6fr 1fr 1fr;
        gap: 8px;
    }
    .setlistButtons .round {
        width: auto;
        height: 56px;
        font-size: 20px;
    }
    .round.main {
        background: var(--accent);
        color: var(--accent-ink);
    }
    .round.danger {
        background: var(--live-soft);
        color: var(--live-text);
        border: 1px solid var(--live-line);
    }
    .btn.primary {
        border: none;
        background: var(--accent);
        color: var(--accent-ink);
        font-weight: 600;
        font-size: 18px;
        min-height: 56px;
    }
    .setlist .wide {
        width: 100%;
    }
    .itemRow {
        display: flex;
        align-items: center;
        gap: 8px;
    }
    .itemRow .round {
        flex-shrink: 0;
        height: 56px;
    }

    footer {
        border-top: 1px solid var(--line);
        padding: 8px 12px;
        padding-bottom: max(8px, env(safe-area-inset-bottom));
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .nav {
        display: grid;
        grid-template-columns: 1fr 2fr;
        gap: 8px;
    }
    .big {
        min-height: 64px;
        border-radius: 12px;
        border: 1px solid var(--line-strong);
        background: var(--surface);
        font-size: 18px;
        font-weight: 600;
    }
    .big.primary {
        border: none;
        background: var(--accent);
        color: var(--accent-ink);
    }
    /* tabs: track 12 = tab 8 + padding 4 */
    .tabs {
        display: flex;
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--surface);
    }
    .tabs button {
        flex: 1;
        min-height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font-weight: 500;
    }
    .tabs button.on {
        background: var(--surface-2);
        color: var(--text);
    }

    .sheetBackdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.6);
    }
    .sheet {
        position: fixed;
        left: 0;
        right: 0;
        bottom: 0;
        max-height: 80%;
        background: var(--surface);
        border-radius: 16px 16px 0 0;
        padding: 16px;
        padding-bottom: max(16px, env(safe-area-inset-bottom));
        display: flex;
        flex-direction: column;
        gap: 12px;
    }
    .sheetList {
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }

    /* tablet: three columns, no tabs */
    @media (min-width: 900px) {
        .pane {
            display: flex;
        }
        .servicePane {
            flex: 0 0 260px;
            border-right: 1px solid var(--line);
        }
        .morePane {
            flex: 0 0 340px;
            border-left: 1px solid var(--line);
        }
        .tabs {
            display: none;
        }
        .nav {
            max-width: 520px;
            margin-left: auto;
            width: 100%;
        }
    }
</style>
