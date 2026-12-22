import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { TaskGraph } from '../../protocol/src/task-graph'

export type GraphValidationIssueCode
  = | 'node.empty_graph'
    | 'node.duplicate_id'
    | 'dependency.unresolved_reference'
    | 'dependency.duplicate_expression_id'
    | 'dependency.duplicate_branch_id'
    | 'dependency.cycle'
    | 'dependency.no_terminal_node'
    | 'dependency.no_terminal_path'
    | 'dependency.disconnected_graph'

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
  // Each node points to its prerequisites (the reverse of dependency direction).
  const adjacency = new Map<string, Set<string>>()
  const undirected = new Map<string, Set<string>>()
  const dependents = new Map<string, Set<string>>()

  if (graph.nodes.length === 0) {
    issues.push({
      code: 'node.empty_graph',
      message: 'A Task Graph must contain at least one node.',
      path: 'task_graph.nodes',
    })
  }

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
    undirected.set(node.id, undirected.get(node.id) ?? new Set<string>())
    dependents.set(node.id, dependents.get(node.id) ?? new Set<string>())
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
        undirected.get(node.id)?.add(expression.node_id)
        undirected.get(expression.node_id)?.add(node.id)
        dependents.get(expression.node_id)?.add(node.id)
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

  if (nodeIds.size > 0) {
    const terminalNodeIds = [...nodeIds].filter(nodeId => (dependents.get(nodeId)?.size ?? 0) === 0)

    if (terminalNodeIds.length === 0) {
      issues.push({
        code: 'dependency.no_terminal_node',
        message: 'A Task Graph must contain at least one terminal node.',
        path: 'task_graph.nodes',
      })
    }
    else {
      // Traverse from terminal nodes through prerequisites to ensure every node can reach one.
      const reachesTerminal = new Set<string>()
      const pending = [...terminalNodeIds]

      while (pending.length > 0) {
        const nodeId = pending.pop()!
        if (reachesTerminal.has(nodeId))
          continue

        reachesTerminal.add(nodeId)
        for (const prerequisiteId of adjacency.get(nodeId) ?? [])
          pending.push(prerequisiteId)
      }

      if ([...nodeIds].some(nodeId => !reachesTerminal.has(nodeId))) {
        issues.push({
          code: 'dependency.no_terminal_path',
          message: 'Every node must be able to reach a terminal node by following dependency direction.',
          path: 'task_graph.nodes',
        })
      }
    }

    const connected = new Set<string>()
    const pending = [nodeIds.values().next().value as string]

    while (pending.length > 0) {
      const nodeId = pending.pop()!
      if (connected.has(nodeId))
        continue

      connected.add(nodeId)
      for (const neighborId of undirected.get(nodeId) ?? [])
        pending.push(neighborId)
    }

    if (connected.size !== nodeIds.size) {
      issues.push({
        code: 'dependency.disconnected_graph',
        message: 'All nodes in a Task Graph must belong to one weakly connected component.',
        path: 'task_graph.nodes',
      })
    }
  }

  return {
    valid: issues.length === 0,
    issues,
  }
}
