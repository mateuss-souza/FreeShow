// "Bíblia como no ProPresenter": a scripture template like the church's ProPresenter Bible slides.
// White capital letters in the middle of the screen, the verse number small before the text and the
// reference small underneath. One verse per slide. Normal FreeShow data: the template can be changed in
// the classic editor (Templates), and `keepVerseNumber` keeps the number on single-verse slides (FreeShow
// hides it there when the slide also shows a reference).
import { get } from "svelte/store"
import type { Template } from "../../../../types/Show"
import { scriptureSettings, templates } from "../../../stores"
import { translateText } from "../../../utils/language"

export const BIBLE_TEMPLATE_ID = "fork_bible_propresenter"

export function bibleTemplate(): Template {
    return {
        name: translateText("redesign.bible_template") || "Bible like ProPresenter",
        color: "#f5b544",
        category: "scripture",
        settings: { mode: "scripture", keepVerseNumber: true } as any,
        items: [
            {
                type: "text",
                // in FreeShow's 1920×1080 units
                style: "top: 140px;left: 96px;width: 1728px;height: 640px;",
                align: "align-items: center;",
                textFit: "shrinkToFit",
                lines: [
                    {
                        align: "text-align: center;",
                        text: [
                            { value: "{scripture_number} ", style: "font-size: 44px;font-weight: 600;color: #FFFFFF;vertical-align: super;" },
                            { value: "{scripture_text}", style: "font-size: 84px;font-weight: 600;color: #FFFFFF;text-transform: uppercase;line-height: 1.25;" }
                        ]
                    }
                ]
            } as any,
            {
                type: "text",
                style: "top: 820px;left: 96px;width: 1728px;height: 100px;",
                align: "align-items: center;",
                lines: [{ align: "text-align: center;", text: [{ value: "{scripture_reference}", style: "font-size: 44px;font-weight: 600;color: rgb(255 255 255 / 0.85);" }] }]
            } as any
        ]
    }
}

export function isBibleThemeApplied() {
    return get(scriptureSettings).template === BIBLE_TEMPLATE_ID && !!get(templates)[BIBLE_TEMPLATE_ID]
}

/** creates the template (if missing), makes it the Bible template, one verse per slide */
export function applyBibleTheme() {
    if (!get(templates)[BIBLE_TEMPLATE_ID]) {
        templates.update((a) => {
            a[BIBLE_TEMPLATE_ID] = bibleTemplate()
            return a
        })
    }
    scriptureSettings.update((a) => ({ ...a, template: BIBLE_TEMPLATE_ID, versesPerSlide: 1, smartSplit: false, verseNumbers: true }))
}

/** back to FreeShow's default Bible template */
export function removeBibleTheme() {
    scriptureSettings.update((a) => ({ ...a, template: "scripture" }))
}
