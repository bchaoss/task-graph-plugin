import type {
  DependencyExpression,
  TaskGraphDocument,
  TaskNode,
} from '../src'

const validNode: TaskNode = {
  id: 'task-a',
  title: 'Task A',
  description: '',
}

const validExpression: DependencyExpression = {
  expression_id: 'choice',
  any_of: [
    { branch_id: 'a', requires: [{ node_id: 'task-a' }] },
    { branch_id: 'b', requires: [{ node_id: 'task-b' }] },
  ],
}

const validDocument: TaskGraphDocument = {
  protocol_version: '1.0.0',
  task_graph: {
    id: 'example',
    version: 1,
    title: 'Example',
    nodes: [validNode],
  },
  selection: {
    task_graph_id: 'example',
    version: 1,
    selected_node_ids: [],
    inferred_node_ids: [],
    or_choices: [],
  },
}

// @ts-expect-error A node requires a title.
const nodeWithoutTitle: TaskNode = { id: 'task-a', description: '' }

// @ts-expect-error A node reference requires node_id.
const invalidReference: DependencyExpression = { id: 'task-a' }

// @ts-expect-error An OR expression requires its branch list.
const invalidOrExpression: DependencyExpression = { expression_id: 'choice' }

// @ts-expect-error A document requires its current selection.
const documentWithoutSelection: TaskGraphDocument = { protocol_version: '1.0.0', task_graph: { id: 'example', version: 1, title: 'Example', nodes: [] } }

// @ts-expect-error Unknown protocol fields are not part of the contract.
const documentWithUnknownField: TaskGraphDocument = { ...validDocument, unexpected: true }

void validExpression
void validDocument
void nodeWithoutTitle
void invalidReference
void invalidOrExpression
void documentWithoutSelection
void documentWithUnknownField
