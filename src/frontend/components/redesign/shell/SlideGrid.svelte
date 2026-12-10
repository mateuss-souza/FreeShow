<script lang="ts">
    // Slides as text cards: the one on screen (red), the next one (amber), the rest.
    import { createEventDispatcher } from "svelte"
    import type { SlideCard } from "./rundownModel"
    import { t } from "./shell"

    export let cards: SlideCard[] = []
    export let live = -1
    export let next = -1
    export let interactive = true

    const dispatch = createEventDispatcher<{ pick: number }>()
</script>

{#if !cards.length}
    <p class="empty">{t("no_slides")}</p>
{:else}
    <div class="grid">
        {#each cards as card (card.index)}
            <button class="card" class:live={card.index === live} class:next={card.index === next} class:disabled={card.disabled} disabled={!interactive} aria-current={card.index === live ? "true" : undefined} on:click={() => dispatch("pick", card.index)}>
                <span class="face" style={card.color ? `box-shadow: inset 4px 0 0 ${card.color};` : ""}>
                    <span class="text">{card.text || "—"}</span>
                </span>
                <span class="meta">
                    <span class="group">{card.group || ""}</span>
                    {#if card.index === live}
                        <span class="badge liveBadge">{t("on_screen")}</span>
                    {:else if card.index === next}
                        <span class="badge nextBadge">{t("next")}</span>
                    {:else}
                        <span class="num">{card.index + 1}</span>
                    {/if}
                </span>
            </button>
        {/each}
    </div>
{/if}

<style>
    .grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(220px, 1fr));
        gap: 12px;
    }
    /* card radius 12 = face radius 8 + padding 4 */
    .card {
        padding: 4px;
        border-radius: 12px;
        background: var(--surface);
        border: 1px solid var(--line);
        display: flex;
        flex-direction: column;
        text-align: left;
        color: var(--text);
        font: inherit;
        cursor: pointer;
        transition:
            transform 150ms var(--ease),
            border-color 150ms var(--ease);
    }
    .card:hover:not(:disabled) {
        border-color: var(--line-strong);
    }
    .card:active:not(:disabled) {
        transform: scale(0.98);
    }
    .card:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .card:disabled {
        cursor: default;
    }
    .card.live {
        border: 2px solid var(--live);
        padding: 3px;
    }
    .card.next {
        border: 2px solid var(--accent);
        padding: 3px;
    }
    .card.disabled {
        opacity: 0.45;
    }
    .face {
        aspect-ratio: 16 / 9;
        border-radius: 8px;
        background: var(--wall);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 12px;
        box-sizing: border-box;
        overflow: hidden;
    }
    .text {
        font-size: 14px;
        font-weight: 500;
        line-height: 1.35;
        text-align: center;
        white-space: pre-line;
        color: #fff;
        display: -webkit-box;
        -webkit-line-clamp: 5;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    .meta {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        padding: 8px 4px 4px;
        min-height: 20px;
    }
    .group {
        font-size: 12px;
        color: var(--text-2);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .num {
        font-size: 12px;
        color: var(--text-3);
        font-variant-numeric: tabular-nums;
    }
    .badge {
        font-size: 12px;
        font-weight: 600;
        white-space: nowrap;
    }
    .liveBadge {
        color: var(--live-text);
    }
    .nextBadge {
        color: var(--accent);
    }
    .empty {
        color: var(--text-2);
        padding: 24px 0;
    }
</style>
