<script lang="ts">
    // Settings › Connection › "Acesso de fora": the addresses to use from anywhere through Tailscale.
    import qrcode from "qrcode-generator"
    import { onMount } from "svelte"
    import { Main } from "../../../../types/IPC/Main"
    import { requestMain, sendMain } from "../../../IPC/main"
    import { disabledServers, ports } from "../../../stores"
    import T from "../../helpers/T.svelte"
    import MaterialButton from "../../inputs/MaterialButton.svelte"
    import { tailscaleIps } from "./remoteAccess"

    let ips: string[] = []
    async function load() {
        ips = tailscaleIps((await requestMain(Main.IP)) || [])
    }
    onMount(load)

    $: ip = ips[0] || ""
    $: remoteUrl = ip ? `http://${ip}:${$ports.remote || 5510}` : ""
    $: stageUrl = ip ? `http://${ip}:${$ports.stage || 5511}` : ""

    let qrImg = ""
    $: if (remoteUrl) {
        const qr = qrcode(0, "L")
        qr.addData(remoteUrl)
        qr.make()
        qrImg = qr.createImgTag(5, 8)
    }

    function copy(text: string) {
        navigator.clipboard?.writeText(text).catch(() => null)
    }
</script>

<div class="access">
    {#if ip}
        <p class="tip"><T id="remote_access.found" /></p>
        <div class="row">
            <div class="qr" aria-hidden="true">{@html qrImg}</div>
            <div class="urls">
                <span class="label"><T id="remote_access.remote" /></span>
                <button class="url" on:click={() => copy(remoteUrl)} title="Copy">{remoteUrl}</button>
                <span class="label"><T id="remote_access.stage" /></span>
                <button class="url" on:click={() => copy(stageUrl)} title="Copy">{stageUrl}</button>
                <span class="label"><T id="remote_access.claude" /></span>
                <span class="value">{ip}</span>
            </div>
        </div>
        {#if $disabledServers.remote}
            <p class="warn"><T id="remote_access.remote_off" /></p>
        {/if}
        <p class="tip"><T id="remote_access.password_tip" /></p>
    {:else}
        <p class="tip"><T id="remote_access.none" /></p>
        <ol class="steps">
            <li><T id="remote_access.step1" /></li>
            <li><T id="remote_access.step2" /></li>
            <li><T id="remote_access.step3" /></li>
        </ol>
        <div class="buttons">
            <MaterialButton variant="outlined" icon="launch" on:click={() => sendMain(Main.URL, "https://tailscale.com/download")}><T id="remote_access.download" /></MaterialButton>
            <MaterialButton variant="text" icon="refresh" on:click={load}><T id="remote_access.check_again" /></MaterialButton>
        </div>
    {/if}
    <p class="warn small"><T id="remote_access.no_ports" /></p>
</div>

<style>
    .access {
        display: flex;
        flex-direction: column;
        gap: 10px;
        padding: 6px 0 12px;
    }
    .tip {
        font-size: 0.9em;
        opacity: 0.85;
        line-height: 1.45;
    }
    .warn {
        color: #f5b544;
        font-size: 0.9em;
        line-height: 1.45;
    }
    .small {
        font-size: 0.8em;
        opacity: 0.8;
    }
    .row {
        display: flex;
        gap: 16px;
        align-items: center;
        flex-wrap: wrap;
    }
    .qr :global(img) {
        border-radius: 8px;
        background: #fff;
        padding: 6px;
        display: block;
    }
    .urls {
        display: flex;
        flex-direction: column;
        gap: 4px;
        min-width: 0;
    }
    .label {
        font-size: 0.8em;
        opacity: 0.7;
        margin-top: 4px;
    }
    .url {
        font: inherit;
        font-weight: 600;
        font-variant-numeric: tabular-nums;
        background: transparent;
        border: none;
        color: var(--text);
        padding: 0;
        text-align: left;
        cursor: copy;
    }
    .value {
        font-weight: 600;
        font-variant-numeric: tabular-nums;
    }
    .steps {
        margin: 0;
        padding-left: 20px;
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: 0.9em;
        line-height: 1.45;
    }
    .buttons {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }
</style>
