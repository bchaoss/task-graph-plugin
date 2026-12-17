import { serveStdio } from '@modelcontextprotocol/server/stdio'
import { createTaskGraphServer } from './server'

serveStdio(() => createTaskGraphServer())
