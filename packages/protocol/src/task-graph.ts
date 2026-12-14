export interface TaskGraphData {
  task_title: string
  nodes: Array<{
    id: string
    title: string
    desc: string
    type: 'decision' | 'action'
    options?: Array<{ label: string, next_id: string }>
    next_ids?: string[]
  }>
}
