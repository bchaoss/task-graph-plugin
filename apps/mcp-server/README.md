# MCP Server

The MCP Server exposes the Task Graph Protocol and Graph Core through standard MCP tools. The HTTP entry uses the MCP TypeScript SDK v2 stateless handler; the stdio entry supports local MCP clients.

## Tools

`render_task_graph` validates a document and returns it with the MCP Apps UI resource. `validate_task_graph_document` checks Protocol shape and Graph Core semantics. `update_task_graph` applies semantic graph changes and version invalidation. `update_task_selection` recalculates inferred prerequisites. `get_execution_eligibility` reports global and local eligibility. `confirm_task_execution` records version-bound authorization only; it never runs tasks.

All operations are stateless. The caller supplies the complete `TaskGraphDocument` for every operation and receives the updated document in `structuredContent`. No graph is persisted between requests.

## Local setup

Install this package's dependencies with `npm install --prefix apps/mcp-server`, install the UI adapter dependencies with `npm install --prefix packages/adapter-mcp-apps`, then build the UI with `npm run build --prefix packages/adapter-mcp-apps`.

Run the server locally with `npm run stdio --prefix apps/mcp-server`. The HTTP handler is exported from `api/mcp.ts` for deployment on a web-standard Request/Response runtime.

The UI resource is loaded from `packages/adapter-mcp-apps/dist/index.html`; deploy the built file alongside the server function. The MCP server and the MCP Apps UI are separate packages and can be built and tested independently.
