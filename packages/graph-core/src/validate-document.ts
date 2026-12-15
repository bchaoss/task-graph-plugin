import type { DependencyExpression } from '../../protocol/src/dependency-expression'
import type { TaskGraphDocument } from '../../protocol/src/document'
import { validateExecutionConfirmations } from './confirmation'
import { validateSelection } from './selection'
import { validateTaskGraph } from './validate-task-graph'

export interface DocumentValidationIssue {
  code: string
  message: string
  path: string
}

export interface DocumentValidationResult {
  valid: boolean
  issues: DocumentValidationIssue[]
}

export function validateTaskGraphDocument(document: TaskGraphDocument): DocumentValidationResult {
  const { task_graph: graph, selection } = document
  const issues: DocumentValidationIssue[] = []

  issues.push(...validateTaskGraph(graph).issues)
  issues.push(...validateSelection(graph, selection).issues)

  const expressionBranches = new Map<string, Set<string>>()
  function collect(expressions: DependencyExpression[], ownerId: string): void {
    for (const expression of expressions) {
      if ('node_id' in expression)
        continue
      expressionBranches.set(JSON.stringify([ownerId, expression.expression_id]), new Set(expression.any_of.map(branch => branch.branch_id)))
      for (const branch of expression.any_of)
        collect(branch.requires, ownerId)
    }
  }
  for (const node of graph.nodes)
    collect(node.requires ?? [], node.id)

  graph.recommendations?.forEach((recommendation, recommendationIndex) => {
    recommendation.node_ids.forEach((nodeId, nodeIndex) => {
      if (!graph.nodes.some(node => node.id === nodeId)) {
        issues.push({
          code: 'recommendation.unknown_node',
          message: `Recommendation "${recommendation.id}" references unknown node "${nodeId}".`,
          path: `task_graph.recommendations[${recommendationIndex}].node_ids[${nodeIndex}]`,
        })
      }
    })
    recommendation.or_choices?.forEach((choice, choiceIndex) => {
      const branches = expressionBranches.get(JSON.stringify([choice.task_node_id, choice.expression_id]))
      if (!branches) {
        issues.push({
          code: 'recommendation.unknown_or_expression',
          message: `Recommendation "${recommendation.id}" references unknown OR expression "${choice.expression_id}".`,
          path: `task_graph.recommendations[${recommendationIndex}].or_choices[${choiceIndex}]`,
        })
      }
      else if (!branches.has(choice.branch_id)) {
        issues.push({
          code: 'recommendation.invalid_branch',
          message: `Recommendation "${recommendation.id}" references unknown branch "${choice.branch_id}".`,
          path: `task_graph.recommendations[${recommendationIndex}].or_choices[${choiceIndex}].branch_id`,
        })
      }
    })
  })

  issues.push(...validateExecutionConfirmations(graph, selection).issues)
  return { valid: issues.length === 0, issues }
}
