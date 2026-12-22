import type { TaskGraphDocument } from '../src'
import Ajv2020 from 'ajv/dist/2020.js'
import { describe, expect, it } from 'vitest'
import example from '../examples/conditional-path.json'
import schema from '../schema/task-graph-document.schema.json'

const typedExample = {
  ...example,
  protocol_version: example.protocol_version as TaskGraphDocument['protocol_version'],
} satisfies TaskGraphDocument

const ajv = new Ajv2020({ allErrors: true })
const validateDocument = ajv.compile<TaskGraphDocument>(schema)

function expectValid(document: unknown) {
  expect(validateDocument(document), JSON.stringify(validateDocument.errors)).toBe(true)
}

function expectInvalid(document: unknown) {
  expect(validateDocument(document)).toBe(false)
}

function createDocument(): TaskGraphDocument {
  return structuredClone(typedExample)
}

describe('task Graph Protocol JSON Schema', () => {
  it('accepts the conditional path example', () => {
    expectValid(example)
  })

  it('accepts a minimal graph with an untyped node', () => {
    const document = createDocument()
    document.task_graph.nodes = [
      {
        id: 'start',
        title: 'Start',
        description: '',
      },
    ]
    document.selection.selected_node_ids = []
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('accepts A AND (B OR D)', () => {
    const document = createDocument()
    document.task_graph.nodes = [
      { id: 'a', title: 'A', description: '' },
      { id: 'b', title: 'B', description: '' },
      { id: 'd', title: 'D', description: '' },
      {
        id: 'target',
        title: 'Target',
        description: '',
        requires: [
          { node_id: 'a' },
          {
            expression_id: 'choice',
            any_of: [
              { branch_id: 'b', requires: [{ node_id: 'b' }] },
              { branch_id: 'd', requires: [{ node_id: 'd' }] },
            ],
          },
        ],
      },
    ]
    document.selection.selected_node_ids = ['target']
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('accepts (A AND B) OR (C AND D)', () => {
    const document = createDocument()
    document.task_graph.nodes = [
      { id: 'a', title: 'A', description: '' },
      { id: 'b', title: 'B', description: '' },
      { id: 'c', title: 'C', description: '' },
      { id: 'd', title: 'D', description: '' },
      {
        id: 'target',
        title: 'Target',
        description: '',
        requires: [
          {
            expression_id: 'choice',
            any_of: [
              {
                branch_id: 'ab',
                requires: [{ node_id: 'a' }, { node_id: 'b' }],
              },
              {
                branch_id: 'cd',
                requires: [{ node_id: 'c' }, { node_id: 'd' }],
              },
            ],
          },
        ],
      },
    ]
    document.selection.selected_node_ids = ['target']
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('accepts recursively nested AND/OR expressions', () => {
    const document = createDocument()
    document.task_graph.nodes = [
      { id: 'a', title: 'A', description: '' },
      { id: 'b', title: 'B', description: '' },
      { id: 'c', title: 'C', description: '' },
      { id: 'd', title: 'D', description: '' },
      {
        id: 'target',
        title: 'Target',
        description: '',
        requires: [
          {
            expression_id: 'outer',
            any_of: [
              {
                branch_id: 'left',
                requires: [
                  { node_id: 'a' },
                  {
                    expression_id: 'inner',
                    any_of: [
                      { branch_id: 'inner-b', requires: [{ node_id: 'b' }] },
                      { branch_id: 'inner-c', requires: [{ node_id: 'c' }] },
                    ],
                  },
                ],
              },
              { branch_id: 'right', requires: [{ node_id: 'd' }] },
            ],
          },
        ],
      },
    ]
    document.selection.selected_node_ids = ['target']
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('accepts multiple starting and terminal nodes in one connected graph', () => {
    const document = createDocument()
    document.task_graph.nodes = [
      { id: 'start-a', title: 'Start A', description: '' },
      { id: 'start-b', title: 'Start B', description: '' },
      {
        id: 'middle',
        title: 'Middle',
        description: '',
        requires: [{ node_id: 'start-a' }, { node_id: 'start-b' }],
      },
      {
        id: 'end-a',
        title: 'End A',
        description: '',
        requires: [{ node_id: 'middle' }],
      },
      {
        id: 'end-b',
        title: 'End B',
        description: '',
        requires: [{ node_id: 'middle' }],
      },
    ]
    document.selection.selected_node_ids = []
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('rejects an empty graph', () => {
    const document = createDocument()
    document.task_graph.nodes = []
    expectInvalid(document)
  })

  it('accepts a partial selection', () => {
    const document = createDocument()
    document.selection.selected_node_ids = ['prepare']
    document.selection.inferred_node_ids = []
    document.selection.or_choices = []

    expectValid(document)
  })

  it('accepts local and global confirmations independently or together', () => {
    const localOnly = createDocument()
    localOnly.selection.execution_confirmation = {
      local: { task_graph_version: 1, selection_version: 1 },
    }

    const globalOnly = createDocument()
    globalOnly.selection.execution_confirmation = {
      global: { task_graph_version: 1, selection_version: 1 },
    }

    const both = createDocument()
    both.selection.execution_confirmation = {
      global: { task_graph_version: 1, selection_version: 1 },
      local: { task_graph_version: 1, selection_version: 1 },
    }

    expectValid(localOnly)
    expectValid(globalOnly)
    expectValid(both)
  })

  it.each([
    ['missing protocol_version', (document: TaskGraphDocument) => delete (document as Partial<TaskGraphDocument>).protocol_version],
    ['missing task_graph', (document: TaskGraphDocument) => delete (document as Partial<TaskGraphDocument>).task_graph],
    ['missing selection', (document: TaskGraphDocument) => delete (document as Partial<TaskGraphDocument>).selection],
    ['unknown document property', (document: TaskGraphDocument) => Object.assign(document, { unexpected: true })],
    ['invalid protocol version format', (document: TaskGraphDocument) => { document.protocol_version = '1.0' as TaskGraphDocument['protocol_version'] }],
    ['protocol version with leading zero', (document: TaskGraphDocument) => { document.protocol_version = '01.0.0' as TaskGraphDocument['protocol_version'] }],
    ['wrong graph version type', (document: TaskGraphDocument) => { document.task_graph.version = '1' as unknown as number }],
    ['empty graph ID', (document: TaskGraphDocument) => { document.task_graph.id = '' }],
    ['zero graph version', (document: TaskGraphDocument) => { document.task_graph.version = 0 }],
    ['missing node title', (document: TaskGraphDocument) => delete (document.task_graph.nodes[0] as Partial<TaskGraphDocument['task_graph']['nodes'][number]>).title],
    ['empty node ID', (document: TaskGraphDocument) => { document.task_graph.nodes[0].id = '' }],
    ['unknown node property', (document: TaskGraphDocument) => Object.assign(document.task_graph.nodes[0], { next_ids: [] })],
    ['duplicate selected node IDs', (document: TaskGraphDocument) => { document.selection.selected_node_ids = ['prepare', 'prepare'] }],
    ['duplicate inferred node IDs', (document: TaskGraphDocument) => { document.selection.inferred_node_ids = ['prepare', 'prepare'] }],
    ['empty OR expression', (document: TaskGraphDocument) => { document.task_graph.nodes[3].requires = [{ expression_id: 'empty', any_of: [] }] }],
    ['single-branch OR expression', (document: TaskGraphDocument) => { document.task_graph.nodes[3].requires = [{ expression_id: 'single', any_of: [{ branch_id: 'only', requires: [{ node_id: 'prepare' }] }] }] }],
    ['empty OR branch requirements', (document: TaskGraphDocument) => { document.task_graph.nodes[3].requires = [{ expression_id: 'empty-branch', any_of: [{ branch_id: 'empty', requires: [] }, { branch_id: 'valid', requires: [{ node_id: 'prepare' }] }] }] }],
    ['empty recommendation path', (document: TaskGraphDocument) => { document.task_graph.recommendations![0].node_ids = [] }],
    ['empty confirmation object', (document: TaskGraphDocument) => { document.selection.execution_confirmation = {} }],
    ['missing confirmation version', (document: TaskGraphDocument) => { document.selection.execution_confirmation = { local: { task_graph_version: 1 } } as TaskGraphDocument['selection']['execution_confirmation'] }],
  ])('rejects %s', (_name, mutate) => {
    const document = createDocument()
    mutate(document)

    expectInvalid(document)
  })
})
