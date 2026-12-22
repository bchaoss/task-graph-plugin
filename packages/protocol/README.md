# Task Graph Protocol

This package defines the versioned data contract shared by Task Graph producers, hosts, and renderers. It does not implement graph evaluation, persistence, MCP transport, or UI behavior.

## Contents

- `src/`: TypeScript contract types and the protocol version constant.
- `schema/task-graph-document.schema.json`: JSON Schema 2020-12 for an exchanged document.
- `examples/`: representative protocol documents.

## Document

A document contains a `protocol_version`, one `task_graph`, and its current `selection`. The graph and selection have independent integer versions, both starting at `1`.

## Task node semantics

`id`, `title`, and `description` are required. `type` is optional and remains an open string; unknown types carry no special behavior. `extensions` carries execution-related details without adding protocol-defined fields, while `presentation` carries display-only data. Changes to task meaning, including execution-relevant extension data, increment the Task Graph version; presentation-only changes do not.

## Recommendation semantics

Recommendations are optional suggestions stored on the Task Graph. Their node and OR-branch references must resolve during semantic validation. Recommendation changes do not increment the Task Graph version and never count as user selection or execution authorization.

## Dependency semantics

A node's optional `requires` array is an implicit AND: every expression in the array must be satisfied. A `node_id` expression references a prerequisite node. An `any_of` expression is an OR group; one branch must be satisfied. Each branch has its own `requires` array, so nested AND/OR expressions are supported.

The dependency expression is the only source of dependency truth. Rendered edges are derived from it and are not stored separately. For graph structure, an edge points from a prerequisite to the node that requires it. A terminal node is a node with no dependent nodes; it does not require a special node type.

Every Task Graph must contain at least one node and at least one terminal node. Every node must be able to reach a terminal node by following dependency direction. The graph must also be weakly connected: if edge directions are ignored, every node must belong to the same connected component. Multiple starting nodes and multiple terminal nodes are allowed.

## Selection semantics

- `selected_node_ids` records nodes explicitly selected by the user.
- `inferred_node_ids` records prerequisite nodes included by dependency evaluation.
- `or_choices` records the user's explicit branch choice for each relevant OR expression. A choice is scoped by its target task node, expression ID, and branch ID.
- `execution_confirmation` records explicit global and/or local authorization. Each confirmation is bound to both graph and selection versions.

A selection may be partial. Selecting a path does not authorize execution.

## Version rules

The Protocol uses the numeric `MAJOR.MINOR.PATCH` form of SemVer. The initial version is `1.0.0`; each component is a non-negative integer without leading zeroes.

Task Graph and Selection use independent positive integer versions, initially `1`. Changes to task meaning, graph structure, or dependencies increment the Task Graph version. Presentation-only changes do not. Changes to the user's selected path increment the Selection version. Returning to a previous selection still increments the version.

Any change to either bound version invalidates both execution confirmations. Global and local confirmations may coexist and each stores both bound versions. Executability is derived and is not persisted. Graph and selection timestamps are not part of the Protocol.

## Semantic validation

The JSON Schema validates document shape. A semantic validator (implemented outside this package, in Graph Core) must additionally check:

- The Task Graph contains at least one node.
- Node IDs are unique and all dependency references resolve within the same graph.
- The dependency graph is acyclic.
- At least one terminal node exists, and every node can reach a terminal node by following dependency direction.
- The graph is weakly connected when edge directions are ignored.
- Expression IDs are unique within a target node and branch IDs are unique within an OR expression.
- Selection node references and OR choices resolve to the current graph.
- Selected and inferred node IDs do not overlap.
- Inferred prerequisites and OR choices satisfy the dependency expressions.
- Recommendation references resolve to nodes and valid OR branches.
- Confirmation bindings match the current graph and selection versions, and the corresponding execution eligibility has been established.

The schema validates the non-empty `nodes` array and local field constraints. It does not enforce uniqueness across node or expression collections, reference resolution, DAG structure, terminal reachability, weak connectivity, dependency satisfaction, selection completeness, or execution eligibility. Those checks belong to Graph Core. TypeScript types provide compile-time structure; the JSON Schema remains the runtime validation contract for exchanged JSON.

## Scope

The Protocol covers task planning, dependency expressions, recommendations, user path selection, and explicit execution authorization. It does not define execution progress, rollback, cross-graph dependencies, custom node behavior, or incremental graph patches.
