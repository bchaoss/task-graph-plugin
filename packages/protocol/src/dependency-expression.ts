export interface NodeReference {
  node_id: string
}

export interface DependencyBranch {
  branch_id: string
  requires: DependencyExpression[]
}

export interface AnyOfExpression {
  expression_id: string
  any_of: DependencyBranch[]
}

export type DependencyExpression = NodeReference | AnyOfExpression
