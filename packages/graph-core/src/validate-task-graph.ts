import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { TaskGraph } from '../../protocol/src/task-graph'

export type GraphValidationIssueCode
  = | 'node.duplicate_id'
    | 'dependency.unresolved_reference'
    | 'dependency.duplicate_expression_id'
    | 'dependency.duplicate_branch_id'
    | 'dependency.cycle'

export interface GraphValidationIssue {
  code: GraphValidationIssueCode
  message: string
  path: string
}

export interface GraphValidationResult {
  valid: boolean
  issues: GraphValidationIssue[]
}

/**
 * Validates graph-level semantics that cannot be expressed by the Protocol JSON Schema.
 * Document selection, recommendations, and execution confirmation are validated separately.
 */
export function validateTaskGraph(graph: TaskGraph): GraphValidationResult {
  const issues: GraphValidationIssue[] = []
  const nodeIds = new Set<string>()
  const adjacency = new Map<string, Set<string>>()

  graph.nodes.forEach((node, index) => {
    if (nodeIds.has(node.id)) {
      issues.push({
        code: 'node.duplicate_id',
        message: `Node ID "${node.id}" is not unique.`,
        path: `task_graph.nodes[${index}].id`,
      })
    }
    else {
      nodeIds.add(node.id)
    }

    adjacency.set(node.id, adjacency.get(node.id) ?? new Set<string>())
  })

  graph.nodes.forEach((node, nodeIndex) => {
    const expressionIds = new Set<string>()

    function visitExpression(
      expression: DependencyExpression,
      path: string,
    ): void {
      if ('node_id' in expression) {
        if (!nodeIds.has(expression.node_id)) {
          issues.push({
            code: 'dependency.unresolved_reference',
            message: `Dependency references unknown node "${expression.node_id}".`,
            path: `${path}.node_id`,
          })
          return
        }

        adjacency.get(node.id)?.add(expression.node_id)
        return
      }

      if (expressionIds.has(expression.expression_id)) {
        issues.push({
          code: 'dependency.duplicate_expression_id',
          message: `Expression ID "${expression.expression_id}" is duplicated within node "${node.id}".`,
          path: `${path}.expression_id`,
        })
      }
      else {
        expressionIds.add(expression.expression_id)
      }

      const branchIds = new Set<string>()

      expression.any_of.forEach((branch, branchIndex) => {
        if (branchIds.has(branch.branch_id)) {
          issues.push({
            code: 'dependency.duplicate_branch_id',
            message: `Branch ID "${branch.branch_id}" is duplicated within expression "${expression.expression_id}".`,
            path: `${path}.any_of[${branchIndex}].branch_id`,
          })
        }
        else {
          branchIds.add(branch.branch_id)
        }

        branch.requires.forEach((nestedExpression, expressionIndex) => {
          visitExpression(
            nestedExpression,
            `${path}.any_of[${branchIndex}].requires[${expressionIndex}]`,
          )
        })
      })
    }

    node.requires?.forEach((expression, expressionIndex) => {
      visitExpression(
        expression,
        `task_graph.nodes[${nodeIndex}].requires[${expressionIndex}]`,
      )
    })
  })

  const visited = new Set<string>()
  const active = new Set<string>()
  const stack: string[] = []
  let cycleReported = false

  function visitNode(nodeId: string): void {
    if (cycleReported || visited.has(nodeId))
      return

    visited.add(nodeId)
    active.add(nodeId)
    stack.push(nodeId)

    for (const prerequisiteId of adjacency.get(nodeId) ?? []) {
      if (active.has(prerequisiteId)) {
        const cycleStart = stack.indexOf(prerequisiteId)
        const cycle = [...stack.slice(cycleStart), prerequisiteId]
        issues.push({
          code: 'dependency.cycle',
          message: `Dependency cycle detected: ${cycle.join(' -> ')}.`,
          path: 'task_graph.nodes',
        })
        cycleReported = true
        break
      }

      visitNode(prerequisiteId)
      if (cycleReported)
        break
    }

    stack.pop()
    active.delete(nodeId)
  }

  for (const node of graph.nodes) {
    visitNode(node.id)
    if (cycleReported)
      break
  }

  return {
    valid: issues.length === 0,
    issues,
  }
}
