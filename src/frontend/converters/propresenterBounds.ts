// The text box of an imported ProPresenter slide, in FreeShow units.
const DEFAULT_ITEM_STYLE = "top:88px;left:50px;height:904px;width:1820px;"

// FreeShow places items in 1920×1080 units whatever the slide size, so a box from a ProPresenter
// slide of another size (e.g. a 4937×1080 wall) is scaled into those units
export function getItemStyle(item: any, slideSize?: { width?: number; height?: number }): string {
    const bounds = item.bounds
    if (!bounds) return DEFAULT_ITEM_STYLE

    const { origin: pos, size } = bounds
    if (!pos || !size || Object.keys(pos).length !== 2 || Object.keys(size).length !== 2) return DEFAULT_ITEM_STYLE

    const sx = Number(slideSize?.width) > 0 ? 1920 / Number(slideSize!.width) : 1
    const sy = Number(slideSize?.height) > 0 ? 1080 / Number(slideSize!.height) : 1
    const r = (n: number) => Math.round(Number(n) * 100) / 100
    return `left:${r(pos.x * sx)}px;top:${r(pos.y * sy)}px;width:${r(size.width * sx)}px;height:${r(size.height * sy)}px;`
}
