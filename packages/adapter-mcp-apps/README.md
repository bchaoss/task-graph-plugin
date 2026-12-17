# MCP Apps Adapter

A host-facing adapter that runs the host-independent Web Renderer inside an MCP Apps View. It uses the standard `App` client from `@modelcontextprotocol/ext-apps`; it does not implement an MCP Host or depend on ChatGPT-specific APIs.

## Responsibilities

The adapter receives the initial `TaskGraphDocument` from the MCP tool result, mounts `TaskGraphRenderer`, and sends updated document state to the host through `ui/update-model-context`. A confirmed selection updates model context but does not authorize task execution. Node expansion and node reference are forwarded to the host as user messages so the agent can decide what to do.

The adapter does not own graph semantics, generate nodes, persist documents, or execute tasks. Protocol and Graph Core remain the source of truth; the renderer remains unaware of MCP.

## Build

Run `npm install --prefix packages/adapter-mcp-apps`, then `npm run build --prefix packages/adapter-mcp-apps`. Vite produces a single-file `dist/index.html` resource for the MCP Server.
