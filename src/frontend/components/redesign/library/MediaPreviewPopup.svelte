<script lang="ts">
    // A large preview of a media file, only here in the app (never on the screens), like ProPresenter's
    // right-click preview. Esc, the × or a click outside closes it.
    import { createEventDispatcher, onMount, tick } from "svelte"
    import { encodeFilePath } from "../../helpers/media"
    import { t } from "../shell/shell"

    export let file: { path: string; name: string; type: string }
    export let onScreen = false

    const dispatch = createEventDispatcher<{ close: void; show: void; add: void }>()
    let box: HTMLElement

    function key(e: KeyboardEvent) {
        if (e.key === "Escape") {
            e.preventDefault()
            e.stopPropagation()
            dispatch("close")
        }
    }
    onMount(async () => {
        await tick()
        box?.focus()
    })
</script>

<!-- svelte-ignore a11y-click-events-have-key-events a11y-no-static-element-interactions -->
<div class="backdrop" on:click|self={() => dispatch("close")}>
    <div class="box" role="dialog" aria-modal="true" aria-label="{t('preview')}: {file.name}" tabindex="-1" bind:this={box} on:keydown={key}>
        <div class="head">
            <div class="titles">
                <span class="faint">{t("preview_only_here")}</span>
                <h3 class="ellipsis">{file.name}</h3>
            </div>
            <button class="close" aria-label={t("close")} on:click={() => dispatch("close")}>×</button>
        </div>
        <div class="stage">
            {#if file.type === "video"}
                <!-- svelte-ignore a11y-media-has-caption -->
                <video src={encodeFilePath(file.path)} controls autoplay muted loop></video>
            {:else}
                <img src={encodeFilePath(file.path)} alt="" draggable="false" />
            {/if}
        </div>
        <div class="actions">
            <button class="btn primary" on:click={() => dispatch("show")}>{onScreen ? t("on_screen") : t("background_now")}</button>
            <button class="btn" on:click={() => dispatch("add")}>{t("add_to_service")}</button>
        </div>
    </div>
</div>

<style>
    .backdrop {
        position: fixed;
        inset: 0;
        z-index: 100;
        background: rgba(0, 0, 0, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 32px;
        box-sizing: border-box;
    }
    .box {
        width: min(1200px, 100%);
        max-height: 100%;
        border-radius: 16px;
        border: 1px solid var(--line-strong);
        background: var(--surface);
        padding: 16px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 16px;
        outline: none;
    }
    .head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 16px;
    }
    .titles {
        display: flex;
        flex-direction: column;
        gap: 2px;
        min-width: 0;
    }
    h3 {
        margin: 0;
        font-size: 18px;
        font-weight: 600;
    }
    .faint {
        font-size: 12px;
        color: var(--text-3);
    }
    .close {
        width: 44px;
        height: 44px;
        flex: none;
        border-radius: 8px;
        border: none;
        background: var(--surface-2);
        color: var(--text);
        font: inherit;
        font-size: 20px;
        cursor: pointer;
    }
    .close:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .stage {
        flex: 1;
        min-height: 0;
        border-radius: 8px;
        background: #000;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
    }
    .stage video,
    .stage img {
        max-width: 100%;
        max-height: calc(100vh - 220px);
        object-fit: contain;
        display: block;
    }
    .actions {
        display: flex;
        gap: 8px;
        justify-content: flex-end;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
