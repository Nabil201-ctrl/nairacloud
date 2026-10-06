# OpenAPI

While the API is running:

- Swagger UI: `GET /docs`
- Spec: `GET /openapi.json`

A checked-in snapshot lives at repo root `openapi.json` (regenerate with `curl -sS http://localhost:3000/openapi.json -o openapi.json`).

Generate a TypeScript client for the SPA:

```bash
npx openapi-typescript http://localhost:3000/openapi.json -o src/api/schema.d.ts
```

Auth schemes in the spec:

- `access-cookie` — `nc_access` cookie (browser)
- `bearer` — JWT, `nc_live_` API key, or `nc_agent_` CS-agent key (see `docs/CS_AGENT.md`)
