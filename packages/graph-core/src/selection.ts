import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { OrChoice, Selection } from '../../protocol/src/selection'
import type { TaskGraph } from '../../protocol/src/task-graph'

export interface UnresolvedOrChoice {
  task_node_id: string
  expression_id: string
  available_branch_ids: string[]
}

export interface SelectionIssue {
  code: string
  message: string
  path: string
}

export interface SelectionCalculation {
  inferred_node_ids: string[]
  unresolved_or_choices: UnresolvedOrChoice[]
  issues: SelectionIssue[]
  complete: boolean
}

export interface SelectionValidation {
  valid: boolean
  issues: SelectionIssue[]
  calculation: SelectionCalculation
}

function choiceKey(choice: Pick<OrChoice, 'task_node_id' | 'expression_id'>): string {
  return JSON.stringify([choice.task_node_id, choice.expression_id])
}

function sameSet<T>(left: T[], right: T[], key: (value: T) => string): boolean {
  const leftKeys = new Set(left.map(key))
  const rightKeys = new Set(right.map(key))
  return leftKeys.size === rightKeys.size && [...leftKeys].every(value => rightKeys.has(value))
}

export function calculateSelection(
  graph: TaskGraph,
  selectedNodeIds: string[],
  orChoices: OrChoice[],
): SelectionCalculation {
  const nodes = new Map(graph.nodes.map(node => [node.id, node]))
  const selected = new Set(selectedNodeIds)
  const inferred = new Set<string>()
  const unresolved: UnresolvedOrChoice[] = []
  const issues: SelectionIssue[] = []
  const choices = new Map<string, OrChoice>()
  const visited = new Set<string>()
  const active = new Set<string>()

  for (const choice of orChoices) {
    const key = choiceKey(choice)
    if (choices.has(key)) {
      issues.push({
        code: 'selection.duplicate_or_choice',
        message: `More than one branch is selected for expression "${choice.expression_id}" on node "${choice.task_node_id}".`,
        path: 'selection.or_choices',
      })
    }
    else {
      choices.set(key, choice)
    }
  }

  function visitExpressions(expressions: DependencyExpression[], ownerId: string): void {
    expressions.forEach((expression) => {
      if ('node_id' in expression) {
        const prerequisite = nodes.get(expression.node_id)
        if (!prerequisite) {
          issues.push({
            code: 'dependency.unresolved_reference',
            message: `Dependency references unknown node "${expression.node_id}".`,
            path: `task_graph.nodes.${ownerId}.requires`,
          })
          return
        }
        if (!selected.has(prerequisite.id))
          inferred.add(prerequisite.id)
        visitNode(prerequisite.id)
        return
      }

      const key = choiceKey({ task_node_id: ownerId, expression_id: expression.expression_id })
      const choice = choices.get(key)
      if (!choice) {
        unresolved.push({
          task_node_id: ownerId,
          expression_id: expression.expression_id,
          available_branch_ids: expression.any_of.map(branch => branch.branch_id),
        })
        return
      }

      const branch = expression.any_of.find(item => item.branch_id === choice.branch_id)
      if (!branch) {
        issues.push({
          code: 'selection.invalid_branch',
          message: `Branch "${choice.branch_id}" does not exist in expression "${expression.expression_id}" on node "${ownerId}".`,
          path: 'selection.or_choices',
        })
        return
      }
      visitExpressions(branch.requires, ownerId)
    })
  }

  function visitNode(nodeId: string): void {
    if (visited.has(nodeId) || active.has(nodeId))
      return
    const node = nodes.get(nodeId)
    if (!node)
      return
    active.add(nodeId)
    visitExpressions(node.requires ?? [], nodeId)
    active.delete(nodeId)
    visited.add(nodeId)
  }

  selectedNodeIds.forEach((nodeId, index) => {
    if (!nodes.has(nodeId)) {
      issues.push({
        code: 'selection.unknown_node',
        message: `Selected node "${nodeId}" does not exist in the Task Graph.`,
        path: `selection.selected_node_ids[${index}]`,
      })
    }
    else {
      visitNode(nodeId)
    }
  })

  return {
    inferred_node_ids: [...inferred].filter(nodeId => !selected.has(nodeId)),
    unresolved_or_choices: unresolved,
    issues,
    complete: unresolved.length === 0 && issues.length === 0,
  }
}

export function validateSelection(graph: TaskGraph, selection: Selection): SelectionValidation {
  const issues: SelectionIssue[] = []
  if (selection.task_graph_id !== graph.id) {
    issues.push({
      code: 'selection.graph_mismatch',
      message: `Selection belongs to graph "${selection.task_graph_id}", not "${graph.id}".`,
      path: 'selection.task_graph_id',
    })
  }

  const selected = new Set(selection.selected_node_ids)
  const inferred = new Set(selection.inferred_node_ids)
  if (selected.size !== selection.selected_node_ids.length) {
    issues.push({ code: 'selection.duplicate_selected_node', message: 'Selected node IDs must be unique.', path: 'selection.selected_node_ids' })
  }
  if (inferred.size !== selection.inferred_node_ids.length) {
    issues.push({ code: 'selection.duplicate_inferred_node', message: 'Inferred node IDs must be unique.', path: 'selection.inferred_node_ids' })
  }
  for (const nodeId of inferred) {
    if (selected.has(nodeId)) {
      issues.push({ code: 'selection.selected_inferred_overlap', message: `Node "${nodeId}" cannot be both explicitly selected and inferred.`, path: 'selection.inferred_node_ids' })
    }
    if (!graph.nodes.some(node => node.id === nodeId)) {
      issues.push({ code: 'selection.unknown_inferred_node', message: `Inferred node "${nodeId}" does not exist in the Task Graph.`, path: 'selection.inferred_node_ids' })
    }
  }

  const expressionMap = new Map<string, Set<string>>()
  function collectExpressions(expressions: DependencyExpression[], ownerId: string): void {
    for (const expression of expressions) {
      if ('node_id' in expression)
        continue
      expressionMap.set(choiceKey({ task_node_id: ownerId, expression_id: expression.expression_id }), new Set(expression.any_of.map(branch => branch.branch_id)))
      for (const branch of expression.any_of)
        collectExpressions(branch.requires, ownerId)
    }
  }
  for (const node of graph.nodes)
    collectExpressions(node.requires ?? [], node.id)

  const seenChoices = new Set<string>()
  selection.or_choices.forEach((choice, index) => {
    const key = choiceKey(choice)
    if (seenChoices.has(key)) {
      issues.push({ code: 'selection.duplicate_or_choice', message: `OR expression "${choice.expression_id}" has multiple selected branches.`, path: `selection.or_choices[${index}]` })
    }
    seenChoices.add(key)
    const branches = expressionMap.get(key)
    if (!branches) {
      issues.push({ code: 'selection.unknown_or_expression', message: `OR expression "${choice.expression_id}" does not exist on node "${choice.task_node_id}".`, path: `selection.or_choices[${index}]` })
    }
    else if (!branches.has(choice.branch_id)) {
      issues.push({ code: 'selection.invalid_branch', message: `Branch "${choice.branch_id}" does not exist in expression "${choice.expression_id}".`, path: `selection.or_choices[${index}].branch_id` })
    }
  })

  const calculation = calculateSelection(graph, selection.selected_node_ids, selection.or_choices)
  issues.push(...calculation.issues)
  if (!sameSet(selection.inferred_node_ids, calculation.inferred_node_ids, value => value)) {
    issues.push({
      code: 'selection.inferred_mismatch',
      message: 'inferred_node_ids does not match the prerequisites derived from selected_node_ids and or_choices.',
      path: 'selection.inferred_node_ids',
    })
  }

  return { valid: issues.length === 0, issues, calculation }
}

export function createSelection(graph: TaskGraph): Selection {
  return {
    task_graph_id: graph.id,
    version: 1,
    selected_node_ids: [],
    inferred_node_ids: [],
    or_choices: [],
  }
}

export function updateSelection(
  graph: TaskGraph,
  current: Selection,
  changes: { selected_node_ids?: string[], or_choices?: OrChoice[] },
): Selection {
  if (current.task_graph_id !== graph.id)
    throw new Error('A Selection update must use its owning Task Graph.')

  const selectedNodeIds = changes.selected_node_ids ?? current.selected_node_ids
  const orChoices = changes.or_choices ?? current.or_choices
  const pathChanged = !sameSet(current.selected_node_ids, selectedNodeIds, value => value)
    || !sameSet(current.or_choices, orChoices, value => JSON.stringify([value.task_node_id, value.expression_id, value.branch_id]))
  const calculation = calculateSelection(graph, selectedNodeIds, orChoices)
  const { execution_confirmation: confirmation, ...selectionWithoutConfirmation } = current
  const confirmationIsCurrent = confirmation
    && Object.values(confirmation).every(binding =>
      binding.task_graph_version === graph.version
      && binding.selection_version === current.version,
    )
  return {
    ...selectionWithoutConfirmation,
    task_graph_id: graph.id,
    version: pathChanged ? current.version + 1 : current.version,
    selected_node_ids: [...selectedNodeIds],
    inferred_node_ids: calculation.inferred_node_ids,
    or_choices: [...orChoices],
    ...(!pathChanged && confirmationIsCurrent ? { execution_confirmation: confirmation } : {}),
  }
}
