import type { TaskGraphDocument } from '../../../packages/protocol/src'
import { readFile } from 'node:fs/promises'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import fixture from '../../../packages/protocol/examples/conditional-path.json'
import { createTaskGraphServer } from '../src/server'

const toolHandlers = vi.hoisted(() => new Map<string, (args: any) => Promise<any>>())
const resourceHandlers = vi.hoisted(() => new Map<string, (...args: any[]) => Promise<any>>())

vi.mock('@modelcontextprotocol/server', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@modelcontextprotocol/server')>()

  return {
    ...actual,
    McpServer: class {
      registerTool(name: string, _config: unknown, handler: (args: any) => Promise<any>) {
        toolHandlers.set(name, handler)
      }
    },
  }
})

vi.mock('@modelcontextprotocol/ext-apps/server', () => ({
  RESOURCE_MIME_TYPE: 'text/html;profile=mcp-app',
  registerAppTool: (_server: unknown, name: string, _config: unknown, handler: (args: any) => Promise<any>) => {
    toolHandlers.set(name, handler)
  },
  registerAppResource: (_server: unknown, _name: string, uri: string, _config: unknown, handler: (...args: any[]) => Promise<any>) => {
    resourceHandlers.set(uri, handler)
  },
}))

vi.mock('node:fs/promises', () => ({
  readFile: vi.fn(),
}))

const validDocument = fixture as TaskGraphDocument

describe('mCP Server', () => {
  beforeEach(() => {
    toolHandlers.clear()
    resourceHandlers.clear()
    vi.mocked(readFile).mockResolvedValue('<html>renderer</html>')
    createTaskGraphServer()
  })

  it('registers all Task Graph tools and the renderer resource', () => {
    expect([...toolHandlers.keys()]).toEqual(expect.arrayContaining([
      'render_task_graph',
      'validate_task_graph_document',
      'update_task_graph',
      'update_task_selection',
      'get_execution_eligibility',
      'confirm_task_execution',
    ]))
    expect(resourceHandlers.has('ui://task-graph/renderer.html')).toBe(true)
  })

  it('validates a valid TaskGraphDocument', async () => {
    const result = await toolHandlers.get('validate_task_graph_document')!({ document: validDocument })

    expect(result.structuredContent.valid).toBe(true)
    expect(result.isError).toBeUndefined()
  })

  it('returns validation issues for a document that fails the Protocol schema', async () => {
    const result = await toolHandlers.get('validate_task_graph_document')!({ document: { task_graph: {} } })

    expect(result.structuredContent.valid).toBe(false)
    expect(result.structuredContent.issues).toContain('The input does not match the Protocol JSON Schema.')
  })

  it('rejects an invalid document when rendering', async () => {
    const result = await toolHandlers.get('render_task_graph')!({ document: null })

    expect(result.isError).toBe(true)
    expect(result.content[0].text).toContain('Cannot render an invalid TaskGraphDocument.')
  })

  it('returns the validated document when rendering', async () => {
    const result = await toolHandlers.get('render_task_graph')!({ document: validDocument })

    expect(result.structuredContent.document).toEqual(validDocument)
    expect(result.content[0].text).toContain('Deploy an application')
  })

  it('updates the explicit selection and returns the updated document', async () => {
    const result = await toolHandlers.get('update_task_selection')!({
      document: validDocument,
      selected_node_ids: ['prepare'],
    })

    expect(result.isError).toBeUndefined()
    expect(result.structuredContent.document.selection.selected_node_ids).toEqual(['prepare'])
  })

  it('reports execution eligibility without starting execution', async () => {
    const result = await toolHandlers.get('get_execution_eligibility')!({ document: validDocument })

    expect(result.content[0].text).toContain('no execution was started')
    expect(result.structuredContent).toHaveProperty('globally_executable')
  })

  it('loads the renderer HTML as an MCP App resource', async () => {
    const handler = resourceHandlers.get('ui://task-graph/renderer.html')!
    const result = await handler()

    expect(readFile).toHaveBeenCalledOnce()
    expect(result.contents[0]).toMatchObject({
      uri: 'ui://task-graph/renderer.html',
      mimeType: 'text/html;profile=mcp-app',
      text: '<html>renderer</html>',
    })
  })
})
