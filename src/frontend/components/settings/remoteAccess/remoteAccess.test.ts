import { describe, expect, it } from "vitest"
import { isTailscaleIp, tailscaleIps } from "./remoteAccess"

describe("tailscale addresses", () => {
    it("recognizes 100.64.0.0/10 only", () => {
        expect(isTailscaleIp("100.101.5.9")).toBe(true)
        expect(isTailscaleIp("100.64.0.1")).toBe(true)
        expect(isTailscaleIp("100.127.255.255")).toBe(true)
        expect(isTailscaleIp("100.128.0.1")).toBe(false)
        expect(isTailscaleIp("100.63.0.1")).toBe(false)
        expect(isTailscaleIp("192.168.0.10")).toBe(false)
        expect(isTailscaleIp("localhost")).toBe(false)
    })
    it("keeps each address once", () => {
        expect(tailscaleIps(["192.168.1.2", "100.90.1.1", "100.90.1.1", "localhost"])).toEqual(["100.90.1.1"])
    })
})
