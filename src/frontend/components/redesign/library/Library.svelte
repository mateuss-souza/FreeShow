<script lang="ts">
    // The library drawer of the new interface: opens upward, resizable, one search for the open tab.
    import { activePopup } from "../../../stores"
    import { t } from "../shell/shell"
    import { addOnlineBible } from "./bibleGrid"
    import LibraryBible from "./LibraryBible.svelte"
    import LibraryFiles from "./LibraryFiles.svelte"
    import LibraryOverlays from "./LibraryOverlays.svelte"
    import LibrarySongs from "./LibrarySongs.svelte"
    import { LIBRARY_MIN, LIBRARY_TABS, libraryHeight, libraryOpen, libraryTab, type LibraryTab } from "./library"

    let query = ""
    let shownTab: LibraryTab = $libraryTab
    $: if ($libraryTab !== shownTab) {
        shownTab = $libraryTab
        query = ""
    }

    const placeholder: Record<LibraryTab, string> = {
        songs: "search_songs_hint",
        bible: "search_bible_hint",
        media: "search_media_hint",
        audio: "search_media_hint",
        overlays: "search_media_hint"
    }

    // RESIZE: drag the grip; the drawer keeps at least LIBRARY_MIN and leaves room for the screen above
    let dragging: { startY: number; start: number } | null = null
    function startResize(e: PointerEvent) {
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        dragging = { startY: e.clientY, start: $libraryHeight }
    }
    function moveResize(e: PointerEvent) {
        if (!dragging) return
        const max = Math.max(LIBRARY_MIN, window.innerHeight - 260)
        libraryHeight.set(Math.round(Math.max(LIBRARY_MIN, Math.min(max, dragging.start + (dragging.startY - e.clientY)))))
    }
    const endResize = () => (dragging = null)
    function resizeKey(e: KeyboardEvent) {
        if (e.key === "ArrowUp") libraryHeight.update((h) => Math.min(window.innerHeight - 260, h + 40))
        if (e.key === "ArrowDown") libraryHeight.update((h) => Math.max(LIBRARY_MIN, h - 40))
    }
</script>

{#if $libraryOpen}
    <section class="library" aria-label={t("library")} style="height: {$libraryHeight}px;">
        <div class="gripRow">
            <button class="grip" aria-label={t("resize_library")} on:pointerdown={startResize} on:pointermove={moveResize} on:pointerup={endResize} on:pointercancel={endResize} on:keydown={resizeKey}><span></span></button>
        </div>
        <div class="head">
            <div class="tabs" role="tablist" aria-label={t("library")}>
                {#each LIBRARY_TABS as tab}
                    <button role="tab" aria-selected={$libraryTab === tab} class:on={$libraryTab === tab} on:click={() => libraryTab.set(tab)}>{t("tab_" + tab)}</button>
                {/each}
            </div>
            <label class="search">
                <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
                <input aria-label={t("search_library")} placeholder={t(placeholder[$libraryTab])} bind:value={query} />
            </label>
            {#if $libraryTab === "bible"}
                <button class="headBtn" title={t("add_bible_hint")} on:click={addOnlineBible}>+ {t("add_bible")}</button>
            {/if}
            {#if $libraryTab === "songs"}
                <button class="headBtn primary" on:click={() => activePopup.set("show")}>+ {t("new_song")}</button>
                <button class="headBtn" title={t("import_hint")} on:click={() => activePopup.set("import")}>{t("import")}</button>
            {/if}
            <span class="spacer"></span>
            <span class="hint">{t("library_hint")}</span>
            <button class="close" aria-label={t("close_library")} title={t("close_library")} on:click={() => libraryOpen.set(false)}>×</button>
        </div>

        {#if $libraryTab === "songs"}
            <LibrarySongs {query} />
        {:else if $libraryTab === "bible"}
            <LibraryBible {query} />
        {:else if $libraryTab === "media"}
            <LibraryFiles kind="media" {query} />
        {:else if $libraryTab === "audio"}
            <LibraryFiles kind="audio" {query} />
        {:else}
            <LibraryOverlays {query} />
        {/if}
    </section>
{/if}

<style>
    .library {
        --drawer-bg: #121418;
        flex: none;
        display: flex;
        flex-direction: column;
        background: var(--drawer-bg);
        border-top: 1px solid var(--line-strong);
        border-radius: 16px 16px 0 0;
        box-shadow: 0 -12px 32px rgba(0, 0, 0, 0.45);
        min-height: 0;
    }
    .gripRow {
        display: flex;
        justify-content: center;
        padding-top: 4px;
    }
    .grip {
        width: 88px;
        height: 20px;
        border: none;
        background: transparent;
        cursor: ns-resize;
        display: flex;
        align-items: center;
        justify-content: center;
        touch-action: none;
    }
    .grip span {
        width: 40px;
        height: 4px;
        border-radius: 2px;
        background: var(--line-strong);
    }
    .grip:hover span {
        background: var(--text-3);
    }
    .head {
        display: flex;
        align-items: center;
        gap: 16px;
        padding: 0 16px 12px;
    }
    /* track 12 = tab 8 + padding 4 */
    .tabs {
        display: flex;
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--bg);
        border: 1px solid var(--line);
    }
    .tabs button {
        min-height: 40px;
        padding: 0 16px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        white-space: nowrap;
    }
    .tabs button.on {
        background: var(--surface-2);
        color: var(--text);
        font-weight: 600;
    }
    .search {
        flex: 1;
        max-width: 520px;
        min-height: 44px;
        border-radius: 8px;
        border: 1px solid var(--line);
        background: var(--bg);
        display: flex;
        align-items: center;
        gap: 8px;
        padding: 0 12px;
        box-sizing: border-box;
        color: var(--text-2);
    }
    .search input {
        flex: 1;
        border: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        outline: none;
        min-width: 0;
    }
    .search:focus-within {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .spacer {
        flex: 1;
    }
    .headBtn {
        min-height: 40px;
        padding: 0 14px;
        border-radius: 10px;
        border: 1px solid var(--line-strong);
        background: var(--surface);
        color: var(--text);
        font: inherit;
        font-size: 14px;
        cursor: pointer;
        white-space: nowrap;
    }
    .headBtn:hover {
        background: var(--surface-2);
    }
    .headBtn.primary {
        background: var(--accent);
        border-color: var(--accent);
        color: #241703;
        font-weight: 600;
    }
    .headBtn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .hint {
        font-size: 12px;
        color: var(--text-3);
        white-space: nowrap;
    }
    .close {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font-size: 20px;
        cursor: pointer;
    }
    .close:hover {
        background: var(--surface-2);
        color: var(--text);
    }
    button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    @media (max-width: 1200px) {
        .hint {
            display: none;
        }
    }
</style>
