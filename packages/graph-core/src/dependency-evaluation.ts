import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { OrChoice } from '../../protocol/src/selection'
import type { TaskGraph } from '../../protocol/src/task-graph'
import type { UnresolvedOrChoice } from './selection'

export interface DependencyEvaluation {
  satisfied: boolean
  missing_node_ids: string[]
  unresolved_or_choices: UnresolvedOrChoice[]
  issues: { code: string, message: string }[]
}

function choiceKey(taskNodeId: string, expressionId: string): string {
  return JSON.stringify([taskNodeId, expressionId])
}

export function evaluateNodeDependencies(
  graph: TaskGraph,
  nodeId: string,
  satisfiedNodeIds: Iterable<string>,
  orChoices: OrChoice[],
): DependencyEvaluation {
  const node = graph.nodes.find(item => item.id === nodeId)
  const nodes = new Map(graph.nodes.map(item => [item.id, item]))
  const satisfied = new Set(satisfiedNodeIds)
  const choices = new Map(orChoices.map(choice => [choiceKey(choice.task_node_id, choice.expression_id), choice]))
  const missing = new Set<string>()
  const unresolved: UnresolvedOrChoice[] = []
  const issues: DependencyEvaluation['issues'] = []
  const visited = new Set<string>()

  function evaluateExpressions(expressions: DependencyExpression[], ownerId: string): void {
    for (const expression of expressions) {
      if ('node_id' in expression) {
        if (!nodes.has(expression.node_id)) {
          issues.push({ code: 'dependency.unresolved_reference', message: `Unknown prerequisite node "${expression.node_id}".` })
        }
        else if (!satisfied.has(expression.node_id)) {
          missing.add(expression.node_id)
        }
        else {
          evaluateNode(expression.node_id)
        }
        continue
      }

      const choice = choices.get(choiceKey(ownerId, expression.expression_id))
      if (!choice) {
        unresolved.push({
          task_node_id: ownerId,
          expression_id: expression.expression_id,
          available_branch_ids: expression.any_of.map(branch => branch.branch_id),
        })
        continue
      }

      const branch = expression.any_of.find(item => item.branch_id === choice.branch_id)
      if (!branch) {
        issues.push({ code: 'selection.invalid_branch', message: `Unknown branch "${choice.branch_id}" for expression "${expression.expression_id}".` })
        continue
      }
      evaluateExpressions(branch.requires, ownerId)
    }
  }

  function evaluateNode(currentId: string): void {
    if (visited.has(currentId))
      return
    visited.add(currentId)
    const current = nodes.get(currentId)
    if (current)
      evaluateExpressions(current.requires ?? [], currentId)
  }

  if (!node) {
    issues.push({ code: 'selection.unknown_node', message: `Node "${nodeId}" does not exist.` })
  }
  else {
    evaluateNode(nodeId)
  }

  return {
    satisfied: missing.size === 0 && unresolved.length === 0 && issues.length === 0,
    missing_node_ids: [...missing],
    unresolved_or_choices: unresolved,
    issues,
  }
}
