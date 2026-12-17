# Task Graph Plugin

An agent-facing task graph system built around a host-independent Protocol, Graph Core, and Web Renderer, with an MCP Server and MCP Apps adapter for interactive host integration.

## Packages

`packages/protocol` defines the versioned Task Graph document contract. `packages/graph-core` validates graph semantics, calculates dependencies and selection state, and records version-bound execution confirmation. `packages/renderer-web` renders Protocol documents in Vue and emits host-neutral interaction events. `packages/adapter-mcp-apps` connects that renderer to MCP Apps hosts through the standard MCP Apps View SDK. `apps/mcp-server` exposes graph operations and the UI resource through MCP.

## MCP Integration

The MCP Server is stateless: every operation receives a complete `TaskGraphDocument` and returns structured results; it does not persist graphs or execute tasks. The MCP Apps adapter receives the tool result, renders the document, and synchronizes user selection with the host model context. Node expansion and reference actions are sent to the host as user messages for the agent to handle.

Install and build the MCP Apps UI with `npm install --prefix packages/adapter-mcp-apps` and `npm run build:adapter-mcp-apps`. Install server dependencies with `npm install --prefix apps/mcp-server`; run a local stdio server with `npm run stdio --prefix apps/mcp-server`. The HTTP handler is exported from `apps/mcp-server/api/mcp.ts`.

Run `npm test`, `npm run lint`, and `npm run compile` for the existing root project. The adapter and server have separate type-check commands: `npm run typecheck:adapter-mcp-apps` and `npm run typecheck:mcp-server`.
