# FreeShow connector for Claude

Lets Claude (Claude Desktop) build services and run the screens in FreeShow, through FreeShow's own API.

## Install
1. In FreeShow: Settings › Connection › **API** on (set a password if the PC is on a shared network).
2. Download `freeshow-claude.mcpb` from the latest release of this fork and open it: Claude Desktop installs it.
3. In Claude Desktop › Settings › Extensions › FreeShow: leave the computer as `127.0.0.1` when Claude runs on the
   same PC as FreeShow, or put the church PC's address. Port 5506 unless you changed the API port (REST = port + 1).

## What Claude can do
- Read: search songs (title, lyrics, artist), read a song, list and read services, see what is on the screens.
- Change (undoable with Ctrl+Z in FreeShow or the `undo` tool): create a service, add / remove / reorder its items,
  create a song from lyrics.
- Live (asks the operator first): open a service, show a song, next / previous slide, clear, start and stop timers.

## How it works
`server/index.js` is a stdio MCP server with no dependencies. Each tool calls FreeShow's REST API
(`POST /` with `{ action, ... }`). The `connector_*` actions live in
`src/frontend/components/actions/apiConnector.ts`; they always answer, and every change goes through FreeShow's
history so it can be undone.
