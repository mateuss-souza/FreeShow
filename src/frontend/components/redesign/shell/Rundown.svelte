<script lang="ts">
    // The items of a service in order. Prepare: reorder and remove. Live: what is on screen and next.
    import { createEventDispatcher } from "svelte"
    import { projects, shows, showsCache } from "../../../stores"
    import { searchPaletteOpen } from "../search/searchActions"
    import DropArea from "../../system/DropArea.svelte"
    import SelectElem from "../../system/SelectElem.svelte"
    import { KIND_BADGE, kindOf } from "./rundownModel"
    import { moveItem, removeItem, setMode, t } from "./shell"

    export let projectId: string
    export let selected = -1
    export let live = -1
    export let editable = false

    const dispatch = createEventDispatcher<{ select: number }>()

    $: project = $projects[projectId]
    $: items = project?.shows || []
    $: next = live >= 0 && live + 1 < items.length ? live + 1 : -1

    function title(item: any) {
        return $shows[item.id]?.name || item.name || item.id
    }
    function meta(item: any, kind: string) {
        const cached = $showsCache[item.id]
        if ((kind === "song" || kind === "scripture") && cached) {
            const count = Object.keys(cached.slides || {}).length
            return `${t("kind_" + kind)} · ${count} ${t("slides")}`
        }
        return t("kind_" + kind)
    }
</script>

<section class="rundown" aria-label={t("rundown")}>
    <div class="head">
        <h2>{t("rundown")}</h2>
        {#if editable}
            <button class="iconBtn" aria-label={t("add_item")} title={t("add_item")} on:click={() => searchPaletteOpen.set(true)}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
            </button>
        {/if}
    </div>

    {#if !project}
        <p class="empty">{editable ? t("pick_service") : t("open_in_prepare")}</p>
        {#if !editable}
            <button class="btn" on:click={() => setMode("prepare")}>{t("prepare")}</button>
        {/if}
    {:else if !items.length}
        <div class="emptyDrop">
            <DropArea id="project">
                <p class="empty">{t("empty_service")}<br />{t("drag_hint")}</p>
            </DropArea>
        </div>
        {#if editable}
            <button class="btn" on:click={() => searchPaletteOpen.set(true)}>{t("add_songs")}</button>
        {/if}
    {:else}
        <!-- FreeShow's own drop area and drag elements: drag songs, media, audio or Bible from the library
             below, or drag rows to reorder; right-click gives FreeShow's menu (remove, rename…) -->
        <div class="dropZone">
            <DropArea id="project" selectChildren>
                <ol>
                    {#each items as item, i (i + item.id)}
                        {@const kind = kindOf(item, $showsCache[item.id])}
                        <li class="row" class:selected={selected === i} class:live={live === i} class:next={next === i} class:section={kind === "section"}>
                            <SelectElem id="show" data={{ ...item, name: title(item), index: i }} draggable trigger="column" borders="edges">
                                <div class="rowInner">
                                    <button class="main context {kind === 'section' ? '#project_section' : '#project_show'}" aria-current={selected === i ? "true" : undefined} on:click={() => dispatch("select", i)}>
                                        <span class="badge" aria-hidden="true">{KIND_BADGE[kind]}</span>
                                        <span class="text">
                                            <span class="title">{title(item)}</span>
                                            <span class="meta">{meta(item, kind)}</span>
                                        </span>
                                        {#if live === i}<span class="state liveText">{t("live")}</span>{:else if next === i}<span class="state nextText">{t("next")}</span>{/if}
                                    </button>
                                    {#if editable}
                                        <span class="tools">
                                            <button class="iconBtn" aria-label={t("move_up")} disabled={i === 0} on:click={() => moveItem(projectId, i, i - 1)}>↑</button>
                                            <button class="iconBtn" aria-label={t("move_down")} disabled={i === items.length - 1} on:click={() => moveItem(projectId, i, i + 1)}>↓</button>
                                            <button class="iconBtn" aria-label={t("remove")} on:click={() => removeItem(projectId, i)}>×</button>
                                        </span>
                                    {/if}
                                </div>
                            </SelectElem>
                        </li>
                    {/each}
                </ol>
            </DropArea>
        </div>
        <p class="dragHint">{t("drag_hint")}</p>
    {/if}
</section>

<style>
    .rundown {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
    }
    .head {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0 4px;
    }
    h2 {
        margin: 0;
        font-size: 14px;
        font-weight: 600;
    }
    ol {
        list-style: none;
        margin: 0;
        padding: 0;
        overflow-y: auto;
    }
    .dropZone,
    .emptyDrop {
        flex: 1;
        min-height: 120px;
        display: flex;
        flex-direction: column;
    }
    .dropZone :global(.droparea),
    .emptyDrop :global(.droparea) {
        height: 100%;
    }
    .dragHint {
        font-size: 12px;
        color: var(--text-3);
        padding: 0 4px;
    }
    /* row radius 12 = badge radius 4 + padding 8 */
    .row {
        border-radius: 12px;
        border: 1px solid transparent;
        margin-bottom: 4px;
    }
    .rowInner {
        display: flex;
        align-items: center;
        width: 100%;
    }
    .row.selected {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .row.live {
        background: var(--live-soft);
        border-color: var(--live-line);
    }
    .row.next {
        background: var(--accent-soft);
        border-color: var(--accent-line);
    }
    .row.section .title {
        color: var(--text-2);
        text-transform: uppercase;
        font-size: 12px;
        letter-spacing: 0.04em;
    }
    .main {
        flex: 1;
        min-width: 0;
        min-height: 56px;
        padding: 8px;
        display: flex;
        align-items: center;
        gap: 12px;
        background: transparent;
        border: none;
        color: var(--text);
        font: inherit;
        text-align: left;
        cursor: pointer;
        border-radius: 12px;
    }
    .main:focus-visible,
    .iconBtn:focus-visible,
    .btn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .badge {
        width: 32px;
        height: 32px;
        border-radius: 4px;
        flex: none;
        background: var(--surface-2);
        color: var(--text-2);
        display: flex;
        align-items: center;
        justify-content: center;
        font-size: 12px;
        font-weight: 600;
    }
    .text {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
        flex: 1;
    }
    .title {
        font-size: 14px;
        font-weight: 500;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .meta {
        font-size: 12px;
        color: var(--text-3);
    }
    .state {
        font-size: 12px;
        font-weight: 600;
        flex: none;
    }
    .liveText {
        color: var(--live-text);
    }
    .nextText {
        color: var(--accent);
    }
    /* the move/remove buttons only take room on the row you are on, so titles get the full width */
    .tools {
        display: none;
        gap: 0;
        padding-right: 4px;
    }
    .row:hover .tools,
    .row:focus-within .tools,
    .row.selected .tools {
        display: flex;
    }
    .meta {
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .iconBtn {
        width: 36px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-size: 16px;
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
        transition:
            transform 150ms var(--ease),
            background-color 150ms var(--ease);
    }
    .iconBtn:hover:not(:disabled) {
        background: var(--surface-2);
        color: var(--text);
    }
    .iconBtn:active:not(:disabled) {
        transform: scale(0.97);
    }
    .iconBtn:disabled {
        opacity: 0.3;
        cursor: default;
    }
    .btn {
        min-height: 44px;
        padding: 0 16px;
        border-radius: 8px;
        border: 1px solid var(--line-strong);
        background: transparent;
        color: var(--text);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
    }
    .empty {
        color: var(--text-2);
        padding: 8px 4px;
        line-height: 1.5;
    }
</style>
