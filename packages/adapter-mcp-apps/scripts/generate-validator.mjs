import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import Ajv2020 from 'ajv/dist/2020.js'
import standaloneCode from 'ajv/dist/standalone/index.js'

import { buildSync } from 'esbuild'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const schemaPath = resolve(root, 'packages/protocol/schema/task-graph-document.schema.json')
const outputPath = resolve(root, 'packages/renderer-web/src/generated/validate-task-graph-document.js')
const declarationPath = outputPath.replace(/\.js$/, '.d.ts')
const schema = JSON.parse(readFileSync(schemaPath, 'utf8'))

const ajv = new Ajv2020({
  allErrors: true,
  strict: false,
  code: { source: true, esm: true },
})
const validate = ajv.compile(schema)
const code = standaloneCode(ajv, validate)

mkdirSync(dirname(outputPath), { recursive: true })
writeFileSync(outputPath, `${code}\n`)
writeFileSync(
  declarationPath,
  'import type { ValidateFunction } from \'ajv\'\ndeclare const validate: ValidateFunction\nexport default validate\n',
)

buildSync({
  stdin: { contents: code, resolveDir: root },
  bundle: true,
  format: 'esm',
  outfile: outputPath,
})
