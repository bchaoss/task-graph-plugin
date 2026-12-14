import type { OrChoice } from './selection'

export interface Recommendation {
  id: string
  title?: string
  description?: string
  node_ids: string[]
  or_choices?: OrChoice[]
  rationale?: string
}
