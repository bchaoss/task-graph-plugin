import type { TaskGraphDocument } from '../../../packages/protocol/src'
import { Client } from '@modelcontextprotocol/client'
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import fixture from '../../../packages/protocol/examples/conditional-path.json'

const validDocument = fixture as TaskGraphDocument
const resourceUri = 'ui://task-graph/renderer.html'
const toolNames = [
  'render_task_graph',
  'validate_task_graph_document',
  'update_task_graph',
  'update_task_selection',
  'get_execution_eligibility',
  'confirm_task_execution',
]

let client: Client | undefined

function getStructuredContent<T>(result: { structuredContent?: unknown }): T {
  expect(result.structuredContent).toBeDefined()
  return result.structuredContent as T
}

function getTextContent(result: { content: { type: string, text?: string }[] }): string {
  return result.content
    .filter(block => block.type === 'text')
    .map(block => block.text ?? '')
    .join('\n')
}

describe('mCP Server client integration', () => {
  beforeAll(async () => {
    client = new Client({ name: 'task-graph-integration-tests', version: '1.0.0' })
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: ['--import', 'tsx', 'apps/mcp-server/src/stdio.ts'],
    })
    await client.connect(transport)
  })

  afterAll(async () => {
    await client?.close()
  })

  it('discovers all six tools and the renderer App Resource declaration', async () => {
    const result = await client!.listTools()

    expect(result.tools.map(tool => tool.name)).toEqual(expect.arrayContaining(toolNames))

    const renderTool = result.tools.find(tool => tool.name === 'render_task_graph')
    expect(renderTool).toMatchObject({
      _meta: {
        ui: {
          resourceUri,
        },
      },
    })

    for (const name of toolNames) {
      expect(result.tools.find(tool => tool.name === name)?.inputSchema).toBeDefined()
    }

    const resource = await client!.readResource({ uri: resourceUri })
    expect(resource.contents[0]).toMatchObject({
      uri: resourceUri,
      mimeType: 'text/html;profile=mcp-app',
    })
    expect(resource.contents[0]).toHaveProperty('text')
    expect((resource.contents[0] as { text?: string }).text).toContain('<html')
  })

  it('calls render_task_graph and returns the validated document', async () => {
    const result = await client!.callTool({
      name: 'render_task_graph',
      arguments: { document: validDocument },
    })

    expect(result.isError).not.toBe(true)
    expect(getTextContent(result)).toContain('Rendered Task Graph: Deploy an application')
    expect(getStructuredContent<{ document: TaskGraphDocument }>(result).document).toEqual(validDocument)

    const invalidResult = await client!.callTool({
      name: 'render_task_graph',
      arguments: { document: null },
    })
    expect(invalidResult.isError).toBe(true)
    expect(getTextContent(invalidResult)).toContain('Input validation error:')
    expect(getTextContent(invalidResult)).toContain('data/document must be object')
  })

  it('calls validate_task_graph_document for valid and semantically invalid documents', async () => {
    const validResult = await client!.callTool({
      name: 'validate_task_graph_document',
      arguments: { document: validDocument },
    })
    expect(getStructuredContent<{ valid: boolean }>(validResult).valid).toBe(true)

    const invalidDocument = structuredClone(validDocument)
    invalidDocument.task_graph.nodes.push(structuredClone(invalidDocument.task_graph.nodes[0]!))

    const invalidResult = await client!.callTool({
      name: 'validate_task_graph_document',
      arguments: { document: invalidDocument },
    })
    const validation = getStructuredContent<{ valid: boolean, issues: string[] }>(invalidResult)

    expect(invalidResult.isError).not.toBe(true)
    expect(validation.valid).toBe(false)
    expect(validation.issues.length).toBeGreaterThan(0)
  })

  it('calls update_task_graph and returns the incremented graph version', async () => {
    const updatedTaskGraph = {
      ...validDocument.task_graph,
      title: 'Deploy an application safely',
    }
    const result = await client!.callTool({
      name: 'update_task_graph',
      arguments: {
        document: validDocument,
        task_graph: updatedTaskGraph,
      },
    })
    const updated = getStructuredContent<{
      document: TaskGraphDocument
      semantic_change: boolean
    }>(result)

    expect(result.isError).not.toBe(true)
    expect(updated.semantic_change).toBe(true)
    expect(updated.document.task_graph.title).toBe('Deploy an application safely')
    expect(updated.document.task_graph.version).toBe(validDocument.task_graph.version + 1)

    const invalidResult = await client!.callTool({
      name: 'update_task_graph',
      arguments: {
        document: validDocument,
        task_graph: { ...updatedTaskGraph, id: 'different-graph' },
      },
    })
    expect(invalidResult.isError).toBe(true)
    expect(getTextContent(invalidResult)).toContain('A Task Graph update cannot change the graph ID.')
  })

  it('calls update_task_selection and returns the new explicit selection', async () => {
    const result = await client!.callTool({
      name: 'update_task_selection',
      arguments: {
        document: validDocument,
        selected_node_ids: ['prepare'],
      },
    })
    const updated = getStructuredContent<{ document: TaskGraphDocument }>(result)

    expect(result.isError).not.toBe(true)
    expect(updated.document.selection.selected_node_ids).toEqual(['prepare'])

    const invalidResult = await client!.callTool({
      name: 'update_task_selection',
      arguments: {
        document: validDocument,
        selected_node_ids: ['missing-node'],
      },
    })
    expect(invalidResult.isError).toBe(true)
    expect(getTextContent(invalidResult)).toContain('The proposed selection is invalid.')
    expect(getTextContent(invalidResult)).toContain('Selected node "missing-node" does not exist')
  })

  it('calls get_execution_eligibility and confirms eligible execution without running tasks', async () => {
    const eligibilityResult = await client!.callTool({
      name: 'get_execution_eligibility',
      arguments: { document: validDocument },
    })
    const eligibility = getStructuredContent<{
      globally_executable: boolean
      locally_executable: boolean
    }>(eligibilityResult)

    expect(eligibility.globally_executable).toBe(true)
    expect(eligibility.locally_executable).toBe(true)
    expect(getTextContent(eligibilityResult)).toContain('no execution was started')

    const emptySelectionDocument = structuredClone(validDocument)
    emptySelectionDocument.selection.selected_node_ids = []
    emptySelectionDocument.selection.inferred_node_ids = []
    emptySelectionDocument.selection.or_choices = []
    const blockedResult = await client!.callTool({
      name: 'get_execution_eligibility',
      arguments: { document: emptySelectionDocument },
    })
    const blockedEligibility = getStructuredContent<{ globally_executable: boolean, locally_executable: boolean }>(blockedResult)
    expect(blockedEligibility.globally_executable).toBe(false)
    expect(blockedEligibility.locally_executable).toBe(false)

    const confirmationResult = await client!.callTool({
      name: 'confirm_task_execution',
      arguments: {
        document: validDocument,
        scope: 'global',
      },
    })
    const confirmation = getStructuredContent<{
      document: TaskGraphDocument
      confirmed: boolean
      scope: string
    }>(confirmationResult)

    expect(confirmationResult.isError).not.toBe(true)
    expect(confirmation.confirmed).toBe(true)
    expect(confirmation.scope).toBe('global')
    expect(confirmation.document.selection.execution_confirmation?.global).toMatchObject({
      task_graph_version: validDocument.task_graph.version,
      selection_version: validDocument.selection.version,
    })
    expect(getTextContent(confirmationResult)).toContain('No tasks were executed.')
  })

  it('rejects execution confirmation when the selection is not eligible', async () => {
    const documentWithoutSelection = structuredClone(validDocument)
    documentWithoutSelection.selection.selected_node_ids = []
    documentWithoutSelection.selection.inferred_node_ids = []
    documentWithoutSelection.selection.or_choices = []

    const result = await client!.callTool({
      name: 'confirm_task_execution',
      arguments: {
        document: documentWithoutSelection,
        scope: 'global',
      },
    })

    expect(result.isError).toBe(true)
    expect(getTextContent(result)).toContain('not eligible for confirmation')
  })
})
