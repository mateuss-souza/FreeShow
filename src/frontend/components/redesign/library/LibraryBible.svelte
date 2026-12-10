<script lang="ts">
    // Library › Bíblia: book, chapter, verses (shift for a range), preview, verses per slide,
    // then add to the service or show now. Uses FreeShow's own scripture engine: it reads the
    // selection from `activeScripture` and the Bible from the scripture drawer's active tab.
    import { activePopup, activeProject, activeScripture, drawerTabsData, scriptures, scriptureSettings } from "../../../stores"
    import { createScriptureShow, loadJsonBible, playScripture, resolveScriptureReference } from "../../drawer/bible/scripture"
    import { t } from "../shell/shell"
    import { parseChapterVerses, ptBookNumber, toggleVerse, verseRanges } from "./library"

    export let query = ""

    // BIBLES
    $: bibleList = Object.entries($scriptures)
        .filter(([, s]) => s && !(s as any).hidden)
        .map(([id, s]) => ({ id, name: (s as any).customName || (s as any).name || id }))
    $: bibleId = $drawerTabsData.scripture?.activeSubTab && $scriptures[$drawerTabsData.scripture.activeSubTab] ? $drawerTabsData.scripture.activeSubTab : bibleList[0]?.id || ""
    function setBible(id: string) {
        drawerTabsData.update((a) => ({ ...a, scripture: { ...(a.scripture || {}), enabled: a.scripture?.enabled ?? true, activeSubTab: id } }))
    }

    let bible: any = null
    let loadingId = ""
    $: if (bibleId && bibleId !== loadingId) loadBible(bibleId)
    async function loadBible(id: string) {
        loadingId = id
        // a collection shows its first version
        const realId = ($scriptures[id] as any)?.collection?.versions?.[0] || id
        bible = await loadJsonBible(realId)
    }

    type VerseT = { number: number; text: string }
    type ChapterT = { number: number; verses?: VerseT[] }
    type BookT = { number: number; name: string; chapters?: ChapterT[] }
    $: books = (bible?.data?.books || []) as BookT[]
    let testament: "ot" | "nt" = "ot"
    $: shownBooks = books.filter((b) => (testament === "ot" ? b.number <= 39 : b.number > 39))

    let bookNumber = 19 // Salmos
    let chapterNumber = 1
    let verses: number[] = []
    let lastVerse: number | null = null

    // Online (API) Bibles load a book's chapters and a chapter's verses on demand, so always
    // go through the engine's getBook/getChapter instead of reading bible.data directly.
    let book: BookT | null = null
    let chapterList: number[] = []
    let chapter: ChapterT | null = null
    let loadToken = 0
    let selectAllOnLoad = false
    $: if (bible) loadSelection(bible, bookNumber, chapterNumber)
    async function loadSelection(b: any, bookN: number, chapterN: number) {
        const token = ++loadToken
        try {
            const bookObj = await b.getBook(bookN)
            if (token !== loadToken) return
            const chapters = (bookObj?.data?.chapters || []) as ChapterT[]
            const wanted = chapters.find((c) => Number(c.number) === chapterN) ? chapterN : Number(chapters[0]?.number) || 1
            const chapterObj = await bookObj.getChapter(wanted)
            if (token !== loadToken) return
            book = { number: Number(bookObj.number), name: bookObj.name }
            chapterList = chapters.map((c) => Number(c.number))
            chapter = { number: wanted, verses: (chapterObj?.data?.verses || []).map((v: any) => ({ number: Number(v.number), text: v.text })) }
            testament = book.number <= 39 ? "ot" : "nt"
            if (selectAllOnLoad) {
                selectAllOnLoad = false
                wholeChapter = true
                verses = (chapter.verses || []).map((v) => v.number)
                lastVerse = verses[verses.length - 1] ?? null
            }
        } catch (err) {
            console.error("Library Bible:", err)
            if (token === loadToken) chapter = { number: chapterN, verses: [] }
        }
    }

    function pickBook(n: number) {
        bookNumber = n
        chapterNumber = 1
        verses = []
        lastVerse = null
    }
    // picking a chapter takes all its verses (one slide each, by "verses per slide");
    // clicking a verse then narrows it down to that verse, shift extends from there
    let wholeChapter = false
    function pickChapter(n: number) {
        verses = []
        lastVerse = null
        wholeChapter = true
        if (n === chapterNumber && chapter?.number === n) {
            verses = (chapter.verses || []).map((v) => v.number)
            return
        }
        selectAllOnLoad = true
        chapterNumber = n
    }
    function pickVerse(e: MouseEvent, n: number) {
        if (wholeChapter && !e.shiftKey) verses = [n]
        else verses = toggleVerse(verses, n, e.shiftKey, lastVerse)
        wholeChapter = false
        lastVerse = n
    }

    // typing a reference ("Sl 23 1-6", "João 3:16") jumps there
    let lastQuery = ""
    let jumpTimer: ReturnType<typeof setTimeout> | null = null
    $: if (query !== lastQuery) {
        lastQuery = query
        if (jumpTimer) clearTimeout(jumpTimer)
        jumpTimer = setTimeout(() => jumpTo(query), 250)
    }
    async function jumpTo(text: string) {
        if (!text.trim() || !bibleId || !bible) return
        const typed = parseChapterVerses(text)
        // Portuguese names first ("Salmos 91", "Jo 3:16"), whatever language the Bible is in
        let n = ptBookNumber(text)
        let found: any = null
        if (!n) {
            found = await resolveScriptureReference(text, bibleId)
            if (!found) return
            // the engine may return a book number, index or id: let the Bible resolve it
            n = Number(found.book)
            try {
                const bookObj = await bible.getBook(found.book)
                n = Number(bookObj?.number) || n
            } catch {}
        }
        if (text !== query || !(n > 0)) return
        // chapter and verses come from the text: online Bibles have no chapters loaded yet, so the
        // engine would fall back to chapter 1. A chapter without verses ("Salmos 91") takes all of them.
        const picked = typed?.verses.length ? typed.verses : []
        bookNumber = n
        chapterNumber = typed?.chapter || Number(found?.chapter) || 1
        verses = picked
        lastVerse = picked[picked.length - 1] ?? null
        wholeChapter = false
        selectAllOnLoad = !picked.length
        // same chapter already loaded: nothing reloads, so take its verses now
        if (selectAllOnLoad && book?.number === n && chapter?.number === chapterNumber) {
            selectAllOnLoad = false
            wholeChapter = true
            verses = (chapter.verses || []).map((v) => v.number)
            lastVerse = verses[verses.length - 1] ?? null
        }
    }

    const plain = (text: string) => (text || "").replace(/<[^>]+>/g, "").replace(/[*_]/g, "")
    $: chosen = (chapter?.verses || []).filter((v) => verses.includes(v.number))
    // the slides the service will get: verses grouped by "verses per slide"
    $: slides = chosen.reduce((all, v, i) => {
        if (i % perSlide === 0) all.push([])
        all[all.length - 1].push(v)
        return all
    }, [] as VerseT[][])
    $: reference = book && chapter && verses.length ? `${book.name} ${chapter.number}:${verseRanges(verses)}` : ""

    // the engine reads the selection from these stores
    function select() {
        if (!book || !chapter || !verses.length) return false
        if ($drawerTabsData.scripture?.activeSubTab !== bibleId) setBible(bibleId)
        activeScripture.set({ id: bibleId, reference: { book: book.number, chapters: [chapter.number], verses: [verses.map(String)] } })
        return true
    }
    async function showNow() {
        if (select()) await playScripture()
    }
    async function addToService() {
        if (select()) await createScriptureShow()
    }

    $: perSlide = $scriptureSettings.versesPerSlide || 1
    function setPerSlide(n: number) {
        scriptureSettings.update((a) => ({ ...a, versesPerSlide: n }))
    }
</script>

{#if !bibleList.length}
    <div class="emptyState">
        <p>{t("no_bibles")}</p>
        <button class="btn primary" on:click={() => activePopup.set("import_scripture")}>+ {t("add_bible")}</button>
    </div>
{:else}
    <div class="body">
        <div class="books">
            <div class="segmented" role="radiogroup" aria-label={t("testament")}>
                <button role="radio" aria-checked={testament === "ot"} class:on={testament === "ot"} on:click={() => (testament = "ot")}>{t("old_testament")}</button>
                <button role="radio" aria-checked={testament === "nt"} class:on={testament === "nt"} on:click={() => (testament = "nt")}>{t("new_testament")}</button>
            </div>
            <div class="bookList">
                {#each shownBooks as b (b.number)}
                    <button class="book" class:on={b.number === book?.number} on:click={() => pickBook(b.number)}>{b.name}</button>
                {/each}
            </div>
        </div>

        <div class="picker">
            <span class="label">{t("chapter")}</span>
            <div class="numbers">
                {#each chapterList as c (c)}
                    <button class="n" class:on={c === chapter?.number} on:click={() => pickChapter(c)}>{c}</button>
                {/each}
            </div>
            <span class="label">{t("verses_hint")}</span>
            <div class="numbers">
                {#each chapter?.verses || [] as v (v.number)}
                    <button class="n verse" class:sel={verses.includes(v.number)} on:click={(e) => pickVerse(e, v.number)}>{v.number}</button>
                {/each}
            </div>
        </div>

        <section class="preview" aria-label={t("preview")}>
            <div class="previewHead">
                <h3>{reference || t("pick_verses")}</h3>
                <select class="version" value={bibleId} on:change={(e) => setBible(e.currentTarget.value)} aria-label={t("version")}>
                    {#each bibleList as b (b.id)}<option value={b.id}>{b.name}</option>{/each}
                </select>
            </div>
            <div class="slides" aria-label={t("slides")}>
                {#each slides as group, i (i)}
                    <div class="slide">
                        <span class="slideRef">{book?.name} {chapter?.number}:{verseRanges(group.map((v) => v.number))}</span>
                        <p>{#each group as v (v.number)}{#if group.length > 1}<b>{v.number}</b> {/if}{plain(v.text)} {/each}</p>
                    </div>
                {/each}
            </div>
            {#if slides.length}<span class="faint count">{slides.length} {slides.length === 1 ? t("slide_one") : t("slides_many")}</span>{/if}
            <div class="perSlide">
                <span>{t("verses_per_slide")}</span>
                <div class="segmented small" role="radiogroup" aria-label={t("verses_per_slide")}>
                    {#each [1, 2, 3] as n}
                        <button role="radio" aria-checked={perSlide === n} class:on={perSlide === n} on:click={() => setPerSlide(n)}>{n}</button>
                    {/each}
                </div>
            </div>
            <div class="actions">
                <button class="btn primary" disabled={!verses.length || !$activeProject} on:click={addToService}>{t("add_to_service")}</button>
                <button class="btn" disabled={!verses.length} on:click={showNow}>{t("show_now")}</button>
            </div>
        </section>
    </div>
{/if}

<style>
    .body {
        flex: 1;
        min-height: 0;
        display: flex;
        gap: 16px;
        padding: 0 16px 16px;
    }
    .books {
        width: 220px;
        flex: none;
        display: flex;
        flex-direction: column;
        gap: 8px;
        min-height: 0;
    }
    .bookList {
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 2px;
    }
    .book {
        min-height: 40px;
        border-radius: 8px;
        border: 1px solid transparent;
        background: transparent;
        color: var(--text);
        font: inherit;
        text-align: left;
        padding: 0 12px;
        cursor: pointer;
    }
    .book:hover {
        background: var(--surface);
    }
    .book.on {
        background: var(--surface-2);
        border-color: var(--line-strong);
    }
    .picker {
        flex: 1;
        min-width: 0;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    .label {
        font-size: 12px;
        color: var(--text-3);
    }
    .numbers {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
    }
    .n {
        width: 44px;
        height: 44px;
        border-radius: 8px;
        border: 1px solid var(--line);
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-weight: 500;
        font-variant-numeric: tabular-nums;
        cursor: pointer;
    }
    .n.on {
        border: none;
        background: var(--accent);
        color: var(--accent-ink);
        font-weight: 600;
    }
    .n.verse.sel {
        border-color: var(--accent-line);
        background: var(--accent-soft);
        color: var(--accent);
        font-weight: 600;
    }
    .preview {
        width: 400px;
        flex: none;
        background: var(--surface);
        border: 1px solid var(--line);
        border-radius: 16px;
        padding: 16px;
        display: flex;
        flex-direction: column;
        gap: 12px;
        box-sizing: border-box;
        min-height: 0;
        overflow-y: auto;
    }
    .previewHead {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 8px;
    }
    h3 {
        margin: 0;
        font-size: 16px;
        font-weight: 600;
        color: var(--text);
    }
    .version {
        height: 36px;
        border-radius: 999px;
        border: 1px solid var(--line-strong);
        background: var(--bg);
        color: var(--text-2);
        font: inherit;
        font-size: 12px;
        padding: 0 12px;
        max-width: 160px;
    }
    .slides {
        flex: 1 0 auto;
        min-height: 96px;
        max-height: 50vh;
        overflow-y: auto;
        display: flex;
        flex-direction: column;
        gap: 8px;
    }
    /* each card is a small dark "screen", like the slide the service will get */
    .slide {
        background: #000;
        border: 1px solid var(--line);
        border-radius: 8px;
        padding: 10px 12px;
        display: flex;
        flex-direction: column;
        gap: 4px;
    }
    .slideRef {
        font-size: 11px;
        color: var(--accent);
        font-weight: 600;
    }
    .slide p {
        margin: 0;
        font-size: 13px;
        line-height: 1.5;
        color: #fff;
        white-space: normal;
    }
    .slide b {
        font-size: 11px;
        color: var(--text-2);
    }
    .count {
        font-size: 12px;
    }
    .perSlide {
        display: flex;
        align-items: center;
        gap: 8px;
        font-size: 14px;
        color: var(--text-2);
    }
    .segmented {
        display: flex;
        gap: 4px;
        padding: 4px;
        border-radius: 12px;
        background: var(--bg);
        border: 1px solid var(--line);
    }
    .segmented button {
        flex: 1;
        min-height: 36px;
        border-radius: 8px;
        border: none;
        background: transparent;
        color: var(--text-2);
        font: inherit;
        font-weight: 500;
        cursor: pointer;
        padding: 0 8px;
    }
    .segmented.small button {
        width: 36px;
        flex: none;
    }
    .segmented button.on {
        background: var(--surface-2);
        color: var(--text);
        font-weight: 600;
    }
    .actions {
        display: flex;
        gap: 8px;
        flex-wrap: wrap;
    }
    button:focus-visible,
    select:focus-visible {
        outline: 2px solid var(--accent);
        outline-offset: 2px;
    }
    .emptyState {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        color: var(--text-2);
        padding: 16px;
        text-align: center;
    }
</style>
