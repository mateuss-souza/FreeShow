// "Acesso de fora": reaching FreeShow from outside the church network through Tailscale.
// Tailscale gives each device an address in 100.64.0.0/10; when this PC has one, the phone remote,
// the stage screens and the Claude connector work from anywhere on the same Tailscale account,
// without opening ports on the router.

export function isTailscaleIp(ip: string) {
    const parts = ip.split(".").map(Number)
    if (parts.length !== 4 || parts.some((p) => isNaN(p) || p < 0 || p > 255)) return false
    return parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127
}

export function tailscaleIps(ips: string[]) {
    return [...new Set(ips.filter(isTailscaleIp))]
}
