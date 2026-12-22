import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { it } from 'vitest'
import * as core from '../src/index.ts'

function node(id, requires) {
  return { id, title: id, description: `${id} task`, ...(requires ? { requires } : {}) }
}

function graph(nodes, extra = {}) {
  return { id: 'graph-1', version: 1, title: 'Test graph', nodes, ...extra }
}

function orExpression(expressionId = 'choice', branches = [
  { branch_id: 'a', requires: [{ node_id: 'a' }] },
  { branch_id: 'b', requires: [{ node_id: 'b' }] },
]) {
  return { expression_id: expressionId, any_of: branches }
}

function selection(overrides = {}) {
  return {
    task_graph_id: 'graph-1',
    version: 1,
    selected_node_ids: [],
    inferred_node_ids: [],
    or_choices: [],
    ...overrides,
  }
}

function branchChoice(branchId = 'a', taskNodeId = 'target', expressionId = 'choice') {
  return {
    task_node_id: taskNodeId,
    expression_id: expressionId,
    branch_id: branchId,
  }
}

const fixture = JSON.parse(readFileSync(new URL('../../protocol/examples/conditional-path.json', import.meta.url), 'utf8'))

it('validates a valid DAG', () => {
  assert.equal(core.validateTaskGraph(graph([node('a'), node('b', [{ node_id: 'a' }])])).valid, true)
})

it('rejects an empty graph', () => {
  assert.ok(core.validateTaskGraph(graph([])).issues.some(issue => issue.code === 'node.empty_graph'))
})

it('rejects disconnected components and isolated nodes', () => {
  const disconnected = graph([node('a'), node('b', [{ node_id: 'a' }]), node('isolated')])
  assert.ok(core.validateTaskGraph(disconnected).issues.some(issue => issue.code === 'dependency.disconnected_graph'))
})

it('accepts a weakly connected graph with multiple terminal nodes', () => {
  const connected = graph([
    node('start-a'),
    node('start-b'),
    node('middle', [{ node_id: 'start-a' }, { node_id: 'start-b' }]),
    node('end-a', [{ node_id: 'middle' }]),
    node('end-b', [{ node_id: 'middle' }]),
  ])
  assert.equal(core.validateTaskGraph(connected).valid, true)
})

it('requires terminal reachability', () => {
  const cyclicComponent = graph([
    node('a', [{ node_id: 'b' }]),
    node('b', [{ node_id: 'a' }]),
    node('terminal'),
  ])
  const result = core.validateTaskGraph(cyclicComponent)
  assert.ok(result.issues.some(issue => issue.code === 'dependency.no_terminal_path'))
  assert.ok(result.issues.some(issue => issue.code === 'dependency.disconnected_graph'))
})

it('rejects duplicate node IDs', () => {
  assert.ok(core.validateTaskGraph(graph([node('a'), node('a')])).issues.some(issue => issue.code === 'node.duplicate_id'))
})

it('rejects missing dependency references', () => {
  assert.ok(core.validateTaskGraph(graph([node('a', [{ node_id: 'missing' }])])).issues.some(issue => issue.code === 'dependency.unresolved_reference'))
})

it('rejects self references and indirect cycles', () => {
  assert.ok(core.validateTaskGraph(graph([node('a', [{ node_id: 'a' }])])).issues.some(issue => issue.code === 'dependency.cycle'))
  assert.ok(core.validateTaskGraph(graph([node('a', [{ node_id: 'b' }]), node('b', [{ node_id: 'a' }])])).issues.some(issue => issue.code === 'dependency.cycle'))
})

it('detects cycles nested inside OR branches', () => {
  const nested = graph([node('a', [orExpression('or', [{ branch_id: 'loop', requires: [{ node_id: 'a' }] }, { branch_id: 'ok', requires: [{ node_id: 'b' }] }])]), node('b')])
  assert.ok(core.validateTaskGraph(nested).issues.some(issue => issue.code === 'dependency.cycle'))
})

it('rejects duplicate expression and branch IDs in their defined scopes', () => {
  const duplicateExpression = graph([node('a', [orExpression('same'), orExpression('same')])])
  const duplicateBranch = graph([node('a', [orExpression('or', [
    { branch_id: 'same', requires: [{ node_id: 'b' }] },
    { branch_id: 'same', requires: [{ node_id: 'c' }] },
  ])]), node('b'), node('c')])
  assert.ok(core.validateTaskGraph(duplicateExpression).issues.some(issue => issue.code === 'dependency.duplicate_expression_id'))
  assert.ok(core.validateTaskGraph(duplicateBranch).issues.some(issue => issue.code === 'dependency.duplicate_branch_id'))
})

it('evaluates no prerequisites, one prerequisite, and implicit AND', () => {
  const value = graph([node('a'), node('b'), node('c', [{ node_id: 'a' }, { node_id: 'b' }])])
  assert.equal(core.evaluateNodeDependencies(value, 'a', [], []).satisfied, true)
  assert.equal(core.evaluateNodeDependencies(value, 'c', ['a'], []).satisfied, false)
  assert.equal(core.evaluateNodeDependencies(value, 'c', ['a', 'b'], []).satisfied, true)
})

it('requires an explicit OR choice and evaluates the chosen branch', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const unresolved = core.evaluateNodeDependencies(value, 'target', ['a', 'b'], [])
  assert.equal(unresolved.satisfied, false)
  assert.equal(unresolved.unresolved_or_choices.length, 1)
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['a'], [branchChoice()]).satisfied, true)
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['b'], [branchChoice('b')]).satisfied, true)
})

it('evaluates nested AND/OR expressions', () => {
  const value = graph([
    node('a'),
    node('b'),
    node('c'),
    node('d'),
    node('target', [{ expression_id: 'outer', any_of: [
      { branch_id: 'ab', requires: [{ node_id: 'a' }, { node_id: 'b' }] },
      { branch_id: 'cd', requires: [{ node_id: 'c' }, { node_id: 'd' }] },
    ] }]),
  ])
  const choice = { task_node_id: 'target', expression_id: 'outer', branch_id: 'ab' }
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['a', 'b'], [choice]).satisfied, true)
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['a'], [choice]).satisfied, false)
  const alternateChoice = { task_node_id: 'target', expression_id: 'outer', branch_id: 'cd' }
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['c', 'd'], [alternateChoice]).satisfied, true)
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['c'], [alternateChoice]).satisfied, false)
})

it('evaluates A AND (B OR D) without choosing an OR branch implicitly', () => {
  const value = graph([node('a'), node('b'), node('d'), node('target', [
    { node_id: 'a' },
    { expression_id: 'either', any_of: [
      { branch_id: 'b', requires: [{ node_id: 'b' }] },
      { branch_id: 'd', requires: [{ node_id: 'd' }] },
    ] },
  ])])
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['a', 'b'], []).satisfied, false)
  assert.equal(core.evaluateNodeDependencies(value, 'target', ['a', 'b'], [
    { task_node_id: 'target', expression_id: 'either', branch_id: 'b' },
  ]).satisfied, true)
})

it('calculates inferred prerequisites and preserves explicit nodes', () => {
  const value = graph([node('a'), node('b', [{ node_id: 'a' }]), node('target', [{ node_id: 'b' }])])
  const result = core.calculateSelection(value, ['target', 'a'], [])
  assert.deepEqual(new Set(result.inferred_node_ids), new Set(['b']))
})

it('leaves unresolved OR prerequisites uninferred', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const result = core.calculateSelection(value, ['target'], [])
  assert.deepEqual(result.inferred_node_ids, [])
  assert.equal(result.unresolved_or_choices.length, 1)
  assert.equal(result.complete, false)
})

it('recursively infers the selected OR branch prerequisites', () => {
  const value = graph([node('root'), node('a', [{ node_id: 'root' }]), node('b'), node('target', [orExpression()])])
  const result = core.calculateSelection(value, ['target'], [branchChoice()])
  assert.deepEqual(new Set(result.inferred_node_ids), new Set(['a', 'root']))
})

it('validates selection graph identity, inferred nodes, and OR choices', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const invalid = selection({ selected_node_ids: ['target'], inferred_node_ids: ['a'], or_choices: [branchChoice('missing')] })
  const result = core.validateSelection(value, invalid)
  assert.equal(result.valid, false)
  assert.ok(result.issues.some(issue => issue.code === 'selection.invalid_branch'))
  assert.ok(result.issues.some(issue => issue.code === 'selection.inferred_mismatch'))
  assert.equal(core.validateSelection(value, selection({ task_graph_id: 'other' })).valid, false)
})

it('rejects duplicate OR choices and unknown selected nodes', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const duplicate = selection({ selected_node_ids: ['target'], or_choices: [branchChoice('a'), branchChoice('b')] })
  const unknown = selection({ selected_node_ids: ['missing'] })
  assert.ok(core.validateSelection(value, duplicate).issues.some(issue => issue.code === 'selection.duplicate_or_choice'))
  assert.ok(core.validateSelection(value, unknown).issues.some(issue => issue.code === 'selection.unknown_node'))
})

it('validates selected and inferred overlap', () => {
  const value = graph([node('a')])
  const result = core.validateSelection(value, selection({ selected_node_ids: ['a'], inferred_node_ids: ['a'] }))
  assert.ok(result.issues.some(issue => issue.code === 'selection.selected_inferred_overlap'))
})

it('increments selection version when an OR branch changes', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const initial = selection({ selected_node_ids: ['target'], or_choices: [branchChoice('a')] })
  const updated = core.updateSelection(value, initial, { or_choices: [branchChoice('b')] })
  assert.equal(updated.version, 2)
  assert.deepEqual(updated.or_choices, [branchChoice('b')])
  assert.deepEqual(updated.inferred_node_ids, ['b'])
})

it('creates and updates selections with version semantics', () => {
  const value = graph([node('a'), node('b', [{ node_id: 'a' }])])
  const initial = core.createSelection(value)
  assert.equal(initial.version, 1)
  assert.deepEqual(initial.selected_node_ids, [])
  const selected = core.updateSelection(value, initial, { selected_node_ids: ['b'] })
  assert.equal(selected.version, 2)
  assert.deepEqual(selected.inferred_node_ids, ['a'])
  const unchanged = core.updateSelection(value, selected, { selected_node_ids: ['b'] })
  assert.equal(unchanged.version, 2)
  const reverted = core.updateSelection(value, unchanged, { selected_node_ids: [] })
  assert.equal(reverted.version, 3)
})

it('derives edges from dependency expressions without storing them', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  assert.deepEqual(core.deriveEdges(value), [
    { source: 'a', target: 'target', expression_ids: ['choice'], branch_ids: ['a'] },
    { source: 'b', target: 'target', expression_ids: ['choice'], branch_ids: ['b'] },
  ])
})

it('distinguishes local and global executability for partial selections', () => {
  const value = graph([node('independent'), node('a'), node('b'), node('target', [orExpression()])])
  const partial = selection({ selected_node_ids: ['independent', 'target'] })
  const eligibility = core.getExecutionEligibility(value, partial)
  assert.equal(eligibility.locally_executable, true)
  assert.deepEqual(eligibility.locally_executable_node_ids, ['independent'])
  assert.equal(eligibility.globally_executable, false)
})

it('requires prerequisite closure to be executable locally', () => {
  const value = graph([node('root', [orExpression('root-choice')]), node('target', [{ node_id: 'root' }]), node('a'), node('b')])
  const partial = selection({ selected_node_ids: ['target'] })
  const eligibility = core.getExecutionEligibility(value, partial)
  assert.equal(eligibility.locally_executable, false)
})

it('supports multiple independent starting paths', () => {
  const value = graph([node('first'), node('second')])
  const current = selection({ selected_node_ids: ['first', 'second'] })
  assert.equal(core.getExecutionEligibility(value, current).globally_executable, true)
})

it('does not authorize an invalid selection for local execution', () => {
  const value = graph([node('a'), node('b', [{ node_id: 'a' }])])
  const invalid = selection({ selected_node_ids: ['b'] })
  const result = core.confirmExecution(value, invalid, 'local')
  assert.equal(result.confirmed, false)
})

it('allows local confirmation of an executable subset in a partial selection', () => {
  const value = graph([node('independent'), node('a'), node('b'), node('target', [orExpression()])])
  const partial = selection({ selected_node_ids: ['independent', 'target'] })
  const result = core.confirmExecution(value, partial, 'local')
  assert.equal(result.confirmed, true)
  assert.equal(core.getExecutionEligibility(value, result.selection).locally_executable, true)
  assert.equal(core.getExecutionEligibility(value, result.selection).globally_executable, false)
})

it('confirms local and global scopes independently and binds both versions', () => {
  const value = graph([node('a')])
  const current = selection({ selected_node_ids: ['a'] })
  const local = core.confirmExecution(value, current, 'local')
  assert.equal(local.confirmed, true)
  assert.equal(core.validateExecutionConfirmation(value, local.selection, 'local'), true)
  assert.equal(core.validateExecutionConfirmation(value, local.selection, 'global'), false)
  const global = core.confirmExecution(value, local.selection, 'global')
  assert.equal(global.confirmed, true)
  assert.equal(core.validateExecutionConfirmations(value, global.selection).valid, true)
})

it('rejects confirmation when the requested scope is not executable', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])])
  const result = core.confirmExecution(value, selection({ selected_node_ids: ['target'] }), 'global')
  assert.equal(result.confirmed, false)
  assert.ok(result.issues.some(issue => issue.code === 'confirmation.not_executable'))
})

it('invalidates both confirmations after graph or selection version changes', () => {
  const value = graph([node('a')])
  const confirmed = core.confirmExecution(value, selection({ selected_node_ids: ['a'] }), 'global').selection
  const graphChanged = core.applyTaskGraphUpdate(value, { ...value, title: 'Changed' }, confirmed)
  assert.equal(graphChanged.task_graph.version, 2)
  assert.equal(graphChanged.selection.execution_confirmation, undefined)
  const selectionChanged = core.updateSelection(value, confirmed, { selected_node_ids: [] })
  assert.equal(selectionChanged.version, 2)
  assert.equal(selectionChanged.execution_confirmation, undefined)
})

it('invalidates confirmations when selection is recalculated against a new graph version', () => {
  const value = graph([node('a')])
  const confirmed = core.confirmExecution(value, selection({ selected_node_ids: ['a'] }), 'global').selection
  const updated = core.updateSelection({ ...value, version: 2 }, confirmed, { selected_node_ids: ['a'] })
  assert.equal(updated.version, 1)
  assert.equal(updated.execution_confirmation, undefined)
})

it('does not bump graph version for presentation or recommendation changes', () => {
  const value = graph([node('a')])
  const presentation = core.applyTaskGraphUpdate(value, { ...value, presentation: { x: 1 } }, selection())
  const recommendation = core.applyTaskGraphUpdate(value, { ...value, recommendations: [{ id: 'r', node_ids: ['a'] }] }, selection())
  assert.equal(presentation.task_graph.version, 1)
  assert.equal(recommendation.task_graph.version, 1)
  assert.equal(presentation.semantic_change, false)
})

it('bumps graph version when task descriptions and dependencies change', () => {
  const value = graph([node('a'), node('b')])
  const description = core.applyTaskGraphUpdate(value, { ...value, nodes: [{ ...value.nodes[0], description: 'Changed' }, value.nodes[1]] }, selection())
  const dependency = core.applyTaskGraphUpdate(value, { ...value, nodes: [value.nodes[0], { ...value.nodes[1], requires: [{ node_id: 'a' }] }] }, selection())
  assert.equal(description.task_graph.version, 2)
  assert.equal(dependency.task_graph.version, 2)
})

it('rejects stale confirmation bindings even when the old record is retained', () => {
  const value = graph([node('a')])
  const confirmed = core.confirmExecution(value, selection({ selected_node_ids: ['a'] }), 'global').selection
  assert.equal(core.validateExecutionConfirmation({ ...value, version: 2 }, confirmed, 'global'), false)
  assert.equal(core.validateExecutionConfirmation(value, { ...confirmed, version: 2 }, 'global'), false)
})

it('bumps graph version for semantic and extension changes', () => {
  const value = graph([node('a')])
  const title = core.applyTaskGraphUpdate(value, { ...value, title: 'Changed' }, selection())
  const extension = core.applyTaskGraphUpdate(value, { ...value, extensions: { instructions: 'Do work' } }, selection())
  assert.equal(title.task_graph.version, 2)
  assert.equal(extension.task_graph.version, 2)
})

it('keeps confirmation on presentation-only updates', () => {
  const value = graph([node('a')])
  const confirmed = core.confirmExecution(value, selection({ selected_node_ids: ['a'] }), 'global').selection
  const updated = core.applyTaskGraphUpdate(value, { ...value, presentation: { color: 'blue' } }, confirmed)
  assert.ok(updated.selection.execution_confirmation.global)
})

it('validates the Protocol conditional-path example end to end', () => {
  const result = core.validateTaskGraphDocument(fixture)
  assert.equal(result.valid, true, JSON.stringify(result.issues))
  const eligibility = core.getExecutionEligibility(fixture.task_graph, fixture.selection)
  assert.equal(eligibility.globally_executable, true)
  assert.deepEqual(new Set(fixture.selection.inferred_node_ids), new Set(['prepare', 'deploy-cloud']))
})

it('accepts valid recommendation references without treating them as user choices', () => {
  const value = graph([node('a'), node('b'), node('target', [orExpression()])], {
    recommendations: [{
      id: 'route-a',
      node_ids: ['a', 'target'],
      or_choices: [branchChoice('a')],
    }],
  })
  const document = { protocol_version: '1.0.0', task_graph: value, selection: selection() }
  assert.equal(core.validateTaskGraphDocument(document).valid, true)
  assert.deepEqual(document.selection.selected_node_ids, [])
  assert.deepEqual(document.selection.or_choices, [])
})

it('rejects invalid recommendation node and OR references', () => {
  const value = graph([node('a')], { recommendations: [{ id: 'r', node_ids: ['missing'], or_choices: [branchChoice()] }] })
  const document = { protocol_version: '1.0.0', task_graph: value, selection: selection() }
  const result = core.validateTaskGraphDocument(document)
  assert.ok(result.issues.some(issue => issue.code === 'recommendation.unknown_node'))
  assert.ok(result.issues.some(issue => issue.code === 'recommendation.unknown_or_expression'))
})
