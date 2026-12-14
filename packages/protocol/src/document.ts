import type { Selection } from './selection'
import type { TaskGraph } from './task-graph'
import type { ProtocolVersion } from './version'

export interface TaskGraphDocument {
  protocol_version: ProtocolVersion
  task_graph: TaskGraph
  selection: Selection
}
