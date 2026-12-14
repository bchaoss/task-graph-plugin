import type { Version } from './version'

export interface OrChoice {
  task_node_id: string
  expression_id: string
  branch_id: string
}

export interface ConfirmationBinding {
  task_graph_version: Version
  selection_version: Version
}

export interface ExecutionConfirmation {
  global?: ConfirmationBinding
  local?: ConfirmationBinding
}

export interface Selection {
  task_graph_id: string
  version: Version
  selected_node_ids: string[]
  inferred_node_ids: string[]
  or_choices: OrChoice[]
  execution_confirmation?: ExecutionConfirmation
}
