<script lang="ts">
    // Show tools tab: one background per kind of section, and a different one for the last chorus.
    import { activeShow, showsCache } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import T from "../../helpers/T.svelte"
    import { getFileName } from "../../helpers/media"
    import MaterialFilePicker from "../../inputs/MaterialFilePicker.svelte"
    import { mediaExtensions } from "../../../values/extensions"
    import { setSectionPlan } from "./sectionBackgrounds"
    import { getKinds, getSections, type SectionPlan } from "./sectionMath"

    $: showId = $activeShow?.id || ""
    $: show = $showsCache[showId]
    $: layoutId = show?.settings?.activeLayout || ""
    $: sections = show && layoutId ? getSections(show, layoutId) : []
    $: kinds = getKinds(sections)
    $: hasChorus = sections.some((s) => s.lastChorus)
    $: plan = (show?.sectionBackgrounds?.[layoutId] || { groups: {} }) as SectionPlan

    const filter = { name: "Media files", extensions: mediaExtensions }
    // group names come from the user's shows and the picker renders its label as HTML
    const safe = (text: string) => text.replace(/</g, "&lt;")

    function setKind(kind: string, path: string) {
        setSectionPlan(showId, layoutId, { ...plan, groups: { ...plan.groups, [kind]: path || "" } })
    }
    function setLastChorus(path: string) {
        setSectionPlan(showId, layoutId, { ...plan, lastChorus: path || "" })
    }

    // what is on screen at the start of each section: the planned one, or the one before it carries on
    $: timeline = (() => {
        let current = ""
        return sections
            .filter((s) => s.starts)
            .map((s) => {
                const path = s.lastChorus && plan.lastChorus ? plan.lastChorus : plan.groups[s.kind] || ""
                const changes = !!path && path !== current
                if (path) current = path
                return { name: s.name, last: s.lastChorus, file: current ? getFileName(current) : "", changes }
            })
    })()
</script>

<div class="sectionBackgrounds">
    {#if !kinds.length}
        <p class="hint"><T id="section_backgrounds.no_groups" /></p>
    {:else}
        <p class="hint"><T id="section_backgrounds.tip" /></p>

        {#each kinds as k (k.kind)}
            <MaterialFilePicker label="{safe(k.name)} ({k.count}×)" value={plan.groups[k.kind] || ""} {filter} allowEmpty showThumbnail on:change={(e) => setKind(k.kind, e.detail)} />
        {/each}

        {#if hasChorus}
            <div class="last">
                <MaterialFilePicker label="section_backgrounds.last_chorus" value={plan.lastChorus || ""} {filter} allowEmpty showThumbnail on:change={(e) => setLastChorus(e.detail)} />
                <p class="hint"><T id="section_backgrounds.last_chorus_tip" /></p>
            </div>
        {/if}

        <p class="title"><T id="section_backgrounds.order" /></p>
        <ol class="timeline">
            {#each timeline as row}
                <li class:changes={row.changes}>
                    <span class="name">{row.name}{row.last ? " · " + translateText("section_backgrounds.last") : ""}</span>
                    <span class="file">{row.file || "—"}</span>
                </li>
            {/each}
        </ol>
    {/if}
</div>

<style>
    .sectionBackgrounds {
        display: flex;
        flex-direction: column;
        gap: 8px;
        padding: 10px;
    }
    .hint {
        font-size: 0.85em;
        opacity: 0.8;
        line-height: 1.4;
    }
    .last {
        margin-top: 6px;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .title {
        margin-top: 10px;
        font-weight: 600;
    }
    .timeline {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 2px;
        font-variant-numeric: tabular-nums;
    }
    .timeline li {
        display: flex;
        justify-content: space-between;
        gap: 10px;
        padding: 6px 8px;
        border-radius: 6px;
        font-size: 0.9em;
        opacity: 0.65;
    }
    .timeline li.changes {
        opacity: 1;
        background-color: var(--primary-darker);
    }
    .file {
        max-width: 60%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
</style>
