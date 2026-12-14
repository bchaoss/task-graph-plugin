import type { Selection } from '../../protocol/src/selection'
import type { TaskGraph } from '../../protocol/src/task-graph'
import { getExecutionEligibility } from './executability'

export type ExecutionScope = 'global' | 'local'

export interface ConfirmationResult {
  confirmed: boolean
  selection: Selection
  issues: { code: string, message: string }[]
}

export function confirmExecution(graph: TaskGraph, selection: Selection, scope: ExecutionScope): ConfirmationResult {
  const eligibility = getExecutionEligibility(graph, selection)
  const allowed = scope === 'global' ? eligibility.globally_executable : eligibility.locally_executable
  if (!allowed) {
    return {
      confirmed: false,
      selection,
      issues: [{ code: 'confirmation.not_executable', message: `The current selection is not eligible for ${scope} execution confirmation.` }, ...eligibility.issues],
    }
  }

  return {
    confirmed: true,
    selection: {
      ...selection,
      execution_confirmation: {
        ...selection.execution_confirmation,
        [scope]: {
          task_graph_version: graph.version,
          selection_version: selection.version,
        },
      },
    },
    issues: [],
  }
}

export function validateExecutionConfirmation(graph: TaskGraph, selection: Selection, scope: ExecutionScope): boolean {
  const binding = selection.execution_confirmation?.[scope]
  if (!binding || binding.task_graph_version !== graph.version || binding.selection_version !== selection.version)
    return false
  const eligibility = getExecutionEligibility(graph, selection)
  return scope === 'global' ? eligibility.globally_executable : eligibility.locally_executable
}

export function validateExecutionConfirmations(graph: TaskGraph, selection: Selection): { valid: boolean, issues: { code: string, message: string, path: string }[] } {
  const issues: { code: string, message: string, path: string }[] = []
  for (const scope of ['global', 'local'] as const) {
    const binding = selection.execution_confirmation?.[scope]
    if (!binding)
      continue
    if (binding.task_graph_version !== graph.version || binding.selection_version !== selection.version) {
      issues.push({ code: 'confirmation.version_mismatch', message: `${scope} confirmation does not match the current graph and selection versions.`, path: `selection.execution_confirmation.${scope}` })
    }
    else if (!validateExecutionConfirmation(graph, selection, scope)) {
      issues.push({ code: 'confirmation.not_executable', message: `${scope} confirmation is not eligible for the current selection.`, path: `selection.execution_confirmation.${scope}` })
    }
  }
  return { valid: issues.length === 0, issues }
}
