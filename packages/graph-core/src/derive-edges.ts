import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { TaskGraph } from '../../protocol/src/task-graph'

export interface DerivedEdge {
  source: string
  target: string
  expression_ids: string[]
  branch_ids: string[]
}

export function deriveEdges(graph: TaskGraph): DerivedEdge[] {
  const edges: DerivedEdge[] = []

  function visit(expressions: DependencyExpression[], target: string, expressionIds: string[], branchIds: string[]): void {
    for (const expression of expressions) {
      if ('node_id' in expression) {
        edges.push({ source: expression.node_id, target, expression_ids: [...expressionIds], branch_ids: [...branchIds] })
        continue
      }
      for (const branch of expression.any_of) {
        visit(branch.requires, target, [...expressionIds, expression.expression_id], [...branchIds, branch.branch_id])
      }
    }
  }

  for (const node of graph.nodes)
    visit(node.requires ?? [], node.id, [], [])

  return edges
}
