import { spawnSync } from 'node:child_process'
import { mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../../..')
const require = createRequire(import.meta.url)
const compiler = require.resolve('typescript/bin/tsc')
const buildDirectory = mkdtempSync(join(tmpdir(), 'task-graph-core-'))
const sourceDirectories = ['packages/protocol/src', 'packages/graph-core/src']
const sourceFiles = sourceDirectories.flatMap(directory => readdirSync(join(root, directory))
  .filter(file => file.endsWith('.ts'))
  .map(file => join(directory, file)))

try {
  const compile = spawnSync(process.execPath, [
    compiler,
    '--module', 'commonjs',
    '--moduleResolution', 'node',
    '--target', 'ES2022',
    '--strict',
    '--skipLibCheck',
    '--rootDir', 'packages',
    '--outDir', buildDirectory,
    ...sourceFiles,
  ], { cwd: root, encoding: 'utf8' })

  if (compile.status !== 0) {
    process.stderr.write(compile.stdout)
    process.stderr.write(compile.stderr)
    process.exitCode = compile.status ?? 1
  }
  else {
    writeFileSync(join(buildDirectory, 'package.json'), '{"type":"commonjs"}')
    const testFile = join(root, 'packages/graph-core/test/graph-core.test.cjs')
    const tests = spawnSync(process.execPath, ['--test', testFile], {
      cwd: root,
      encoding: 'utf8',
      env: { ...process.env, GRAPH_CORE_BUILD_DIR: buildDirectory },
    })
    process.stdout.write(tests.stdout)
    process.stderr.write(tests.stderr)
    process.exitCode = tests.status ?? 1
  }
}
finally {
  rmSync(buildDirectory, { recursive: true, force: true })
}
