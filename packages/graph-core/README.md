# Graph Core

Graph Core implements pure graph operations and Protocol v1 semantic rules. It imports the shared contract from `packages/protocol` and has no dependency on a Host, MCP transport, persistence, browser APIs, or UI framework.

## Public API

`validateTaskGraph` checks unique node IDs, dependency references, expression and branch ID uniqueness, and cycles. `validateTaskGraphDocument` additionally validates Selection consistency, Recommendation references, and execution-confirmation bindings. These functions perform semantic validation on typed Protocol data; validate incoming document shape against the Protocol JSON Schema separately.

`deriveEdges` returns a renderer-friendly edge projection. The dependency expressions remain the only source of dependency truth.

`evaluateNodeDependencies` evaluates one node's prerequisites against a set of satisfied node IDs and explicit OR choices. `calculateSelection` derives inferred prerequisites from explicit selections and OR choices; unresolved OR expressions remain unresolved rather than selecting a branch implicitly. `createSelection` creates the Protocol initial Selection, `updateSelection` recalculates inferred nodes and increments the Selection version only when the explicit path changes, and `validateSelection` checks the stored derived data against that calculation.

`getExecutionEligibility` derives local and global eligibility. Local eligibility is true when at least one explicitly selected node has a fully satisfied prerequisite path; global eligibility requires every explicitly selected node to be eligible. `confirmExecution` records a version-bound confirmation only when its corresponding eligibility condition is true. `validateExecutionConfirmation` and `validateExecutionConfirmations` re-check both versions and current eligibility.

`applyTaskGraphUpdate` increments the graph version for semantic changes and removes both confirmations. Presentation and Recommendation changes do not increment it. Because Protocol v1 does not define how presentation-only extension fields are distinguished from execution-relevant extension fields, any `extensions` change is conservatively treated as semantic.

## Tests

Run `npm run test:graph-core`. Tests use Node's built-in test runner and TypeScript compiler; no additional test framework is required.
