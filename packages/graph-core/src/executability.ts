import type { Selection } from '../../protocol/src/selection'
import type { TaskGraph } from '../../protocol/src/task-graph'
import type { SelectionCalculation } from './selection'
import { evaluateNodeDependencies } from './dependency-evaluation'
import { validateSelection } from './selection'

export interface ExecutionEligibility {
  globally_executable: boolean
  locally_executable: boolean
  locally_executable_node_ids: string[]
  blocked_node_ids: string[]
  unresolved_or_choices: SelectionCalculation['unresolved_or_choices']
  issues: { code: string, message: string }[]
}

export function getExecutionEligibility(graph: TaskGraph, selection: Selection): ExecutionEligibility {
  const validation = validateSelection(graph, selection)
  const calculation = validation.calculation
  const effectiveIds = new Set([...selection.selected_node_ids, ...calculation.inferred_node_ids])
  const locallyExecutable: string[] = []
  const blocked: string[] = []
  const issues = [...validation.issues]

  for (const nodeId of selection.selected_node_ids) {
    const result = evaluateNodeDependencies(graph, nodeId, effectiveIds, selection.or_choices)
    if (result.satisfied)
      locallyExecutable.push(nodeId)
    else
      blocked.push(nodeId)
    issues.push(...result.issues.map(issue => ({ ...issue, path: `task_graph.nodes.${nodeId}.requires` })))
  }

  const hasSelection = selection.selected_node_ids.length > 0
  const locallyExecutableState = validation.valid && locallyExecutable.length > 0
  const globallyExecutable = validation.valid
    && hasSelection
    && blocked.length === 0
    && calculation.unresolved_or_choices.length === 0
    && issues.length === 0

  return {
    globally_executable: globallyExecutable,
    locally_executable: locallyExecutableState,
    locally_executable_node_ids: locallyExecutable,
    blocked_node_ids: blocked,
    unresolved_or_choices: calculation.unresolved_or_choices,
    issues,
  }
}
