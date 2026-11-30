# HA Code Editor

A lightweight, mobile-friendly code editor add-on for Home Assistant.

## Install

1. Settings > Add-ons > Add-on store > menu > Repositories.
2. Add this repository's URL.
3. Install **Code Editor**, start it, and enable "Show in sidebar".

## Layout

- `code_editor/`: the add-on (config, Dockerfile)
  - `server/`: Go file API and static server (no dependencies)
  - `web/`: CodeMirror 6 frontend (Vite, TypeScript, no UI framework)

## Development

```sh
# backend, pointed at any folder
cd code_editor/server && go run . -root /path/to/config -www ../web/dist

# frontend with hot reload (proxies /api to the backend on :8099)
cd code_editor/web && npm install && npm run dev
```

## Extending completion

Completion sources are registered per language in
`code_editor/web/src/completions/index.ts`. The YAML entry currently offers
Home Assistant's custom tags (`!include`, `!secret`, ...). Entity, service
or schema-aware completion can be added there as new sources.
