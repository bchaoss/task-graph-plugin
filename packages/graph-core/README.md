# Graph Core

Graph Core implements semantic operations over Task Graph Protocol documents. It is independent of MCP transport, persistence, and UI rendering.

## Current scope

The first implementation unit provides graph-level semantic validation through `validateTaskGraph`. It checks unique node IDs, dependency references, expression and branch ID uniqueness, and dependency cycles, including dependencies nested inside OR branches.

Protocol JSON Schema validation remains a separate responsibility. Selection, recommendation, and execution-confirmation validation will be added as separate units.
