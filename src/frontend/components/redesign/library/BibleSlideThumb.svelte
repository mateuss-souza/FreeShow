<script lang="ts">
    // One slide of the Bible grid: the verse drawn the way the screens show it (the Bible template and the
    // first screen's style, same code path as the output window), with its number and reference under it,
    // like ProPresenter. Drawn only when it scrolls into view, because a chapter can have 170 verses.
    // The thumbnail keeps the screen's shape, except on a very wide screen (the three-projector wall,
    // ~4.6:1): there the drawn slide is a thin strip, so the card shows the verse text instead.
    import { onDestroy, onMount } from "svelte"
    import type { Item } from "../../../../types/Show"
    import { outputs, scriptureSettings, styles, templates } from "../../../stores"
    import { getScriptureSlidesNew } from "../../drawer/bible/scripture"
    import { getFirstActiveOutput, getResolution, setTemplateStyle } from "../../helpers/output"
    import { thumbLook } from "./bibleGridMath"
    import Textbox from "../../slide/Textbox.svelte"
    import Zoomed from "../../slide/Zoomed.svelte"

    export let chapter: number
    export let verses: number[]
    export let number: number
    export let reference: string
    export let fallback = ""
    export let live = false
    export let refreshKey = ""

    let elem: HTMLElement
    let visible = false
    let observer: IntersectionObserver | null = null
    onMount(() => {
        observer = new IntersectionObserver((entries) => entries.forEach((e) => e.isIntersecting && (visible = true)), { rootMargin: "300px" })
        observer.observe(elem)
    })
    onDestroy(() => observer?.disconnect())

    $: output = getFirstActiveOutput($outputs)
    $: outputId = output?.id || ""
    $: outputStyle = $styles[output?.style || ""] || null

    $: resolution = getResolution(null, { $outputs, $styles }, false, outputId)
    $: look = thumbLook(resolution?.width || 0, resolution?.height || 0)

    let items: Item[] = []
    let loadedKey = ""
    let token = 0
    $: wantedKey = `${refreshKey}|${chapter}|${verses.join(",")}|${$scriptureSettings.template}|${$scriptureSettings.verseNumbers}`
    $: if (visible && look.mode === "slide" && wantedKey !== loadedKey) load(wantedKey)
    async function load(key: string) {
        loadedKey = key
        const mine = ++token
        try {
            const { slides, slideDynamicValues } = await getScriptureSlidesNew({ selectedChapters: [chapter], selectedVerses: [verses] }, true)
            if (mine !== token) return
            const slide = (slides?.[0] || []) as Item[]
            const dynamic = slideDynamicValues?.[0] || {}
            // the same merge the output window does for a scripture slide (style's Bible template)
            const outSlide: any = { id: "temp", tempItems: slide, translations: 1, customDynamicValues: dynamic }
            items = outputStyle ? setTemplateStyle(outSlide, outputStyle, slide, outputId, dynamic) : slide
        } catch (err) {
            console.error("Bible grid slide:", err)
            if (mine === token) items = []
        }
    }

    $: template = $templates[$scriptureSettings.template || ""] || {}
    $: background = (template as any)?.settings?.backgroundColor || outputStyle?.background || "#000000"
</script>

<button class="card" class:live bind:this={elem} on:click aria-pressed={live} aria-label={reference}>
    <div class="thumb" style="aspect-ratio: {look.ratio};">
        {#if look.mode === "text"}
            <p class="textCard">{fallback}</p>
        {:else if items.length}
            <Zoomed id={outputId} style="width: 100%; height: 100%;" {background}>
                {#each items as item}
                    <Textbox {item} {outputStyle} ref={{ id: "scripture" }} />
                {/each}
            </Zoomed>
        {:else}
            <p class="fallback">{fallback}</p>
        {/if}
    </div>
    <span class="bar">
        <span class="num">{number}</span>
        <span class="ref">{reference}</span>
    </span>
</button>

<style>
    .card {
        min-height: max-content;
        display: flex;
        flex-direction: column;
        padding: 0;
        border: 2px solid var(--line);
        border-radius: 8px;
        background: var(--surface);
        overflow: hidden;
        cursor: pointer;
        text-align: left;
        font: inherit;
        color: var(--text);
        transition:
            border-color 150ms cubic-bezier(0.2, 0, 0, 1),
            transform 150ms cubic-bezier(0.2, 0, 0, 1);
    }
    .card:hover {
        border-color: var(--line-strong);
    }
    .card:active {
        transform: scale(0.97);
    }
    .card.live {
        border-color: var(--live);
    }
    .card:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .thumb {
        position: relative;
        flex: none;
        width: 100%;
        background: #000;
        pointer-events: none;
        overflow: hidden;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .thumb > :global(*) {
        width: 100%;
    }
    .textCard {
        margin: 0;
        padding: 12px 16px;
        box-sizing: border-box;
        color: #fff;
        font-size: 14px;
        font-weight: 600;
        line-height: 1.4;
        text-align: center;
        display: -webkit-box;
        -webkit-line-clamp: 5;
        line-clamp: 5;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    .fallback {
        margin: 0;
        padding: 12px;
        font-size: 12px;
        line-height: 1.5;
        color: var(--text-2);
        display: -webkit-box;
        -webkit-line-clamp: 3;
        line-clamp: 3;
        -webkit-box-orient: vertical;
        overflow: hidden;
    }
    .bar {
        flex: none;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
        min-height: 28px;
        padding: 0 8px;
        background: var(--surface-2);
        font-size: 12px;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .card.live .bar {
        background: var(--live);
        color: #fff;
    }
    .num {
        color: inherit;
    }
    .ref {
        color: var(--text-2);
        white-space: nowrap;
        overflow: hidden;
        text-overflow: ellipsis;
    }
    .card.live .ref {
        color: #fff;
    }
</style>
