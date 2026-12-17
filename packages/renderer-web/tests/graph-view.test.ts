import type { TaskGraph } from '../../protocol/src'
import { describe, expect, it } from 'vitest'
import { getBranchChoicesForNode, getSiblingNodeIds } from '../src/utils/graph-view'

const graph: TaskGraph = {
  id: 'deployment',
  version: 1,
  title: 'Deploy an application',
  nodes: [
    { id: 'prepare', title: 'Prepare', description: 'Prepare the app.' },
    { id: 'cloud', title: 'Cloud', description: 'Deploy to cloud.', requires: [{ node_id: 'prepare' }] },
    { id: 'self-hosted', title: 'Self-hosted', description: 'Deploy to a server.', requires: [{ node_id: 'prepare' }] },
    {
      id: 'verify',
      title: 'Verify',
      description: 'Verify the deployment.',
      requires: [{
        expression_id: 'deployment-method',
        any_of: [
          { branch_id: 'cloud-route', requires: [{ node_id: 'cloud' }] },
          { branch_id: 'server-route', requires: [{ node_id: 'self-hosted' }] },
        ],
      }],
    },
  ],
}

describe('graph comparison groups', () => {
  it('groups the single-node alternatives of the same OR expression', () => {
    expect(getSiblingNodeIds(graph, 'cloud')).toEqual(['cloud', 'self-hosted'])
  })

  it('groups nodes with the same prerequisite set when no OR alternatives exist', () => {
    expect(getSiblingNodeIds(graph, 'prepare')).toEqual(['prepare'])
  })

  it('derives the OR branch when a branch node is selected', () => {
    expect(getBranchChoicesForNode(graph, 'self-hosted')).toEqual([{
      task_node_id: 'verify',
      expression_id: 'deployment-method',
      branch_id: 'server-route',
    }])
  })

  it('does not treat AND requirements inside one OR branch as alternatives', () => {
    const graphWithAndBranch: TaskGraph = {
      id: 'mixed-branch',
      version: 1,
      title: 'Mixed branch',
      nodes: [
        { id: 'first-root', title: 'First root', description: 'Root A.' },
        { id: 'second-root', title: 'Second root', description: 'Root B.' },
        { id: 'first-step', title: 'First step', description: 'Step A.', requires: [{ node_id: 'first-root' }] },
        { id: 'second-step', title: 'Second step', description: 'Step B.', requires: [{ node_id: 'second-root' }] },
        { id: 'alternative', title: 'Alternative', description: 'Alternative.' },
        {
          id: 'finish',
          title: 'Finish',
          description: 'Finish the task.',
          requires: [{
            expression_id: 'route',
            any_of: [
              {
                branch_id: 'combined',
                requires: [{ node_id: 'first-step' }, { node_id: 'second-step' }],
              },
              { branch_id: 'alternative', requires: [{ node_id: 'alternative' }] },
            ],
          }],
        },
      ],
    }

    expect(getSiblingNodeIds(graphWithAndBranch, 'first-step')).toEqual(['first-step'])
  })
})
