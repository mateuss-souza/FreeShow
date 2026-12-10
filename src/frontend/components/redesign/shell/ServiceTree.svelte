<script lang="ts">
    // Services and events: recent services, the folder tree (events are folders of services), templates.
    import { activeProject, folders, projects, projectTemplates } from "../../../stores"
    import { keysToID } from "../../helpers/array"
    import { buildTree, sortServices } from "./rundownModel"
    import { createFromTemplate, createService, deleteService, t } from "./shell"

    let open = new Set<string>()
    // the folder of the open service starts open
    $: if ($activeProject) openParents($activeProject)
    function openParents(id: string) {
        let parent = $projects[id]?.parent
        let changed = false
        while (parent && parent !== "/" && $folders[parent]) {
            if (!open.has(parent)) {
                open.add(parent)
                changed = true
            }
            parent = $folders[parent].parent
        }
        if (changed) open = new Set(open)
    }
    function toggle(id: string) {
        if (open.has(id)) open.delete(id)
        else open.add(id)
        open = new Set(open)
    }

    $: recent = sortServices(keysToID($projects) as any).slice(0, 5) as any[]
    $: tree = buildTree($folders as any, $projects as any, open)
    $: templates = keysToID($projectTemplates).filter((a: any) => !a.deleted)

    const date = (ms?: number) => (ms ? new Date(ms).toLocaleDateString(undefined, { day: "2-digit", month: "short" }) : "")
</script>

<nav class="tree" aria-label={t("services_events")}>
    <div class="head">
        <h2>{t("services_events")}</h2>
        <button class="iconBtn" aria-label={t("new_service")} title={t("new_service")} on:click={() => createService()}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg>
        </button>
    </div>

    <div class="scroll">
        {#if recent.length}
            <h3>{t("recent")}</h3>
            {#each recent as p (p.id)}
                <div class="row" class:selected={$activeProject === p.id}>
                    <button class="node" class:selected={$activeProject === p.id} on:click={() => activeProject.set(p.id)}>
                        <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
                        <span class="label">{p.name}</span>
                        <span class="meta num">{date(p.used || p.modified || p.created)}</span>
                    </button>
                    <button class="del" aria-label="{t('delete_service')}: {p.name}" title={t("delete_service")} on:click={() => deleteService(p.id)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg></button>
                </div>
            {/each}
        {/if}

        <h3>{t("all_services")}</h3>
        {#each tree as node (node.kind + node.id)}
            {#if node.kind === "folder"}
                <button class="node" style="padding-left: {8 + node.depth * 16}px;" aria-expanded={open.has(node.id)} on:click={() => toggle(node.id)}>
                    <svg class="icon folder" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 7a2 2 0 0 1 2-2h4l2 2h8a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" /></svg>
                    <span class="label">{node.name}</span>
                    <span class="meta num">{node.count}</span>
                </button>
            {:else}
                <div class="row" class:selected={$activeProject === node.id}>
                    <button class="node" class:selected={$activeProject === node.id} style="padding-left: {8 + node.depth * 16}px;" on:click={() => activeProject.set(node.id)}>
                        <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M4 6h16M4 12h16M4 18h10" /></svg>
                        <span class="label">{node.name}</span>
                        <span class="meta num">{node.count}</span>
                    </button>
                    <button class="del" aria-label="{t('delete_service')}: {node.name}" title={t("delete_service")} on:click={() => deleteService(node.id)}><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" /></svg></button>
                </div>
            {/if}
        {:else}
            <p class="empty">{t("no_services")}</p>
        {/each}

        {#if templates.length}
            <h3>{t("templates")}</h3>
            {#each templates as tpl (tpl.id)}
                <button class="node" title={t("from_template")} on:click={() => createFromTemplate(tpl.id)}>
                    <svg class="icon" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M5 4h14v16H5zM9 8h6M9 12h6M9 16h3" /></svg>
                    <span class="label">{tpl.name}</span>
                    <span class="meta">{t("use")}</span>
                </button>
            {/each}
        {/if}
    </div>

    <button class="btn" on:click={() => createService()}>{t("new_service")}</button>
</nav>

<style>
    .tree {
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
        height: 100%;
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
    h3 {
        margin: 16px 8px 4px;
        font-size: 12px;
        font-weight: 600;
        color: var(--text-3);
    }
    .scroll {
        flex: 1;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    /* the delete button only takes room on the row you are on or point at */
    .row {
        display: flex;
        align-items: center;
    }
    .row .node {
        flex: 1;
        min-width: 0;
    }
    .del {
        display: none;
        flex: none;
        width: 36px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        cursor: pointer;
        align-items: center;
        justify-content: center;
    }
    .row:hover .del,
    .row:focus-within .del,
    .row.selected .del {
        display: flex;
    }
    .del:hover {
        background: var(--live-soft, rgba(229, 72, 77, 0.15));
        color: var(--live, #e5484d);
    }
    .del:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .node {
        width: 100%;
        min-height: 44px;
        border-radius: 8px;
        padding: 4px 8px;
        display: flex;
        align-items: center;
        gap: 8px;
        background: transparent;
        border: 1px solid transparent;
        color: var(--text);
        font: inherit;
        font-size: 14px;
        text-align: left;
        cursor: pointer;
        transition: background-color 150ms var(--ease);
    }
    .node:hover {
        background: var(--surface);
    }
    .node.selected {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .node:focus-visible,
    .iconBtn:focus-visible,
    .btn:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .icon {
        flex: none;
        color: var(--text-2);
    }
    .icon.folder {
        color: var(--accent);
    }
    .label {
        flex: 1;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .meta {
        font-size: 12px;
        color: var(--text-3);
        flex: none;
    }
    .num {
        font-variant-numeric: tabular-nums;
    }
    .iconBtn {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        cursor: pointer;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .iconBtn:hover {
        background: var(--surface-2);
        color: var(--text);
    }
    .btn {
        min-height: 44px;
        border-radius: 8px;
        border: 1px dashed var(--line-strong);
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
    }
    .btn:active,
    .iconBtn:active,
    .node:active {
        transform: scale(0.98);
    }
    .empty {
        color: var(--text-2);
        padding: 8px;
    }
</style>
