# ZeroX DistroKid MCP v0.4

Authenticated, metadata-only MCP server for preparing a **manual DistroKid release handoff**.

## What works

- `get_release_capabilities`: accurate, read-only capability summary.
- `validate_release_metadata`: checks user-supplied song and release metadata.
- `prepare_manual_handoff`: prepares CSV and JSON details after a user's rights-review confirmation.
- `prepare_suno_release_draft`: converts **caller-supplied Suno library metadata** (song IDs, titles, source URLs, durations) into draft release records, without Suno authentication, downloads, or direct provider calls.

**It does not connect to DistroKid, publish music, spend credits, inspect audio or artwork, or verify legal ownership.** Release status remains draft until verified independently.

## Local development

Requires Node.js 20 or later. No third-party runtime dependencies.

```sh
npm test
ZEROX_MCP_TOKEN="replace-with-a-secure-secret-at-least-32-characters" npm start
```

## Render free staging

- Repository: `zeroxdesignartxai/zerox-distrokid-mcp` branch `main`
- Runtime: Node
- Plan: **free**
- Build command: `npm test`
- Start command: `npm start`
- Health path: `/healthz`
- Secret environment variable: `ZEROX_MCP_TOKEN` (random 32+ characters)
- Optional `ZEROX_ALLOWED_ORIGINS`: comma-separated exact allowed web Origins

Endpoint: `POST https://<service>.onrender.com/mcp` with `Authorization: Bearer <token>` and `Content-Type: application/json`.

Example MCP tool discovery request:

```json
{"jsonrpc":"2.0","id":1,"method":"tools/list","params":{}}
```

## Security and limitations

- Authentication is enforced on the MCP endpoint; /healthz exposes no private information.
- Denies non-allowlisted Origin headers when configured.
- JSON request body limit is 256 KiB; no persistence, third-party API calls or uploads.
- Static token authentication is intended for owner-controlled **private staging**; it is not a substitute for OAuth or user-specific authorization for a publicly listed ChatGPT plugin.
- The server implements a stateless JSON-RPC MCP subset over HTTP POST. It does not implement full OAuth discovery, SSE, subscriptions or persistent sessions.
- Rights confirmation records the user's declaration; it does not establish lawful ownership.
- No DistroKid integration is claimed or implied. Users manually check the current distributor rules before submitting.
- This repository was created **public**. Change visibility to private in GitHub Settings if private source is required. Never commit secrets.

## Suno-to-DistroKid metadata workflow

1. Read your songs through the signed-in **Suno plugin in ChatGPT** (read-only).
2. Choose the finished Suno song IDs and titles to prepare.
3. Pass **only metadata** to `prepare_suno_release_draft`. Example:

```json
{"clips":[{"id":"a92a90e9-a94d-44c8-88a3-0d85663b309b","title":"The Choir Carrying On","status":"complete","song_url":"https://suno.com/song/a92a90e9-a94d-44c8-88a3-0d85663b309b"}],"artistName":"The Real Zero X"}
```

4. Review missing details: songwriter credits, explicit status, real masters, artwork, commercial usage rights and consent.
5. After separately verifying required inputs, use `validate_release_metadata` and `prepare_manual_handoff`; enter details on DistroKid manually after approving distribution.

**Important:** This is *not* direct Suno integration inside the server. It is a narrow transfer of selected metadata by the caller. No API token, private Suno account data, music bytes or release rights are collected or stored by this bridge. Do not infer rights from song ownership in a Suno library.

GitHub Actions workflow `.github/workflows/verify.yml` runs `npm test` for push and pull requests if enabled by the repository owner.
