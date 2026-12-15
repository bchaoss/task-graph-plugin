import type { DependencyExpression } from './dependency-expression'
import type { Recommendation } from './recommendation'
import type { Version } from './version'

export interface TaskNode {
  id: string
  type?: string
  title: string
  description: string
  requires?: DependencyExpression[]
  extensions?: Record<string, unknown>
  presentation?: Record<string, unknown>
}

export interface TaskGraph {
  id: string
  version: Version
  title: string
  description?: string
  nodes: TaskNode[]
  recommendations?: Recommendation[]
  extensions?: Record<string, unknown>
  presentation?: Record<string, unknown>
}
