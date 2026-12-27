# ZeroX DistroKid MCP v0.3

Authenticated, metadata-only MCP server for preparing a **manual DistroKid release handoff**.

## What works

- `get_release_capabilities`: accurate, read-only capability summary.
- `validate_release_metadata`: checks user-supplied song and release metadata.
- `prepare_manual_handoff`: prepares CSV and JSON details after a user's rights-review confirmation.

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
