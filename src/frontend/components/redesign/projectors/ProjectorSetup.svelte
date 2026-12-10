<script lang="ts">
    // Redesign › Projectors: setting up a projector wall in five steps, one thing at a time.
    // Follows the "Projetores e mesclagem" board of the design canvas and DESIGN.md.
    // Every value is written live, so the wall changes while the operator looks at it.
    import { onMount, tick } from "svelte"
    import { fade } from "svelte/transition"
    import { OUTPUT } from "../../../../types/Channels"
    import { Main } from "../../../../types/IPC/Main"
    import type { BlendCurve, BlendGroupMember } from "../../../../types/Output"
    import { requestMain } from "../../../IPC/main"
    import { outputs } from "../../../stores"
    import { translateText } from "../../../utils/language"
    import { send } from "../../../utils/request"
    import { save } from "../../../utils/save"
    import { assignBlendDisplay, blendCandidates, blendGroupOf, createBlendGroup, setBlendAdjust, setBlendConfig, setBlendOverlap, setBlendPattern, syncBlendSize, type DisplayInfo } from "../../output/blend/blendGroups"
    import { canvasSize, CORNERS, getSlices, normalizeBlendGroup, type CornerId } from "../../output/blend/blendMath"
    import { gammaToPercent, nudgeStep, percentToGamma, projectorSetupOutput, SETUP_STEPS, type SetupStep } from "./projectorSetup"

    const t = (key: string) => translateText("redesign.projectors_" + key)

    // GROUP

    $: openedFrom = $projectorSetupOutput || ""
    // the group of the output it was opened from, or of any output that has one
    $: group = blendGroupOf($outputs[openedFrom]) || (Object.values($outputs).map((o) => blendGroupOf(o)).find(Boolean) as BlendGroupMember | undefined) || null
    $: groupId = group?.groupId || ""
    $: config = group ? normalizeBlendGroup(group.config) : null
    $: size = config ? canvasSize(config) : null
    $: memberIds = group?.members || []

    // creating the wall
    $: candidates = blendCandidates($outputs).filter((c) => !c.inGroup)
    let chosen: string[] = []
    function toggleChosen(id: string) {
        chosen = chosen.includes(id) ? chosen.filter((c) => c !== id) : [...chosen, id]
    }
    function createWall() {
        if (createBlendGroup(chosen)) chosen = []
    }

    // STEPS

    let step: SetupStep = "find"
    $: stepIndex = SETUP_STEPS.indexOf(step)
    $: if (!group) step = "find"

    const stepDetail: Record<SetupStep, () => string> = {
        find: () => (group ? `${memberIds.length} ${t("projectors")}, ${displays.length} ${t("displays_found")}` : t("find_detail")),
        order: () => t("order_detail"),
        seams: () => t("seams_detail"),
        corners: () => t("corners_detail"),
        brightness: () => t("brightness_detail")
    }
    $: stepDone = (s: SetupStep) => {
        if (s === "find") return !!group && allAssigned
        return SETUP_STEPS.indexOf(s) < stepIndex
    }

    function go(next: number) {
        const target = SETUP_STEPS[Math.max(0, Math.min(SETUP_STEPS.length - 1, next))]
        if (target !== "find" && !group) return
        step = target
    }

    // DISPLAYS

    let displays: (DisplayInfo & { scaleFactor?: number })[] = []
    async function loadDisplays() {
        const list: any[] = (await requestMain(Main.GET_DISPLAYS)) || []
        displays = list.map((d) => ({ id: d.id, label: d.label, bounds: d.bounds, scaleFactor: d.scaleFactor }))
    }
    onMount(loadDisplays)
    $: if ($projectorSetupOutput) loadDisplays()

    const sameBounds = (a: any, b: any) => !!a && !!b && a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height
    $: displayOf = (index: number) => {
        const output = $outputs[memberIds[index]]
        return displays.find((d) => String(d.id) === String(output?.screen)) || displays.find((d) => sameBounds(d.bounds, output?.bounds)) || null
    }
    $: projectorOn = (display: DisplayInfo) => memberIds.findIndex((_, i) => displayOf(i)?.id === display.id)
    $: allAssigned = memberIds.length > 0 && memberIds.every((id, i) => $outputs[id] && displayOf(i))
    $: missingOutputs = memberIds.map((id, i) => ($outputs[id] ? -1 : i)).filter((i) => i >= 0)
    $: scaled = memberIds.map((_, i) => ({ i, d: displayOf(i) })).filter((a) => a.d && (a.d.scaleFactor || 1) !== 1)
    $: firstDisplay = memberIds.length ? displayOf(0) : null
    $: sizeMismatch = !!firstDisplay && !!config && (firstDisplay.bounds.width !== (config.displayWidth || config.projectorWidth) || firstDisplay.bounds.height !== (config.displayHeight || config.projectorHeight))

    const physical = (d: DisplayInfo & { scaleFactor?: number }) => `${Math.round(d.bounds.width * (d.scaleFactor || 1))} × ${Math.round(d.bounds.height * (d.scaleFactor || 1))}`

    // the displays drawn to scale
    let mapW = 640
    const MAP_H = 180
    $: mapBox = (() => {
        if (!displays.length) return { minX: 0, minY: 0, scale: 1 }
        const minX = Math.min(...displays.map((d) => d.bounds.x))
        const minY = Math.min(...displays.map((d) => d.bounds.y))
        const maxX = Math.max(...displays.map((d) => d.bounds.x + d.bounds.width))
        const maxY = Math.max(...displays.map((d) => d.bounds.y + d.bounds.height))
        return { minX, minY, scale: Math.min(mapW / (maxX - minX), MAP_H / (maxY - minY)) }
    })()

    // clicking displays fills projector 1, 2, 3… in that order
    let clickIndex = 0
    function pickDisplay(display: DisplayInfo) {
        if (!group) return
        const index = Math.min(clickIndex, memberIds.length - 1)
        assignBlendDisplay(groupId, index, display)
        clickIndex = index + 1 >= memberIds.length ? 0 : index + 1
    }

    // the displays left to right, skipping the one this window is on (the operator's monitor)
    function autoAssign() {
        const cx = window.screenX + window.outerWidth / 2
        const cy = window.screenY + window.outerHeight / 2
        const inside = (d: DisplayInfo) => cx >= d.bounds.x && cx < d.bounds.x + d.bounds.width && cy >= d.bounds.y && cy < d.bounds.y + d.bounds.height
        const list = displays.filter((d) => !inside(d)).sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
        list.slice(0, memberIds.length).forEach((d, i) => assignBlendDisplay(groupId, i, d))
        clickIndex = 0
    }
    $: canAutoAssign = !!group && displays.length > memberIds.length

    function identify() {
        send(
            OUTPUT,
            ["IDENTIFY_SCREENS"],
            displays.map((d) => ({ bounds: d.bounds }))
        )
    }

    // ORDER: swapping two neighbours swaps their displays
    function swapWithNext(index: number) {
        const a = displayOf(index)
        const b = displayOf(index + 1)
        if (!a || !b) return
        assignBlendDisplay(groupId, index, b)
        assignBlendDisplay(groupId, index + 1, a)
    }

    // GRID ON THE WALL

    $: gridOn = (group?.pattern || "none") === "grid"
    function toggleGrid() {
        if (group) setBlendPattern(groupId, gridOn ? "none" : "grid")
    }
    // the grid is what the operator looks at while aligning, so it comes on by itself for those steps
    let autoGridFor = ""
    $: if (group && (step === "seams" || step === "corners") && autoGridFor !== groupId + step) {
        autoGridFor = groupId + step
        if ((group.pattern || "none") === "none") setBlendPattern(groupId, "grid")
    }

    // SEAMS

    $: slices = config ? getSlices(config) : []
    let seam = 0
    $: if (config && seam >= config.overlaps.length) seam = 0
    $: maxOverlap = config ? Math.floor(config.projectorWidth / 2) : 0
    function nudgeOverlap(index: number, delta: number) {
        if (!config) return
        setBlendOverlap(groupId, index, Math.max(0, Math.min(maxOverlap, config.overlaps[index] + delta)))
        seam = index
    }

    // the wall strip, in % of the whole image
    $: pct = (px: number) => (size ? (px / size.width) * 100 : 0)

    let strip: HTMLElement
    let dragging: { seam: number; startX: number; start: number } | null = null
    function startDrag(e: PointerEvent, index: number) {
        if (!config) return
        ;(e.currentTarget as HTMLElement).setPointerCapture(e.pointerId)
        dragging = { seam: index, startX: e.clientX, start: config.overlaps[index] }
        seam = index
    }
    let frame = 0
    function moveDrag(e: PointerEvent) {
        if (!dragging || !size || !strip) return
        const pxPerScreen = size.width / strip.clientWidth
        const { seam: index, startX, start } = dragging
        // dragging the seam to the left makes the overlap wider
        const value = Math.round(Math.max(0, Math.min(maxOverlap, start - (e.clientX - startX) * pxPerScreen)))
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(() => setBlendOverlap(groupId, index, value))
    }
    const endDrag = () => (dragging = null)

    const curves: { id: BlendCurve; label: string }[] = [
        { id: "linear", label: "curve_straight" },
        { id: "smoothstep", label: "curve_smooth" },
        { id: "cosine", label: "curve_very_smooth" }
    ]

    // CORNERS

    let projector = 0
    $: if (projector >= memberIds.length) projector = 0
    $: corners = (config?.adjust?.[projector]?.corners || {}) as { [K in CornerId]?: [number, number] }
    function nudgeCorner(id: CornerId, axis: 0 | 1, delta: number) {
        const next = { ...corners }
        const current: [number, number] = [...(next[id] || [0, 0])] as [number, number]
        current[axis] = Math.max(-300, Math.min(300, current[axis] + delta))
        next[id] = current
        setBlendAdjust(groupId, projector, { corners: next })
    }
    // arrows point where the corner goes on the wall; the stored value is positive away from the centre
    const outward: Record<CornerId, { x: 1 | -1; y: 1 | -1 }> = { tl: { x: -1, y: -1 }, tr: { x: 1, y: -1 }, bl: { x: -1, y: 1 }, br: { x: 1, y: 1 } }
    const moveCorner = (id: CornerId, dx: number, dy: number) => (e: MouseEvent) => {
        const n = nudgeStep(e)
        if (dx) nudgeCorner(id, 0, dx * outward[id].x * n)
        if (dy) nudgeCorner(id, 1, dy * outward[id].y * n)
    }

    // BRIGHTNESS

    $: adjustOf = (i: number) => config?.adjust?.[i] || {}

    // CLOSING

    function close() {
        projectorSetupOutput.set(null)
    }
    function finish() {
        if (group && gridOn) setBlendPattern(groupId, "none")
        save()
        close()
    }
    // keys stay inside the setup: arrows and space must not change slides on the projectors behind it
    function keydown(e: KeyboardEvent) {
        if (!$projectorSetupOutput) return
        e.stopPropagation()
        if (e.key === "Escape") {
            e.preventDefault()
            close()
        }
    }

    let dialog: HTMLElement
    $: if ($projectorSetupOutput) focusDialog()
    async function focusDialog() {
        await tick()
        dialog?.focus()
    }
</script>

{#if $projectorSetupOutput}
    <div class="setup" role="dialog" aria-modal="true" aria-labelledby="projector-setup-title" tabindex="-1" bind:this={dialog} on:keydown={keydown} transition:fade={{ duration: 150 }}>
        <header>
            <div class="titles">
                <h1 id="projector-setup-title">{t("title")}</h1>
                {#if size}
                    <span class="sub num">{memberIds.length} {t("projectors")} · {t("image_of")} {size.width} × {size.height}</span>
                {/if}
            </div>
            {#if group}
                <span class="chip" class:okChip={allAssigned} class:warnChip={!allAssigned}><svg width="8" height="8" aria-hidden="true"><circle cx="4" cy="4" r="4" fill="currentColor" /></svg>{allAssigned ? t("status_ready") : t("status_missing")}</span>
            {/if}
            <div class="spacer"></div>
            {#if group}
                <button class="btn toggle" aria-pressed={gridOn} on:click={toggleGrid}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M3 3h18v18H3zM3 9h18M3 15h18M9 3v18M15 3v18" /></svg>
                    {t("grid")}
                </button>
            {/if}
            <button class="btn primary" on:click={finish}>{t("done")}</button>
            <button class="btn icon" aria-label={t("close")} on:click={close}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
            </button>
        </header>

        <div class="body">
            <nav aria-label={t("steps")}>
                {#each SETUP_STEPS as s, i}
                    <button class="step" class:active={step === s} aria-current={step === s ? "step" : undefined} disabled={s !== "find" && !group} on:click={() => go(i)}>
                        <span class="badge num" class:done={stepDone(s) && step !== s}>{stepDone(s) && step !== s ? "✓" : i + 1}</span>
                        <span class="stepText">
                            <span class="stepTitle">{t("step_" + s)}</span>
                            <span class="stepDetail">{stepDetail[s]()}</span>
                        </span>
                    </button>
                {/each}
            </nav>

            <main>
                <div class="heading">
                    <h2>{t("step_" + step)}</h2>
                    <p>{t("lead_" + step)}</p>
                </div>

                {#if step === "find"}
                    {#if !group}
                        <section class="card list">
                            {#each candidates as c}
                                <label class="pick">
                                    <input type="checkbox" checked={chosen.includes(c.id)} on:change={() => toggleChosen(c.id)} />
                                    <span>{c.name}</span>
                                </label>
                            {:else}
                                <p class="muted">{t("no_outputs")}</p>
                            {/each}
                        </section>
                        <div class="row">
                            <button class="btn primary" disabled={chosen.length < 2} on:click={createWall}>{t("create_wall")}</button>
                            <span class="muted">{t("create_hint")}</span>
                        </div>
                    {:else}
                        <div class="row">
                            {#if canAutoAssign}<button class="btn primary" on:click={autoAssign}>{t("auto_assign")}</button>{/if}
                            <button class="btn" on:click={identify}>{translateText("settings.identify_screens")}</button>
                            <button class="btn" on:click={loadDisplays}>{t("refresh")}</button>
                        </div>
                        <section class="card">
                            <p class="muted">{t("click_hint")} <b>{t("projector")} {Math.min(clickIndex, memberIds.length - 1) + 1}</b></p>
                            <div class="map" bind:clientWidth={mapW} style="height: {MAP_H}px;">
                                {#each displays as d (d.id)}
                                    {@const on = projectorOn(d)}
                                    <button class="display" class:assigned={on >= 0} style="left: {(d.bounds.x - mapBox.minX) * mapBox.scale}px; top: {(d.bounds.y - mapBox.minY) * mapBox.scale}px; width: {d.bounds.width * mapBox.scale - 4}px; height: {d.bounds.height * mapBox.scale - 4}px;" on:click={() => pickDisplay(d)}>
                                        {#if on >= 0}<b class="num">{on + 1}</b>{/if}
                                        <span class="ellipsis">{d.label || t("display")}</span>
                                        <span class="ellipsis num" class:warnText={(d.scaleFactor || 1) !== 1}>{physical(d)}{(d.scaleFactor || 1) !== 1 ? ` · ${Math.round((d.scaleFactor || 1) * 100)}%` : ""}</span>
                                    </button>
                                {/each}
                            </div>
                        </section>
                    {/if}
                {:else if step === "order"}
                    <section class="card list">
                        {#each memberIds as id, i}
                            {@const d = displayOf(i)}
                            <div class="orderRow">
                                <span class="badge big num">{i + 1}</span>
                                <span class="stepText">
                                    <span class="stepTitle">{t(i === 0 ? "left" : i === memberIds.length - 1 ? "right" : "middle")}</span>
                                    <span class="stepDetail">{$outputs[id]?.name || t("output_deleted")} · {d ? d.label || physical(d) : t("no_display")}</span>
                                </span>
                                {#if i < memberIds.length - 1}
                                    <button class="btn" disabled={!d || !displayOf(i + 1)} on:click={() => swapWithNext(i)}>{t("swap")} {i + 1} ↔ {i + 2}</button>
                                {/if}
                            </div>
                        {/each}
                    </section>
                    <div class="row">
                        <button class="btn" on:click={identify}>{translateText("settings.identify_screens")}</button>
                        <span class="muted">{t("order_hint")}</span>
                    </div>
                {:else if step === "seams" && config && size}
                    <section class="card wallCard">
                        <div class="wall" bind:this={strip} role="img" aria-label={t("wall_label")} on:pointermove={moveDrag} on:pointerup={endDrag} on:pointercancel={endDrag}>
                            {#each slices as slice, i}
                                <div class="projector" style="left: {pct(slice.canvasX)}%; width: {pct(slice.width)}%;">
                                    <b class="num">{i + 1}</b>
                                    <span class="ellipsis">{$outputs[memberIds[i]]?.name || ""}</span>
                                </div>
                            {/each}
                            {#each config.overlaps as overlap, i}
                                {@const next = slices[i + 1]}
                                {#if next}
                                    <div class="band" class:selected={seam === i} style="left: {pct(next.canvasX)}%; width: {Math.max(0.3, pct(overlap))}%;"></div>
                                    <button class="handle" class:selected={seam === i} style="left: {pct(next.canvasX)}%;" aria-label="{t('seam')} {i + 1}–{i + 2}" on:pointerdown={(e) => startDrag(e, i)}></button>
                                {/if}
                            {/each}
                        </div>
                        <div class="clusters">
                            {#each config.overlaps as overlap, i}
                                {@const next = slices[i + 1]}
                                {#if next}
                                    <div class="cluster" class:selected={seam === i} role="group" aria-label="{t('seam')} {i + 1}–{i + 2}" style="left: {pct(next.canvasX + overlap / 2)}%;">
                                        <button class="step-btn" aria-label={t("less")} on:click={(e) => nudgeOverlap(i, -nudgeStep(e))}>−</button>
                                        <button class="value num" aria-pressed={seam === i} on:click={() => (seam = i)}>{overlap}<span> px</span></button>
                                        <button class="step-btn" aria-label={t("more")} on:click={(e) => nudgeOverlap(i, nudgeStep(e))}>+</button>
                                    </div>
                                {/if}
                            {/each}
                        </div>
                        <span class="muted small">{t("shift_hint")}</span>
                    </section>

                    <section class="card">
                        <h3>{t("all_seams")}</h3>
                        <div class="twoCols">
                            <div class="field">
                                <label for="seam-gamma">{t("seam_brightness")} <span class="num muted">{config.gamma.toFixed(2)}</span></label>
                                <input id="seam-gamma" type="range" min="0" max="100" step="1" value={gammaToPercent(config.gamma)} on:input={(e) => setBlendConfig(groupId, { gamma: percentToGamma(Number(e.currentTarget.value)) })} />
                                <div class="scale"><span>{t("darker_band")}</span><span>{t("lighter_band")}</span></div>
                            </div>
                            <div class="field">
                                <span class="label">{t("transition")}</span>
                                <div class="segmented" role="radiogroup" aria-label={t("transition")}>
                                    {#each curves as c}
                                        <button role="radio" aria-checked={config.curve === c.id} class:on={config.curve === c.id} on:click={() => setBlendConfig(groupId, { curve: c.id })}>{t(c.label)}</button>
                                    {/each}
                                </div>
                            </div>
                        </div>
                    </section>
                {:else if step === "corners" && config}
                    <div class="segmented wide" role="radiogroup" aria-label={t("projector")}>
                        {#each memberIds as _id, i}
                            <button role="radio" aria-checked={projector === i} class:on={projector === i} on:click={() => (projector = i)}>{t("projector")} {i + 1}</button>
                        {/each}
                    </div>
                    <section class="card corners">
                        {#each CORNERS as id}
                            <div class="corner {id}">
                                <span class="stepTitle">{translateText("screen.blend_corner_" + id)}</span>
                                <div class="pad">
                                    <button class="step-btn up" aria-label={t("up")} on:click={moveCorner(id, 0, -1)}>↑</button>
                                    <button class="step-btn left" aria-label={t("left_arrow")} on:click={moveCorner(id, -1, 0)}>←</button>
                                    <span class="num padValue">{corners[id]?.[0] || 0}, {corners[id]?.[1] || 0}</span>
                                    <button class="step-btn right" aria-label={t("right_arrow")} on:click={moveCorner(id, 1, 0)}>→</button>
                                    <button class="step-btn down" aria-label={t("down")} on:click={moveCorner(id, 0, 1)}>↓</button>
                                </div>
                            </div>
                        {/each}
                    </section>
                    <div class="row">
                        <button class="btn" on:click={() => setBlendAdjust(groupId, projector, { corners: {} })}>{t("corners_reset")}</button>
                        <span class="muted">{t("shift_hint")}</span>
                    </div>
                {:else if step === "brightness" && config}
                    <section class="card list">
                        {#each memberIds as _id, i}
                            {@const value = Math.round((adjustOf(i).brightness ?? 1) * 100)}
                            <div class="field">
                                <label for="bright-{i}">{t("projector")} {i + 1} <span class="num muted">{value}%</span></label>
                                <input id="bright-{i}" type="range" min="30" max="100" step="1" {value} on:input={(e) => setBlendAdjust(groupId, i, { brightness: Number(e.currentTarget.value) / 100 })} />
                            </div>
                        {/each}
                    </section>
                    <section class="card">
                        <h3>{t("blacks")}</h3>
                        <div class="twoCols">
                            <div class="field">
                                <label for="black-level">{t("black_level")} <span class="num muted">{(config.blackLevel * 100).toFixed(1)}%</span></label>
                                <input id="black-level" type="range" min="0" max="25" step="0.5" value={config.blackLevel * 100} on:input={(e) => setBlendConfig(groupId, { blackLevel: Number(e.currentTarget.value) / 100 })} />
                            </div>
                            <div class="field">
                                <label for="black-feather">{t("black_feather")} <span class="num muted">{config.blackFeather} px</span></label>
                                <input id="black-feather" type="range" min="0" max="400" step="5" value={config.blackFeather} on:input={(e) => setBlendConfig(groupId, { blackFeather: Number(e.currentTarget.value) })} />
                            </div>
                        </div>
                        <div class="row">
                            <button class="btn" aria-pressed={group?.pattern === "black"} on:click={() => setBlendPattern(groupId, group?.pattern === "black" ? "none" : "black")}>{t("test_black")}</button>
                            <button class="btn" aria-pressed={group?.pattern === "white"} on:click={() => setBlendPattern(groupId, group?.pattern === "white" ? "none" : "white")}>{t("test_white")}</button>
                        </div>
                    </section>
                {/if}

                <footer>
                    {#if stepIndex > 0}
                        <button class="btn" on:click={() => go(stepIndex - 1)}>{t("back")}: {t("step_" + SETUP_STEPS[stepIndex - 1]).toLowerCase()}</button>
                    {:else}
                        <span></span>
                    {/if}
                    {#if stepIndex < SETUP_STEPS.length - 1}
                        <button class="btn primary" disabled={!group} on:click={() => go(stepIndex + 1)}>{t("next")}: {t("step_" + SETUP_STEPS[stepIndex + 1]).toLowerCase()}</button>
                    {:else}
                        <button class="btn primary" on:click={finish}>{t("done")}</button>
                    {/if}
                </footer>
            </main>

            <aside aria-label={t("help")}>
                {#if step === "seams" || step === "corners"}
                    <section class="card">
                        <h3>{t("if_you_see")}</h3>
                        {#each step === "seams" ? ["bent", "gap", "light"] : ["tilted", "letters"] as key}
                            <p class="legend"><b>{t("see_" + key)}</b> → <span class="muted">{t("do_" + key)}</span></p>
                        {/each}
                    </section>
                {/if}

                {#if missingOutputs.length}
                    <section class="card warn">
                        <h3>{t("warn_missing_title")}</h3>
                        <p>{missingOutputs.map((i) => t("projector") + " " + (i + 1)).join(", ")}: {t("warn_missing")}</p>
                    </section>
                {/if}
                {#if scaled.length}
                    <section class="card warn">
                        <h3>{t("warn_scale_title")} {Math.round((scaled[0].d?.scaleFactor || 1) * 100)}%</h3>
                        <p>{t("warn_scale")}</p>
                    </section>
                {/if}
                {#if sizeMismatch && firstDisplay}
                    <section class="card warn">
                        <h3>{t("warn_size_title")}</h3>
                        <p class="num">{t("warn_size")} {firstDisplay.bounds.width} × {firstDisplay.bounds.height}</p>
                        <button class="btn" on:click={() => firstDisplay && syncBlendSize(groupId, firstDisplay.bounds.width, firstDisplay.bounds.height)}>{t("use_display_size")}</button>
                    </section>
                {/if}
            </aside>
        </div>
    </div>
{/if}

<style>
    /* tokens from DESIGN.md */
    .setup {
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
        --accent-line: #4a3a16;
        --accent-text: #ffd08a;
        --ok: #5bd49a;
        --ok-soft: #12271d;
        --warn-soft: #2b220f;
        --warn-text: #e8d6b0;
        --wall: #1b2340;
        --projector: #9db8f5;
        --r-sm: 8px;
        --r-md: 12px;
        --r-lg: 16px;
        --ease: cubic-bezier(0.2, 0, 0, 1);

        position: fixed;
        inset: 0;
        z-index: 5000;
        display: flex;
        flex-direction: column;
        background: var(--bg);
        color: var(--text);
        font-family: Inter, system-ui, sans-serif;
        font-size: 14px;
        outline: none;
    }
    .num {
        font-variant-numeric: tabular-nums;
    }
    .muted {
        color: var(--text-2);
    }
    .small {
        font-size: 12px;
    }
    .ellipsis {
        max-width: 100%;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    h1,
    h2,
    h3,
    p {
        margin: 0;
    }

    header {
        min-height: 72px;
        padding: 12px 24px;
        border-bottom: 1px solid var(--line);
        display: flex;
        align-items: center;
        gap: 16px;
        flex-wrap: wrap;
        box-sizing: border-box;
    }
    .titles {
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    h1 {
        font-size: 20px;
        font-weight: 600;
    }
    .sub {
        color: var(--text-2);
    }
    .chip {
        height: 32px;
        padding: 0 12px;
        border-radius: 999px;
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 500;
    }
    .okChip {
        background: var(--ok-soft);
        color: var(--ok);
    }
    .warnChip {
        background: var(--warn-soft);
        color: var(--accent);
    }
    .spacer {
        flex: 1;
    }

    /* buttons */
    button {
        font: inherit;
        color: inherit;
        cursor: pointer;
        transition:
            transform 150ms var(--ease),
            background-color 150ms var(--ease),
            border-color 150ms var(--ease);
    }
    button:active:not(:disabled) {
        transform: scale(0.97);
    }
    button:focus-visible,
    input:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    button:disabled {
        opacity: 0.45;
        cursor: default;
    }
    .btn {
        min-height: 44px;
        padding: 0 16px;
        border-radius: var(--r-sm);
        border: 1px solid var(--line-strong);
        background: transparent;
        color: var(--text);
        font-weight: 500;
        display: inline-flex;
        align-items: center;
        gap: 8px;
    }
    .btn:hover:not(:disabled) {
        background: var(--surface-2);
    }
    .btn.primary {
        border: none;
        background: var(--accent);
        color: var(--accent-ink);
        font-weight: 600;
        padding: 0 24px;
    }
    .btn.primary:hover:not(:disabled) {
        background: var(--accent-text);
    }
    .btn.toggle[aria-pressed="true"],
    .btn[aria-pressed="true"] {
        border-color: var(--accent-line);
        background: var(--accent-soft);
        color: var(--accent-text);
    }
    .btn.icon {
        width: 44px;
        padding: 0;
        justify-content: center;
        border-color: transparent;
    }

    .body {
        flex: 1;
        min-height: 0;
        display: flex;
    }
    nav {
        width: 280px;
        flex: none;
        border-right: 1px solid var(--line);
        padding: 24px 16px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        box-sizing: border-box;
        overflow-y: auto;
    }
    /* row radius 12 = badge radius 4 + padding 8 */
    .step {
        width: 100%;
        min-height: 64px;
        border-radius: 12px;
        padding: 8px;
        display: flex;
        align-items: center;
        gap: 12px;
        border: 1px solid transparent;
        background: transparent;
        text-align: left;
    }
    .step:hover:not(:disabled) {
        background: var(--surface);
    }
    .step.active {
        background: var(--accent-soft);
        border-color: var(--accent-line);
    }
    .badge {
        width: 32px;
        height: 32px;
        border-radius: 4px;
        flex: none;
        display: flex;
        align-items: center;
        justify-content: center;
        font-weight: 600;
        background: var(--surface-2);
        color: var(--text-2);
    }
    .step.active .badge {
        background: var(--accent);
        color: var(--accent-ink);
    }
    .badge.done {
        background: var(--ok-soft);
        color: var(--ok);
    }
    .badge.big {
        width: 44px;
        height: 44px;
        font-size: 20px;
        border-radius: 8px;
    }
    .stepText {
        display: flex;
        flex-direction: column;
        gap: 4px;
        flex: 1;
        min-width: 0;
    }
    .stepTitle {
        font-weight: 600;
    }
    .stepDetail {
        font-size: 12px;
        color: var(--text-2);
        line-height: 1.4;
    }

    main {
        flex: 1;
        min-width: 0;
        padding: 24px;
        display: flex;
        flex-direction: column;
        gap: 24px;
        overflow-y: auto;
        box-sizing: border-box;
    }
    .heading {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    h2 {
        font-size: 28px;
        font-weight: 600;
    }
    .heading p {
        font-size: 16px;
        color: var(--text-2);
        line-height: 1.5;
        max-width: 680px;
    }
    h3 {
        font-size: 16px;
        font-weight: 600;
    }
    .card {
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: var(--r-lg);
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;
    }
    .card.list {
        gap: 12px;
    }
    .row {
        display: flex;
        align-items: center;
        gap: 12px;
        flex-wrap: wrap;
    }
    .pick {
        min-height: 44px;
        display: flex;
        align-items: center;
        gap: 12px;
        cursor: pointer;
    }
    .pick input {
        width: 20px;
        height: 20px;
        accent-color: var(--accent);
    }

    /* displays */
    .map {
        position: relative;
        width: 100%;
    }
    .display {
        position: absolute;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        padding: 4px;
        border-radius: 4px;
        border: 2px solid var(--line-strong);
        background: var(--bg);
        font-size: 12px;
        overflow: hidden;
        box-sizing: border-box;
    }
    .display:hover {
        border-color: var(--accent);
    }
    .display.assigned {
        border-color: var(--projector);
        background: rgba(157, 184, 245, 0.08);
    }
    .display b {
        font-size: 20px;
    }
    .warnText {
        color: var(--accent);
    }

    .orderRow {
        display: flex;
        align-items: center;
        gap: 12px;
        min-height: 56px;
    }

    /* wall */
    .wallCard {
        padding: 8px 8px 16px;
    }
    .wall {
        position: relative;
        height: 200px;
        border-radius: var(--r-sm);
        overflow: hidden;
        background-color: var(--wall);
        background-image: linear-gradient(rgba(255, 255, 255, 0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255, 255, 255, 0.1) 1px, transparent 1px);
        background-size: 24px 24px;
        touch-action: none;
    }
    .projector {
        position: absolute;
        top: 0;
        bottom: 0;
        border: 2px solid var(--projector);
        border-radius: 4px;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 4px;
        background: rgba(157, 184, 245, 0.06);
        font-size: 12px;
        color: var(--text-2);
        padding: 0 8px;
    }
    .projector b {
        font-size: 28px;
        color: var(--text);
        font-weight: 600;
    }
    .band {
        position: absolute;
        top: 0;
        bottom: 0;
        pointer-events: none;
        background: repeating-linear-gradient(45deg, rgba(245, 181, 68, 0.25) 0 6px, rgba(245, 181, 68, 0.08) 6px 12px);
    }
    .band.selected {
        background: repeating-linear-gradient(45deg, rgba(245, 181, 68, 0.45) 0 6px, rgba(245, 181, 68, 0.12) 6px 12px);
        box-shadow: inset 0 0 0 2px var(--accent);
    }
    /* 44 px hit area around a 20 px visible grip */
    .handle {
        position: absolute;
        top: 50%;
        width: 44px;
        height: 64px;
        transform: translate(-50%, -50%);
        border: none;
        background: transparent;
        padding: 0;
        cursor: ew-resize;
        z-index: 2;
    }
    .handle::before {
        content: "";
        position: absolute;
        left: 12px;
        top: 8px;
        width: 20px;
        height: 48px;
        border-radius: 4px;
        border: 2px solid var(--accent);
        background: var(--bg);
        box-sizing: border-box;
    }
    .handle.selected::before,
    .handle:hover::before {
        background: var(--accent);
    }
    .handle:active {
        transform: translate(-50%, -50%) scale(0.97);
    }
    .clusters {
        position: relative;
        height: 54px;
    }
    /* cluster radius 12 = button radius 8 + padding 4 */
    .cluster {
        position: absolute;
        top: 0;
        transform: translateX(-50%);
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--bg);
        border: 1px solid var(--line);
    }
    .cluster.selected {
        border-color: var(--accent);
    }
    .step-btn {
        width: 44px;
        height: 44px;
        border-radius: var(--r-sm);
        border: none;
        background: var(--surface-2);
        font-size: 20px;
        font-weight: 600;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .step-btn:hover {
        background: var(--line-strong);
    }
    .value {
        min-width: 80px;
        height: 44px;
        border: none;
        background: transparent;
        font-size: 20px;
        font-weight: 600;
    }
    .value span {
        font-size: 12px;
        font-weight: 500;
        color: var(--text-3);
    }

    .twoCols {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
        gap: 24px;
    }
    .field {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .field label,
    .field .label {
        color: var(--text-2);
        display: flex;
        justify-content: space-between;
    }
    input[type="range"] {
        width: 100%;
        height: 44px;
        margin: 0;
        accent-color: var(--accent);
        cursor: pointer;
    }
    .scale {
        display: flex;
        justify-content: space-between;
        font-size: 12px;
        color: var(--text-3);
    }
    /* segmented: track radius 12 = option radius 8 + padding 4 */
    .segmented {
        display: flex;
        padding: 4px;
        gap: 4px;
        border-radius: 12px;
        background: var(--bg);
        border: 1px solid var(--line);
    }
    .segmented.wide {
        align-self: flex-start;
    }
    .segmented button {
        flex: 1;
        min-height: 44px;
        padding: 0 16px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font-weight: 500;
        white-space: nowrap;
    }
    .segmented button.on {
        background: var(--surface-2);
        color: var(--text);
    }

    /* corners: laid out like the wall's four corners */
    .corners {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 24px;
    }
    .corner {
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .corner.tr,
    .corner.br {
        align-items: flex-end;
    }
    .pad {
        display: grid;
        grid-template-columns: 44px 96px 44px;
        grid-template-rows: 44px 44px 44px;
        gap: 4px;
        align-items: center;
        justify-items: center;
    }
    .pad .up {
        grid-column: 2;
        grid-row: 1;
    }
    .pad .left {
        grid-column: 1;
        grid-row: 2;
    }
    .padValue {
        grid-column: 2;
        grid-row: 2;
        font-weight: 600;
    }
    .pad .right {
        grid-column: 3;
        grid-row: 2;
    }
    .pad .down {
        grid-column: 2;
        grid-row: 3;
    }

    footer {
        margin-top: auto;
        display: flex;
        justify-content: space-between;
        gap: 16px;
        flex-wrap: wrap;
    }

    aside {
        width: 320px;
        flex: none;
        border-left: 1px solid var(--line);
        padding: 24px 16px;
        display: flex;
        flex-direction: column;
        gap: 16px;
        box-sizing: border-box;
        overflow-y: auto;
    }
    .legend {
        line-height: 1.5;
    }
    .legend b {
        font-weight: 600;
    }
    .card.warn {
        background: var(--warn-soft);
        border-color: var(--accent-line);
        gap: 12px;
    }
    .card.warn h3 {
        font-size: 14px;
        color: var(--accent-text);
    }
    .card.warn p {
        color: var(--warn-text);
        line-height: 1.5;
    }

    @media (max-width: 1100px) {
        aside {
            display: none;
        }
    }
</style>
