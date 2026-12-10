<script lang="ts">
    // The new interface: header with Preparar / Ao vivo, then the mode. Drawn over the classic layout
    // (which stays mounted underneath). Tokens from DESIGN.md.
    import { onDestroy } from "svelte"
    import { activePage, activeProfile, activeProject, dictionary, loaded, obsData, outputs, profiles, projects } from "../../../stores"
    import { searchPaletteOpen } from "../search/searchActions"
    import { newInterface } from "../interface"
    import LiveMode from "./LiveMode.svelte"
    import PrepareMode from "./PrepareMode.svelte"
    import Library from "../library/Library.svelte"
    import { libraryOpen } from "../library/library"
    import { clock } from "./rundownModel"
    import { backToNew, classicPeek, liveSince, openClassic, setMode, shellMode, t } from "./shell"
    import { liveSlide } from "./live"

    // wait for the app to load, and never cover the profile picker
    $: choosingProfile = Object.keys($profiles).filter((a) => a !== "admin").length > 0 && $activeProfile === null
    $: visible = $newInterface && !$classicPeek && $loaded && !choosingProfile
    $: if (visible && $activePage !== "show") activePage.set("show")
    $: serviceName = $projects[$activeProject || ""]?.name || ""
    $: onAir = !!liveSlide($outputs)

    // output chips: one per screen (a blend group counts once), the stage screens, OBS
    $: screens = Object.values($outputs).filter((o) => !o.stageOutput && !(o.blendGroup && o.blendGroup.index > 0))
    $: stages = Object.values($outputs).filter((o) => o.stageOutput)

    let now = Date.now()
    const timer = setInterval(() => (now = Date.now()), 1000)
    onDestroy(() => clearInterval(timer))

    // the classic editor/settings return here with the floating button; leaving the new interface
    // in Settings turns it off, so the peek ends too
    $: if (!$newInterface && $classicPeek) classicPeek.set(false)
</script>

{#if visible}
    {#key $dictionary}
    <div class="shell" role="application" aria-label="FreeShow">
        <header>
            <div class="brand">
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="var(--accent)" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="12" rx="2" /><path d="M8 21h8" /></svg>
                <span>FreeShow</span>
            </div>

            <div class="modes" role="tablist" aria-label={t("mode")}>
                <button role="tab" aria-selected={$shellMode === "prepare"} class:on={$shellMode === "prepare"} on:click={() => setMode("prepare")}>{t("prepare")}</button>
                <button role="tab" aria-selected={$shellMode === "live"} class:on={$shellMode === "live"} class="liveTab" on:click={() => setMode("live")}>
                    <span class="liveDot" class:onAir aria-hidden="true"></span>{t("live")}
                </button>
            </div>

            <div class="service">
                <span class="name ellipsis">{serviceName || t("no_service_open")}</span>
                {#if $shellMode === "live" && $liveSince && onAir}
                    <span class="sub num">{t("live_for")} {clock(now - $liveSince)}</span>
                {/if}
            </div>

            <div class="spacer"></div>

            <div class="chips">
                {#each screens as o}
                    <span class="chip"><span class="dot" class:on={o.enabled} aria-hidden="true"></span>{o.name}{o.blendGroup ? ` · ${o.blendGroup.members.length} ${t("projectors")}` : ""}</span>
                {/each}
                {#if stages.length}
                    <span class="chip"><span class="dot" class:on={stages.some((s) => s.enabled)} aria-hidden="true"></span>{t("stage")}</span>
                {/if}
                {#if $obsData.enabled}
                    <span class="chip"><span class="dot" class:on={$obsData.connected} aria-hidden="true"></span>OBS</span>
                {/if}
            </div>

            <button class="btn" on:click={() => searchPaletteOpen.set(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                {t("search")} <kbd>Ctrl F</kbd>
            </button>
            <button class="btn" title={t("classic")} on:click={() => openClassic("show")}>{t("classic_short")}</button>
            <button class="btn icon" aria-label={t("settings")} title={t("settings")} on:click={() => openClassic("settings")}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>
            </button>
        </header>

        <div class="modeArea">
            {#if $shellMode === "live"}
                <LiveMode />
            {:else}
                <PrepareMode />
            {/if}
        </div>

        <Library />
        {#if !$libraryOpen}
            <button class="libraryBar" on:click={() => libraryOpen.set(true)}>
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 15l6-6 6 6" /></svg>
                {t("library")}
            </button>
        {/if}
    </div>
    {/key}
{:else if $newInterface && $classicPeek}
    <button class="backPill" on:click={backToNew}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M15 18l-6-6 6-6" /></svg>
        {t("back_to_new")}
    </button>
{/if}

<style>
    /* tokens from DESIGN.md (child components read these variables) */
    .shell {
        --bg: #0d0e11;
        --bg-deep: #0b0c0f;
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
        --accent-line: #4a3a16;
        --accent-text: #ffd08a;
        --ok: #5bd49a;
        --live: #e5484d;
        --live-ink: #2a0a0b;
        --live-soft: #2a1214;
        --live-line: #5a2226;
        --live-text: #ff8a8a;
        --wall: #1b2340;
        --ease: cubic-bezier(0.2, 0, 0, 1);

        position: absolute;
        inset: 0;
        z-index: 4000;
        display: flex;
        flex-direction: column;
        background: var(--bg);
        color: var(--text);
        font-family: Inter, system-ui, sans-serif;
        font-size: 14px;
    }
    .num {
        font-variant-numeric: tabular-nums;
    }
    .modeArea {
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .libraryBar {
        flex: none;
        min-height: 44px;
        border: none;
        border-top: 1px solid var(--line);
        background: var(--surface);
        color: var(--text-2);
        font: inherit;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        cursor: pointer;
    }
    .libraryBar:hover {
        color: var(--text);
        background: var(--surface-2);
    }
    .libraryBar:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: -2px;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    header {
        min-height: 64px;
        padding: 8px 16px;
        border-bottom: 1px solid var(--line);
        display: flex;
        align-items: center;
        gap: 16px;
        box-sizing: border-box;
    }
    .brand {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 600;
    }
    /* segmented: track 12 = tab 8 + padding 4 */
    .modes {
        display: flex;
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--surface);
        border: 1px solid var(--line);
    }
    .modes button {
        min-height: 40px;
        padding: 0 16px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-weight: 500;
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        transition: background-color 150ms var(--ease);
    }
    .modes button.on {
        background: var(--surface-2);
        color: var(--text);
        font-weight: 600;
    }
    .modes button.liveTab.on {
        background: var(--live-soft);
        color: var(--live-text);
    }
    .liveDot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--line-strong);
    }
    .liveDot.onAir {
        background: var(--live);
    }
    .service {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
        max-width: 260px;
    }
    .service .name {
        font-weight: 500;
    }
    .service .sub {
        font-size: 12px;
        color: var(--text-3);
    }
    .spacer {
        flex: 1;
    }
    .chips {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
        justify-content: flex-end;
    }
    .chip {
        height: 32px;
        padding: 0 12px;
        border-radius: 999px;
        background: var(--surface);
        border: 1px solid var(--line);
        color: var(--text-2);
        font-size: 12px;
        display: flex;
        align-items: center;
        gap: 8px;
        white-space: nowrap;
    }
    .dot {
        width: 8px;
        height: 8px;
        border-radius: 50%;
        background: var(--line-strong);
    }
    .dot.on {
        background: var(--ok);
    }
    kbd {
        font: inherit;
        font-size: 12px;
        color: var(--text-3);
    }

    /* FreeShow's global CSS colours headings with the theme accent and cuts every <p> to one line */
    .shell :global(h1),
    .shell :global(h2),
    .shell :global(h3) {
        color: var(--text);
    }
    .shell :global(p) {
        white-space: normal;
        overflow: visible;
        text-overflow: clip;
    }

    /* shared buttons for the whole shell */
    .shell :global(.btn) {
        min-height: 44px;
        padding: 0 16px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: transparent;
        color: var(--text);
        font: inherit;
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        white-space: nowrap;
        transition:
            transform 150ms var(--ease),
            background-color 150ms var(--ease),
            border-color 150ms var(--ease);
    }
    .shell :global(.btn:hover:not(:disabled)) {
        background: var(--surface-2);
    }
    .shell :global(.btn:active:not(:disabled)) {
        transform: scale(0.97);
    }
    .shell :global(.btn:focus-visible),
    .modes button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .shell :global(.btn:disabled) {
        opacity: 0.45;
        cursor: default;
    }
    .shell :global(.btn.primary) {
        border: none;
        background: var(--accent);
        color: var(--accent-ink);
        font-weight: 600;
    }
    .shell :global(.btn.primary:hover:not(:disabled)) {
        background: var(--accent-text);
    }
    .shell :global(.btn.danger) {
        border-color: var(--live-line);
        background: var(--live-soft);
        color: var(--live-text);
        font-weight: 600;
    }
    .shell :global(.btn.icon) {
        width: 44px;
        padding: 0;
        justify-content: center;
        border-color: transparent;
    }

    .backPill {
        position: fixed;
        left: 16px;
        bottom: 16px;
        z-index: 4000;
        min-height: 44px;
        padding: 0 16px;
        border-radius: 999px;
        border: none;
        background: #f5b544;
        color: #241703;
        font: inherit;
        font-weight: 600;
        display: flex;
        align-items: center;
        gap: 8px;
        cursor: pointer;
        box-shadow: 0 4px 16px rgba(0, 0, 0, 0.4);
    }
    .backPill:focus-visible {
        outline: 2px solid #fff;
        outline-offset: 2px;
    }
</style>
