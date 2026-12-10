<script lang="ts">
    // Library › Sobreposições: overlays as large toggles (on/off on the screens), draggable into the service.
    import { overlays, outputs } from "../../../stores"
    import { findMatchingOut, setOutput } from "../../helpers/output"
    import { addProjectItem } from "../../../converters/project"
    import SelectElem from "../../system/SelectElem.svelte"
    import { t } from "../shell/shell"
    import { activeProject } from "../../../stores"

    export let query = ""

    $: list = Object.entries($overlays)
        .filter(([, o]) => o && !(o as any).deleted)
        .map(([id, o]) => ({ id, name: o.name || id, color: o.color }))
        .filter((o) => !query.trim() || o.name.toLowerCase().includes(query.trim().toLowerCase()))
        .sort((a, b) => a.name.localeCompare(b.name))

    $: isOn = (id: string) => findMatchingOut(id, $outputs) !== null

    function addOverlay(id: string) {
        addProjectItem({ id, type: "overlay" } as any)
    }
    function toggle(id: string) {
        setOutput("overlays", id, true)
    }
</script>

<div class="body">
    {#each list as o (o.id)}
        <SelectElem id="overlay" data={o.id} draggable>
            <div class="card" class:on={isOn(o.id)} style={o.color ? `box-shadow: inset 4px 0 0 ${o.color};` : ""}>
                <button class="main" aria-pressed={isOn(o.id)} on:click={() => toggle(o.id)}>
                    <span class="ellipsis name">{o.name}</span>
                    <span class="state">{isOn(o.id) ? t("on_screen") : t("off")}</span>
                </button>
                <button class="iconBtn" aria-label={t("add_to_service")} title={t("add_to_service")} disabled={!$activeProject} on:click={() => addOverlay(o.id)}>+</button>
            </div>
        </SelectElem>
    {:else}
        <p class="empty">{query ? t("no_results") : t("no_overlays")}</p>
    {/each}
</div>

<style>
    .body {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
        gap: 8px;
        padding: 0 16px 16px;
        align-content: start;
    }
    .card {
        display: flex;
        align-items: center;
        border-radius: 12px;
        border: 1px solid var(--line);
        background: var(--surface);
        padding: 4px;
    }
    .card.on {
        border-color: var(--live);
        background: var(--live-soft);
    }
    .main {
        flex: 1;
        min-width: 0;
        min-height: 56px;
        border: none;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        padding: 0 8px;
        display: flex;
        flex-direction: column;
        justify-content: center;
        gap: 2px;
        cursor: pointer;
        border-radius: 8px;
    }
    .name {
        font-weight: 500;
    }
    .state {
        font-size: 12px;
        color: var(--text-3);
    }
    .card.on .state {
        color: var(--live-text);
        font-weight: 600;
    }
    .iconBtn {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-size: 18px;
        cursor: pointer;
    }
    .iconBtn:disabled {
        opacity: 0.35;
        cursor: default;
    }
    button:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .ellipsis {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .empty {
        color: var(--text-2);
        padding: 16px 12px;
    }
</style>
