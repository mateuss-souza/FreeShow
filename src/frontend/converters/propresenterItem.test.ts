import { describe, expect, it } from "vitest"
import { getItemStyle } from "./propresenterBounds"

describe("ProPresenter item positions", () => {
    it("scales a wall slide's box into 1920×1080 units", () => {
        const item = { bounds: { origin: { x: 300, y: 700 }, size: { width: 4337, height: 300 } } }
        expect(getItemStyle(item, { width: 4937, height: 1080 })).toBe("left:116.67px;top:700px;width:1686.66px;height:300px;")
    })
    it("keeps a 1920×1080 slide as it is", () => {
        const item = { bounds: { origin: { x: 50, y: 88 }, size: { width: 1820, height: 904 } } }
        expect(getItemStyle(item, { width: 1920, height: 1080 })).toBe("left:50px;top:88px;width:1820px;height:904px;")
        expect(getItemStyle(item)).toBe("left:50px;top:88px;width:1820px;height:904px;")
    })
})
