import type { TaskGraph, TaskGraphDocument } from '../../../packages/protocol/src'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { registerAppResource, registerAppTool, RESOURCE_MIME_TYPE } from '@modelcontextprotocol/ext-apps/server'
import { fromJsonSchema, McpServer } from '@modelcontextprotocol/server'
import Ajv2020 from 'ajv/dist/2020.js'
import {
  applyTaskGraphUpdate,
  confirmExecution,
  getExecutionEligibility,
  updateSelection,
  validateTaskGraphDocument,
} from '../../../packages/graph-core/src'
import schema from '../../../packages/protocol/schema/task-graph-document.schema.json'

const RESOURCE_URI = 'ui://task-graph/renderer.html'
const rendererHtmlPathFromCwd = resolve(process.cwd(), 'packages/adapter-mcp-apps/dist/index.html')

function getModuleRelativeRendererHtmlPaths(): string[] {
  return ['../../../packages/adapter-mcp-apps/dist/index.html', '../../packages/adapter-mcp-apps/dist/index.html']
    .flatMap((relativePath) => {
      try {
        return [fileURLToPath(new URL(relativePath, import.meta.url))]
      }
      catch {
        return []
      }
    })
}
const validateShape = new Ajv2020({ allErrors: true, strict: false }).compile<TaskGraphDocument>(schema)

function protocolInputSchema<T>(
  properties: NonNullable<Parameters<typeof fromJsonSchema>[0]['properties']>,
  required: string[],
) {
  return fromJsonSchema<T>({
    $schema: schema.$schema,
    type: 'object',
    additionalProperties: false,
    required,
    properties,
    $defs: schema.$defs,
  })
}

const documentProperty = {
  type: 'object',
  additionalProperties: false,
  required: schema.required,
  properties: schema.properties,
}
const taskGraphProperty = { $ref: '#/$defs/taskGraph' }

function asDocument(value: unknown): TaskGraphDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return null
  if (!validateShape(value))
    return null
  return value
}

function validationIssues(document: TaskGraphDocument): string[] {
  return validateTaskGraphDocument(document).issues.map(issue => `${issue.path}: ${issue.message}`)
}

function failure(message: string, details: string[] = []) {
  return {
    isError: true,
    content: [{ type: 'text' as const, text: [message, ...details].join('\n') }],
  }
}

function success<T extends object>(payload: T, message: string) {
  return {
    content: [{ type: 'text' as const, text: message }],
    structuredContent: { ...payload },
  }
}

function requireValidDocument(value: unknown): TaskGraphDocument | string {
  const document = asDocument(value)
  if (!document)
    return 'The input is not a valid TaskGraphDocument according to the Protocol JSON Schema.'
  const issues = validationIssues(document)
  return issues.length ? issues.join('\n') : document
}

export function createTaskGraphServer(): McpServer {
  const server = new McpServer({
    name: 'task-graph',
    version: '1.0.0',
    description: 'Validate and update Protocol Task Graph documents, calculate selections, and confirm execution eligibility.',
  })

  registerAppTool(
    server,
    'render_task_graph',
    {
      title: 'Render Task Graph',
      description: [
        'Render a validated TaskGraphDocument as an interactive graph. This tool does not execute tasks.',
        '',
        'CRITICAL: Before calling this tool, you MUST send an assistant message containing the complete, valid TaskGraphDocument JSON so the document is preserved in the conversation history. Do not put the JSON only in this tool call.',
        '',
        'Format that assistant message as follows:',
        '1. Start with a brief natural-language summary of the task breakdown.',
        '2. At the very end, include the complete TaskGraphDocument as minified, single-line JSON in a fenced code block labeled json. Prefix the code block with the label taskgraph-state. Do not pretty-print, omit, truncate, or replace any fields with placeholders.',
        '3. After sending that assistant message, call this tool with the exact same JSON object that you output. The tool call and its result do not replace the required assistant message.',
      ].join('\\n'),
      inputSchema: protocolInputSchema<{ document: unknown }>({ document: documentProperty }, ['document']),
      _meta: { ui: { resourceUri: RESOURCE_URI } },
    },
    async ({ document: input }) => {
      const document = requireValidDocument(input)
      if (typeof document === 'string')
        return failure('Cannot render an invalid TaskGraphDocument.', [document])
      return success({ document }, `Rendered Task Graph: ${document.task_graph.title}`)
    },
  )

  registerAppResource(
    server,
    'Task Graph Renderer',
    RESOURCE_URI,
    { mimeType: RESOURCE_MIME_TYPE },
    async () => {
      let html: string | undefined
      let lastError: unknown

      const rendererHtmlPaths = [
        rendererHtmlPathFromCwd,
        ...getModuleRelativeRendererHtmlPaths(),
      ]

      for (const filePath of new Set(rendererHtmlPaths)) {
        try {
          html = await readFile(filePath, 'utf8')
          break
        }
        catch (error) {
          lastError = error
          if (!(error instanceof Error && 'code' in error && error.code === 'ENOENT'))
            throw error
        }
      }

      if (html === undefined)
        throw lastError instanceof Error ? lastError : new Error('Task Graph renderer HTML was not found.')
      return {
        contents: [{ uri: RESOURCE_URI, mimeType: RESOURCE_MIME_TYPE, text: html }],
      }
    },
  )

  server.registerTool(
    'validate_task_graph_document',
    {
      title: 'Validate Task Graph Document',
      description: 'Validate a TaskGraphDocument against the Protocol JSON Schema and Graph Core semantic rules.',
      inputSchema: protocolInputSchema<{ document: unknown }>({ document: documentProperty }, ['document']),
    },
    async ({ document: input }) => {
      const document = asDocument(input)
      if (!document)
        return success({ valid: false, issues: ['The input does not match the Protocol JSON Schema.'] }, 'Task Graph document is invalid.')
      const result = validateTaskGraphDocument(document)
      return success(result, result.valid ? 'Task Graph document is valid.' : 'Task Graph document is invalid.')
    },
  )

  server.registerTool(
    'update_task_graph',
    {
      title: 'Update Task Graph',
      description: 'Apply a semantic Task Graph update. Graph Core increments the graph version and invalidates execution confirmations when semantics change.',
      inputSchema: protocolInputSchema<{ document: unknown, task_graph: TaskGraph }>({
        document: documentProperty,
        task_graph: taskGraphProperty,
      }, ['document', 'task_graph']),
    },
    async ({ document: input, task_graph: graphInput }) => {
      const document = requireValidDocument(input)
      if (typeof document === 'string')
        return failure('Cannot update an invalid TaskGraphDocument.', [document])
      if (!graphInput || typeof graphInput !== 'object' || Array.isArray(graphInput))
        return failure('task_graph must be a TaskGraph object.')
      try {
        const result = applyTaskGraphUpdate(document.task_graph, graphInput as TaskGraph, document.selection)
        const updated: TaskGraphDocument = {
          ...document,
          task_graph: result.task_graph,
          selection: result.selection,
        }
        const issues = validationIssues(updated)
        if (issues.length)
          return failure('The proposed Task Graph update is invalid.', issues)
        return success({ document: updated, semantic_change: result.semantic_change }, 'Task Graph updated.')
      }
      catch (error) {
        return failure('Task Graph update failed.', [error instanceof Error ? error.message : String(error)])
      }
    },
  )

  server.registerTool(
    'update_task_selection',
    {
      title: 'Update Task Selection',
      description: 'Update the explicit node selection and OR-branch choices, then derive prerequisite nodes using Graph Core.',
      inputSchema: protocolInputSchema<{
        document: unknown
        selected_node_ids?: string[]
        or_choices?: { task_node_id: string, expression_id: string, branch_id: string }[]
      }>({
        document: documentProperty,
        selected_node_ids: {
          type: 'array',
          items: { type: 'string', minLength: 1 },
        },
        or_choices: {
          type: 'array',
          items: {
            type: 'object',
            additionalProperties: false,
            required: ['task_node_id', 'expression_id', 'branch_id'],
            properties: {
              task_node_id: { type: 'string', minLength: 1 },
              expression_id: { type: 'string', minLength: 1 },
              branch_id: { type: 'string', minLength: 1 },
            },
          },
        },
      }, ['document']),
    },
    async ({ document: input, selected_node_ids, or_choices }) => {
      const document = requireValidDocument(input)
      if (typeof document === 'string')
        return failure('Cannot update selection on an invalid TaskGraphDocument.', [document])
      try {
        const selection = updateSelection(document.task_graph, document.selection, {
          selected_node_ids,
          or_choices,
        })
        const updated = { ...document, selection }
        const issues = validationIssues(updated)
        if (issues.length)
          return failure('The proposed selection is invalid.', issues)
        return success({ document: updated }, 'Task selection updated.')
      }
      catch (error) {
        return failure('Task selection update failed.', [error instanceof Error ? error.message : String(error)])
      }
    },
  )

  server.registerTool(
    'get_execution_eligibility',
    {
      title: 'Get Execution Eligibility',
      description: 'Calculate global and local execution eligibility. This tool does not execute tasks.',
      inputSchema: protocolInputSchema<{ document: unknown }>({ document: documentProperty }, ['document']),
    },
    async ({ document: input }) => {
      const document = requireValidDocument(input)
      if (typeof document === 'string')
        return failure('Cannot calculate eligibility for an invalid TaskGraphDocument.', [document])
      const eligibility = getExecutionEligibility(document.task_graph, document.selection)
      return success(eligibility, 'Execution eligibility calculated; no execution was started.')
    },
  )

  server.registerTool(
    'confirm_task_execution',
    {
      title: 'Confirm Task Execution',
      description: 'Record explicit global or local execution confirmation against the current graph and selection versions. This records authorization only; it does not execute tasks.',
      inputSchema: protocolInputSchema<{ document: unknown, scope: 'global' | 'local' }>({
        document: documentProperty,
        scope: { type: 'string', enum: ['global', 'local'] },
      }, ['document', 'scope']),
    },
    async ({ document: input, scope }) => {
      const document = requireValidDocument(input)
      if (typeof document === 'string')
        return failure('Cannot confirm execution for an invalid TaskGraphDocument.', [document])
      const result = confirmExecution(document.task_graph, document.selection, scope)
      if (!result.confirmed)
        return failure('The current selection is not eligible for confirmation.', result.issues.map(issue => issue.message))
      const updated = { ...document, selection: result.selection }
      return success({ document: updated, confirmed: true, scope }, `${scope} execution confirmation recorded. No tasks were executed.`)
    },
  )

  return server
}
