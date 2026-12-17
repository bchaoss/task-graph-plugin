import type { Selection, TaskGraphDocument } from '../../../protocol/src'

export interface TaskGraphRendererProps {
  document: TaskGraphDocument
  readonly?: boolean
  class?: string
}

export interface TaskGraphRendererEmits {
  'update:document': [document: TaskGraphDocument]
  'selection-change': [selection: Selection]
  'selection-confirm': [selection: Selection]
  'node-expand': [payload: { node_id: string }]
  'node-reference': [payload: { node_id: string }]
}
