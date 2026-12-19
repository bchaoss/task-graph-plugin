# Renderer Web

A host-independent Vue renderer for Task Graph Protocol documents. The package accepts a `TaskGraphDocument`, renders its dependency graph, and emits platform-neutral events for user actions. It does not generate graph data, invoke agents, call MCP, or integrate with a specific host.

## Usage

Import the component and its stylesheet from the consuming Vue application:

```ts
import { VueFlowProvider } from '@xyflow/vue'
import { TaskGraphRenderer } from './packages/renderer-web/src'
import './packages/renderer-web/src/main.css'
```

```vue
<VueFlowProvider>
  <TaskGraphRenderer
    v-model:document="document"
    @selection-confirm="handleSelection"
    @node-expand="handleNodeExpand"
    @node-reference="handleNodeReference"
  />
</VueFlowProvider>
```

Each renderer instance must be a descendant of its own `VueFlowProvider`. Vue Flow 2 no longer uses a global flow registry; the provider supplies the instance consumed by the renderer's `useVueFlow()` calls.

The consumer owns the document and decides what each emitted event means in its environment. The renderer updates only the Protocol `selection` and reports user intent. It supports `readonly` for display-only embedding.

## Interaction

Click a node to include it in or remove it from the explicit selection, or click a dependency edge to include both connected nodes. Required prerequisites are calculated by Graph Core and shown separately as inferred nodes. Confirming the selection emits the current Protocol Selection without executing it. Right-click or long-press a node to compare related steps, request a deeper breakdown, or reference the node. The description toggle is persisted in browser local storage and applies to subsequent graphs.

## Public events

`update:document` returns the updated document, `selection-change` reports every selection update, `selection-confirm` reports the final user confirmation, `node-expand` requests a deeper breakdown, and `node-reference` requests a composer reference. These events contain Protocol data or node IDs only; the host owns all follow-up behavior.

## Dependencies

The renderer uses Protocol for its public data contract, Graph Core for semantic validation, dependency projection and selection updates, Vue Flow for graph interaction, Dagre for layout, and ui-sdk for accessible menus, dialogs, checkboxes, switches and buttons.
