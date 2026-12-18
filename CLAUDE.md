# FreeShow fork: edge blend, Listen, playback recording

This is Mateus's fork of [FreeShow](https://github.com/ChurchApps/FreeShow) (GPL, Electron + Svelte), used to replace
ProPresenter at his church. The church PC runs Windows with three projectors blended into one wide screen.

- Fork: `mateuss-souza/FreeShow`, working branch `feature/edge-blend-group` (all fork work lives here).
- Upstream: `ChurchApps/FreeShow`. Since 2026-12-10 the fork no longer follows upstream (the user decided): no more merges, the redesign may change any file. Upstream fixes can still be copied by hand when useful.
- The user speaks Portuguese (pt-BR) with church volunteers in mind; UI strings go in both `public/lang/en.json` and `public/lang/pt_BR.json`.
- He wants disagreement stated openly when an idea is weak, not validation.

## What the fork adds

### Edge blending (blend groups)
Several outputs act as one canvas, each showing a slice with gamma-correct soft edges.
- Math: `src/frontend/components/output/blend/blendMath.ts` (tests in `blendMath.test.ts`). Masks are `(weight*brightness)^(1/gamma)`; ramps linear, smoothstep, cosine; black lift uses lighten (max), not add (adding brightened midtones ~10%).
- Rendering: `BlendedOutput.svelte` (DOM mask + lighten overlay), `blendShader.ts` (WebGL, mirrors the math).
  - `BlendedOutput` passes `ignoreCropping` to `Output`: Zoomed's letterbox math (`getCropping`, output window only) uses the member's own 16:9 bounds, and against the wall's ~4.6:1 style it added ~330 px of top margin inside the canvas, so lyrics sat low and their bottom was cut on the wall while the preview looked right.
- Wall text: `wallTemplate.ts` gives each wall style, once (`wallTemplateApplied`), the template `fork_wall_text` in "item" mode: it only moves every slide's text box to one centred box (3% margin) and keeps the song's font. Needed because slides are laid out in 1920×1080 units and ProPresenter imports carried the wall's own pixel positions; with a style template the text size is also measured on the wall instead of reusing the 16:9 `autoFontSize`. Watched at startup (`watchWallTemplates` in `updateSettings.ts`). The style's proportion follows the wall only while it still has the computed shape (a proportion the operator picks, e.g. 100:15, is kept). ProPresenter import scales boxes from the slide size into 1920×1080 units (`converters/propresenterBounds.ts`, tested).
- Group logic: `blendGroups.ts`. Each member output stores `blendGroup: BlendGroupMember` (`src/types/Output.ts`); the group owns a style at canvas resolution (N*W minus overlaps).
- UI: `src/frontend/components/settings/BlendGroupSettings.svelte`, shown in Settings > Outputs. (It was once in the Screens map, where the user couldn't find it; `Screens.svelte` is back to upstream.)
- Not done: photo-based calibration, phone calibration page.

### Listen: church audio to phones on the LAN
Phones open `http://<pc-ip>:5514`, pick a channel (e.g. Portuguese / English interpretation) and listen. Target under 200 ms.
- SFU: mediasoup 3 in the main process, `src/electron/listen/listenCore.ts` (one WebRtcServer on UDP/TCP `mediaPort`, Opus 10 ms, FEC, no DTX). Settings, capture window, status: `ListenServer.ts`. LAN addresses: `network.ts`. Types: `src/types/Listen.ts`.
- Capture page (hidden window, partition `persist:listen-capture`, loopback-only + token): `src/server/listen_capture/`. Sources: an audio input, or "Áudio do computador" = Windows system loopback via `setDisplayMediaRequestHandler` (Windows only).
  - System audio is sent straight to the encoder (no Web Audio resampling) except in latency test mode, where clicks are mixed in.
  - On `devicechange` the loopback capture is reopened (plugging headphones left it stuck on the old device: audio choppy every second).
- Phone page: `src/server/listen_web/` (pt-BR/en, plain http, no TLS: so no Wake Lock or service worker; a silent looping video keeps the screen on). It shows lost audio % and jitter from `getStats`.
- mediasoup-client needs `createDevice()` with an explicit handler fallback on http.
- Operator UI: `src/frontend/components/listen/ListenSettings.svelte` in Settings > Connection; QR overlay creation.
- Packaging: the mediasoup worker is unpacked from asar (`asarUnpack` in `config/building/electron-builder.yaml`).
- Field status: works at the church; audio was reported "robotic" before the resampling fix; not yet re-confirmed. iPhone stops audio when the screen locks (Safari limit).

### Playback recording (slides follow a YouTube playback)
The band plays along to a YouTube video (audio only); lyrics come from FreeShow slides. The operator records slide changes once against the video's clock; in the service the slides follow the video.
- Engine: `src/frontend/components/playback/playbackSync.ts` (record, follow, manual takeover when the operator changes a slide by hand, resume). Pure helpers: `syncMath.ts`. Tests: `playbackSync.test.ts`, `syncMath.test.ts`.
- UI: `PlaybackSyncPanel.svelte` (Playback tab in `src/frontend/components/show/ShowTools.svelte`), `PlaybackSyncPlayer.svelte` (floating player mounted in `src/frontend/App.svelte`, survives switching shows).
- Data: `show.playbackSyncs[id]` (`src/types/PlaybackSync.ts`), one per YouTube version of the song: `{ name, url, videoId, layoutId, anticipate, events: [{ t, index, layout, line, clear }] }`.
- Times always come from the YouTube player (extrapolated between API updates), never a wall clock, so pause, buffering, ads and seeking stay in sync. Recording from the middle keeps events before that point.
- Not yet tested by the user in the real app. Planned later: OCR of lyric videos to pre-fill a recording.
- Setlist (2026-12-17, for a week the user is away): `setlistPlayer.ts` plays the open service's songs in a row. Each song opens its recording with `openSession(show, sync, autoFollow=true)` (follows once the new player registers); on the video's end (or a player error) the slide clears and the next item with a recording starts; items without one are skipped. Recording per item: `ProjectShowRef.playbackSyncId`, else the most recently updated recording with changes (`setlistMath.ts`, tested). Controls: floating player (previous/next/stop), Live mode ("Tocar a setlist daqui", version picker), phone "Ao vivo" bar (`connector_remote_setlist`: play/pause/resume/next/previous/stop, ▶ per service item). Stops when the player is closed. Not yet tested in the real app.

### App updates from the fork
- `src/frontend/utils/forkInfo.ts` (`FORK_REPO`), `checkForUpdates.ts`, popups `NewUpdate.svelte` / `UpdateManager.svelte`: updates come from this fork's releases (upstream's would drop the fork features).
- `src/electron/utils/updater.ts` pushes download status (`Main.UPDATE_STATUS`) to `src/frontend/components/main/UpdateStatusPanel.svelte` (bottom-right corner).
- Every `Main` IPC channel needs an entry in `src/electron/IPC/responsesMain.ts`, even main-to-UI ones, or the production build fails.

### Claude connector (MCP)
- `mcp/freeshow/`: stdio MCP server with no dependencies (`server/index.js`) + `manifest.json` (MCPB 0.3). CI zips it as `freeshow-claude.mcpb` on every release; Claude Desktop installs it by opening the file.
- It calls FreeShow's REST API (Settings › Connection › API, REST port 5506, optional password as Bearer). New actions `connector_*` in `src/frontend/components/actions/apiConnector.ts` (search, services, songs, status, undo/redo); main process `receivedData` answers `connector_*` like `get_*`.
- Rule: library/service changes go through `history()` (undoable). Live tools reuse existing API actions and their descriptions tell Claude to act during a service only when the operator asks.
- Not yet tried with Claude Desktop; tested against a fake API only.

### Phone remote and access from outside
- RemoteShow (port 5510) opens on a new "Ao vivo" page by default (`src/server/remote/components/live/`; `remoteMode` in localStorage, "Controle completo" goes to the upstream remote, a floating pill comes back). It polls `API:connector_remote_state` every second and calls `connector_remote_open/slide/timer/playback/service` plus existing API actions (next/previous, clears). New dictionary keys must also be added to `src/server/remote/util/dictionary.ts` (the app only overwrites keys the remote already has).
- Access from outside: Tailscale, no router ports. Settings › Connection › "Acesso de fora" (`settings/remoteAccess/`) shows the 100.64.0.0/10 address with a QR, or install steps.

### Windows title bar
Manual window drag (`Main.WINDOW_DRAG`, `src/frontend/components/main/MenuBar.svelte`, `dragMainWindow` in `src/electron/index.ts`) because `-webkit-app-region: drag` swallowed clicks on the menu and window buttons.

### Redesign (ProPresenter-style), behind "Interface: Classic / New"
Mockups: Claude design canvas "FreeShow redesign" (Live mode, Search, Prepare mode with a services and events tree).
- Rules: the fork no longer follows upstream, so the redesign may replace upstream screens. Keep the "Interface: Classic / New" setting until the new screens have run real services. Setting `special.interface` ("new" or unset = Classic, default) in Settings › General; `newInterface` store in `redesign/interface.ts`. Colors and spacing: DESIGN.md tokens (decided 2026-12-10; this replaces the older "use FreeShow theme variables" rule).
- Order: 1) Search (done), 2) services and events tree in Prepare (done), 3) Live mode (done, not yet used in a real service), 4) assistant: replaced by the Claude connector.
- Shell: `redesign/shell/` — `NewShell.svelte` mounted in `App.svelte` after `MainLayout`, `position: absolute` over it (z 4000, below popups/toasts 5000 and Search 5500). Classic stays mounted underneath: outputs, shortcuts (arrows/space advance slides on the show page), popups, editor and settings keep working. Header: "No ar" pill, service, output chips (click = projector setup), Search, Aparência (lyrics look toggle), classic and settings buttons (`openClassic` sets `classicPeek`; a floating pill returns).
  - One screen, ProPresenter style (2026-12-18, the user's decision: no separate Preparar; `PrepareMode.svelte` and `shellMode` are gone). `LiveMode.svelte`: left column = `ServiceTree` on top (folder tree like ProPresenter's playlists, templates folded; no "Recentes") and the open service's `Rundown` below, always editable (↑ ↓ ×, +, drag) because services change live; centre = the open item (chips, playback strip, setlist, `SlideGrid`; opening an item never goes on screen, clicking a slide does), "Gravar playback" (PlaybackSyncPanel in a sheet over the right column) and "Editar" (classic editor, kept apart on purpose so lyrics aren't edited mid-service); right = on screen, next, clears, timers. Pure helpers `rundownModel.ts` (tested). Live actions in `live.ts` call FreeShow's own functions (`selectSlideByIndex`, `clear*`). Service edits go through history (`shell.ts`).
- Search: `redesign/search/` — `SearchPalette.svelte` (Ctrl+F in New, except find/replace while editing; magnifying glass `SearchButton.svelte` in `Top.svelte`), `searchModel.ts` (pure, tested in `searchModel.test.ts`: titles, lyrics phrase from `textCache`, artists/bands from credits), `searchActions.ts` (add to the open project, show now via `startShow`, open at the slide holding the lyrics).
- Projectors: `redesign/projectors/ProjectorSetup.svelte` (full-window, 5 steps: find, order, seams, corners, brightness), opened by "Configurar projetores" in Settings › Outputs (`projectorSetupOutput` store). Writes through `blendGroups.ts`, live. Seam brightness = group gamma, transition = group curve (one value for all seams; ProPresenter has them per seam). Keys don't leak to the slides behind it. The old field list (`BlendGroupSettings.svelte`) stays below the button.
- Section backgrounds: `show/sectionBackgrounds/` — tab "Fundos" in Show tools. Plan per layout in `show.sectionBackgrounds` (kind → media path, `lastChorus`); `sectionMath.ts` (pure, tested) writes FreeShow's normal layout-slide backgrounds on the first slide of each section run; whole show saved as one history entry (`show_key`). Kinds = global group, else group name without number; chorus detected in pt/en.
- Library: `redesign/library/` (approved canvas boards "Biblioteca · Músicas/Bíblia/Mídia"): a drawer at the bottom of the shell, resizable (height/tab/open in localStorage), tabs Músicas (list + preview, same search as Ctrl+F), Bíblia (book/chapter/verses with shift range, typed references via `resolveScriptureReference`, drives FreeShow's scripture engine through `activeScripture` + the scripture drawer's active tab, then `playScripture`/`createScriptureShow`), Mídia and Áudio (`LibraryFiles`, folders from `mediaFolders`/`audioFolders`, `Main.READ_FOLDER`), Sobreposições. Mídia: one click = background on every active output (Repetir/Sem som pills above the grid), right click = a small menu (Pré-visualizar opens `MediaPreviewPopup.svelte`, a large in-app preview that never reaches the screens; Adicionar ao culto); no side preview panel. Items are `SelectElem` with the classic drag ids (show_drawer, media, audio, overlay), so they drop into the Rundown (`DropArea id="project"`; right click = classic `#project_show` menu).
- Bible grid (2026-12-18, the user asked for ProPresenter's Bible view): Library › Bíblia shows the passage (typed "Marcos 6:1-56" or picked) as a grid of slides drawn like the screens (`BibleSlideThumb.svelte`: `getScriptureSlidesNew(..., onlyOne)` + `setTemplateStyle` with a `temp` out slide, the output window's path; drawn when scrolled into view), number and reference in the bar, size slider. The grid uses `grid-auto-rows: max-content` (without it the overflow-hidden cards collapsed to thin lines in the fixed-height drawer, seen on the Mac 2026-12-18). Thumbnails keep the screen's shape; on a screen wider than 2.4:1 (the wall) they show a 16:9 card with the verse text instead (`thumbLook` in `bibleGridMath.ts`). "+ Adicionar Bíblia" (`addOnlineBible` in `bibleGrid.ts`) opens FreeShow's `ImportScripture` popup straight on the online list (API.Bible & YouVersion) via `popupData.importType = "api"`; its back button leads to importing a file. Click = `showBibleSlide` (`bibleGrid.ts`: sets `activeScripture` to that slide's verses, `playScripture`); while a verse is on screen (`out.slide.id === "temp"`) → ↓ space PageDown / ← ↑ PageUp move through the passage from a capture-phase window listener that stops FreeShow's own shortcuts (otherwise the open song advanced too). Verses per slide sets `smartSplit: false` so "Adicionar ao culto" gives the same slides. "Visual do ProPresenter" (`themes/bibleTheme.ts`) makes template `fork_bible_propresenter` the Bible template (white capitals centred, verse number, reference below, 1 verse per slide); its `settings.keepVerseNumber` stops `getScriptureSlidesNew` hiding the number on single-verse slides. Pure helpers `bibleGridMath.ts` (tested). Not yet tried in the real app.
- Preview builds: push to `preview/*` → `.github/workflows/preview-mac.yml` builds the Mac dmg as a workflow artifact only (no release, never offered to the church). Check every screen on the Mac before pushing to `feature/edge-blend-group`.
- Lyrics look: `redesign/themes/readableTheme.ts` — template `fork_two_lines_bar` (white text on a black bar that hugs each line) + screen styles `lines: 2`; toggle in the header's Aparência menu.
- Accent: amber #F5B544 replaces upstream pink as the default theme's `secondary` (migration in `updateSettings.ts` for an unchanged pink default); purple/pink gradients replaced.
- Pastor stage: `stage/stageTemplate.ts`, button "Palco do pastor" in the Stage tab.
- Stream lower third (OBS): button "Legenda da transmissão" in the Stage tab → `stage/streamLowerThird.ts`. Creates a stage layout (transparent, one slide_text bar at the bottom, hidden by a condition when there is no text) and, if OBS is connected (Functions › OBS, upstream `utils/obsTalk.ts`), adds a Browser source `FreeShow · Legenda` to the program scene (`obsAddBrowserSource`, CreateInput / SetInputSettings). Otherwise shows and copies the URL. URL = stage server `http://<host>:5511/?id=<layout>&transparent=1`; `?transparent` in `src/server/stage` clears page backgrounds and the tap menu.
- Credits index: the main process caches artist, author, composer and key of every show in the `CACHE` store as `meta` (`src/types/ShowMetaCache.ts`, hooks in `src/electron/utils/files.ts` loadShows/loadShowsAsync, read once per show); frontend store `redesign/search/metaStore.ts`, saved with the cache in `utils/save.ts`, updated on show save in `helpers/setShow.ts`.

## Build, test, release

- Tests: `npx vitest run --config config/testing/vitest.config.ts src/frontend/components/output/blend src/frontend/components/playback src/frontend/components/redesign`
- Type check: `npx svelte-check --threshold error` (needs `NODE_OPTIONS=--max-old-space-size=6144`; ~200 errors are pre-existing upstream, check only new files) and `npx tsc --noEmit -p config/typescript/tsconfig.electron.json`.
- Full build: `npm run build`. Listen test pages only: `npm run build:servers:prod`.
- CI: `.github/workflows/edge-blend-windows.yml` runs on every push to `feature/edge-blend-group`: a `release` job creates the pre-release `vX.Y.Z-blend.<run>` first (avoids duplicate releases from parallel uploads), then `windows` (unsigned NSIS `.exe`, publishes `blend.yml` for auto-update) and `mac` (ad-hoc signed `.dmg`, `config/building/electron-builder.mac-dev.yaml`, no notarization, no in-app updates) build in parallel. The Mac job uses `macos-15-intel` because Apple Silicon runners repeatedly had no capacity.
- Every push makes a release that the church PC will be offered. Put `[skip ci]` in commits that don't change the app (docs, this file).
- Ask before pushing: a push publishes a release to the church.

## Design canvas
Claude design canvas "FreeShow redesign": Live mode, Search, Prepare (services and events tree), Projetores e mesclagem (guided blend setup in 5 steps: find projectors, order on the wall, seams with big −/+ and a seam brightness slider, corners, brightness; tips for what to look at on the wall). The readiness counter (6/8) in Prepare was not understood by the user: leave it out unless asked.

## Agreed next work (2026-12-10)
1. Stage screen template: next slide, pastor's notes, timer.
2. Projector and blend setup screen, following the approved prototype (Design canvas board "Projetores e mesclagem"; tokens in DESIGN.md).
3. Claude connector (MCP) so Claude can build a service and run the screens, every change undoable; replaces the planned in-app assistant.
4. Backgrounds that change through a song (per section, the big one saved for the last chorus).
5. OBS connection: sermon slides as lower thirds on the stream (done: stream lower third).
Band following: live band = operator by hand; playback = the existing YouTube playback recording. Not doing: multitrack/MIDI.
No readiness score or counters anywhere (the user saw no point in them).

## Design rules
UI follows DESIGN.md (token contract, banned patterns, polish rules). Read it before any screen work.

## Backlog (agreed, not started)

- Visual generator (like Altar Loops): a "Visuais" tab in the library with a few high-quality generated looks (reeded-glass spectrum curtain, gold rays, textured gradient, particles, lines), sliders (bands, width, refraction, colours, speed) and "Surpreenda-me". The user's decision (2026-12-10): **render to video files, not real time** — the church PC has plenty of disk; render once at the wall's size (4941 × 1080) into a cache folder (temporary files are fine, with cleanup), then play them as normal media/backgrounds. Ties in with section backgrounds (a look per song part). Prototype in the design canvas first. After the library redesign.

## Pending

- On-site tests: blend with the three projectors (grid, white, gray, black), Listen latency and sound quality on several phones, playback recording on the Mac and at church.
- 5 ESLint errors in the Listen files (the ESLint tsconfig doesn't include them).
- Redesign steps 2–4 (see above). FreeShow already has projects, project folders and project templates; step 2 surfaces them.
- Blend: used area per projector reproduces the church's ProPresenter setup (3 × 1920 displays, 1779 used, 200 px linear blends = 4937 × 1080); not yet confirmed on the wall. Listen: a rhythmic beep on phones with "Áudio do computador"; suspected another Windows output (headphones) or a program beeping; waiting for the Volume Mixer photo.
