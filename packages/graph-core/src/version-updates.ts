import type { Selection } from '../../protocol/src/selection'
import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { TaskGraph } from '../../protocol/src/task-graph'

function stableValue(value: unknown): string {
  if (Array.isArray(value))
    return `[${value.map(stableValue).join(',')}]`
  if (value && typeof value === 'object') {
    const record = value as Record<string, unknown>
    return `{${Object.keys(record).sort().map(key => `${JSON.stringify(key)}:${stableValue(record[key])}`).join(',')}}`
  }
  return JSON.stringify(value) ?? String(value)
}

function canonicalExpression(expression: DependencyExpression): unknown {
  if ('node_id' in expression)
    return { node_id: expression.node_id }
  return {
    expression_id: expression.expression_id,
    any_of: [...expression.any_of]
      .sort((left, right) => left.branch_id.localeCompare(right.branch_id))
      .map(branch => ({
        branch_id: branch.branch_id,
        requires: branch.requires.map(canonicalExpression).sort((left, right) => stableValue(left).localeCompare(stableValue(right))),
      })),
  }
}

function semanticSnapshot(graph: TaskGraph): unknown {
  return {
    id: graph.id,
    title: graph.title,
    description: graph.description,
    extensions: graph.extensions,
    nodes: [...graph.nodes]
      .sort((left, right) => left.id.localeCompare(right.id))
      .map(node => ({
        id: node.id,
        type: node.type,
        title: node.title,
        description: node.description,
        extensions: node.extensions,
        requires: (node.requires ?? []).map(canonicalExpression).sort((left, right) => stableValue(left).localeCompare(stableValue(right))),
      })),
  }
}

export interface TaskGraphUpdateResult {
  task_graph: TaskGraph
  selection: Selection
  semantic_change: boolean
}

export function applyTaskGraphUpdate(current: TaskGraph, updated: TaskGraph, selection: Selection): TaskGraphUpdateResult {
  if (current.id !== updated.id)
    throw new Error('A Task Graph update cannot change the graph ID.')
  if (selection.task_graph_id !== current.id)
    throw new Error('A Task Graph update must use its owning Selection.')
  const semanticChange = stableValue(semanticSnapshot(current)) !== stableValue(semanticSnapshot(updated))
  const taskGraph = { ...updated, version: semanticChange ? current.version + 1 : current.version }
  if (!semanticChange)
    return { task_graph: taskGraph, selection, semantic_change: false }
  const { execution_confirmation: _confirmation, ...selectionWithoutConfirmation } = selection
  return { task_graph: taskGraph, selection: selectionWithoutConfirmation, semantic_change: true }
}
