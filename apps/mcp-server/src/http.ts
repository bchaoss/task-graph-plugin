import { createMcpHandler } from '@modelcontextprotocol/server'
import { createTaskGraphServer } from './server'

export const handler = createMcpHandler(() => createTaskGraphServer())
