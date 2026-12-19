import type { Edge, Node } from '@xyflow/vue'
import type { OrChoice, TaskGraph, TaskNode } from '../../../protocol/src'
import dagre from '@dagrejs/dagre'
import { MarkerType, Position } from '@xyflow/vue'
import { deriveEdges } from '../../../graph-core/src'

export interface GraphNodeData extends TaskNode, Record<string, unknown> {
  selected: boolean
  inferred: boolean
  recommended: boolean
  recommendationTitles: string[]
}

export interface GraphElements {
  nodes: Node<GraphNodeData>[]
  edges: Edge[]
}

function collectNodeReferences(expressions: TaskNode['requires'], result = new Set<string>()): Set<string> {
  for (const expression of expressions ?? []) {
    if ('node_id' in expression) {
      result.add(expression.node_id)
      continue
    }
    for (const branch of expression.any_of)
      collectNodeReferences(branch.requires, result)
  }
  return result
}

export function getSiblingNodeIds(graph: TaskGraph, nodeId: string): string[] {
  const peers = new Set<string>()

  function visit(expressions: TaskNode['requires']): void {
    for (const expression of expressions ?? []) {
      if ('node_id' in expression)
        continue

      const branchNodeIds = expression.any_of.map((branch) => {
        const requirements = branch.requires ?? []
        return requirements.length === 1 && 'node_id' in requirements[0]
          ? requirements[0].node_id
          : null
      })
      if (branchNodeIds.includes(nodeId)) {
        for (const id of branchNodeIds) {
          if (id)
            peers.add(id)
        }
      }

      for (const branch of expression.any_of)
        visit(branch.requires)
    }
  }

  for (const node of graph.nodes)
    visit(node.requires)

  if (peers.size > 1)
    return graph.nodes.filter(node => peers.has(node.id)).map(node => node.id)

  const predecessors = new Map(graph.nodes.map(node => [node.id, [] as string[]]))
  for (const edge of deriveEdges(graph))
    predecessors.get(edge.target)?.push(edge.source)

  const targetParents = new Set(predecessors.get(nodeId) ?? [])
  return graph.nodes
    .filter((node) => {
      const parents = predecessors.get(node.id) ?? []
      return parents.length === targetParents.size && parents.every(parent => targetParents.has(parent))
    })
    .map(node => node.id)
}

export function getBranchChoicesForNode(graph: TaskGraph, nodeId: string): OrChoice[] {
  const choices: OrChoice[] = []

  function visit(expressions: TaskNode['requires'], ownerId: string): void {
    for (const expression of expressions ?? []) {
      if ('node_id' in expression)
        continue

      for (const branch of expression.any_of) {
        if (collectNodeReferences(branch.requires).has(nodeId)) {
          choices.push({
            task_node_id: ownerId,
            expression_id: expression.expression_id,
            branch_id: branch.branch_id,
          })
        }
        visit(branch.requires, ownerId)
      }
    }
  }

  for (const node of graph.nodes)
    visit(node.requires, node.id)

  return choices.filter((choice, index) =>
    choices.findIndex(item =>
      item.task_node_id === choice.task_node_id
      && item.expression_id === choice.expression_id
      && item.branch_id === choice.branch_id,
    ) === index,
  )
}

export function buildGraphElements(
  graph: TaskGraph,
  showDescriptions: boolean,
  selectedNodeIds: string[],
  inferredNodeIds: string[],
): GraphElements {
  const selected = new Set(selectedNodeIds)
  const inferred = new Set(inferredNodeIds)
  const recommendationByNode = new Map<string, string[]>()

  for (const recommendation of graph.recommendations ?? []) {
    for (const nodeId of recommendation.node_ids) {
      const titles = recommendationByNode.get(nodeId) ?? []
      titles.push(recommendation.title || 'Recommended path')
      recommendationByNode.set(nodeId, titles)
    }
  }

  const layout = new dagre.graphlib.Graph()
  layout.setGraph({ rankdir: 'TB', nodesep: 48, ranksep: 72, marginx: 36, marginy: 36 })
  layout.setDefaultEdgeLabel(() => ({}))

  for (const node of graph.nodes) {
    const descriptionLines = Math.max(1, Math.ceil(node.description.length / 34))
    const height = showDescriptions ? 94 + descriptionLines * 16 : 82
    layout.setNode(node.id, { width: 232, height })
  }

  const derivedEdges = deriveEdges(graph)
  derivedEdges.forEach(edge => layout.setEdge(edge.source, edge.target))
  dagre.layout(layout)

  const nodes = graph.nodes.map((node): Node<GraphNodeData> => {
    const position = layout.node(node.id)
    const recommendationTitles = recommendationByNode.get(node.id) ?? []
    return {
      id: node.id,
      position: { x: position.x - 116, y: position.y - position.height / 2 },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      data: {
        ...node,
        selected: selected.has(node.id),
        inferred: inferred.has(node.id),
        recommended: recommendationTitles.length > 0,
        recommendationTitles,
      },
      style: { width: '232px' },
      class: 'tg-flow-node',
    }
  })

  const edges = derivedEdges.map((edge, index): Edge => {
    const endpointsSelected = selected.has(edge.source) && selected.has(edge.target)
    const stroke = endpointsSelected
      ? '#477db4'
      : edge.branch_ids.length ? '#aab5c3' : '#b8c2ce'

    return {
      id: `dependency-${index}-${edge.source}-${edge.target}`,
      source: edge.source,
      target: edge.target,
      type: 'smoothstep',
      interactionWidth: 20,
      label: edge.branch_ids.length ? 'One of these' : undefined,
      labelStyle: { fill: '#718096', fontSize: '9px', fontWeight: 500 },
      labelBgStyle: { fill: '#f8fafc', fillOpacity: 0.96 },
      labelBgPadding: [5, 3],
      labelBgBorderRadius: 5,
      markerEnd: {
        type: MarkerType.ArrowClosed,
        width: 10,
        height: 10,
        color: stroke,
      },
      style: {
        stroke,
        strokeWidth: endpointsSelected ? 2 : 1.5,
        strokeLinecap: 'round',
      },
      data: { expressionIds: edge.expression_ids },
    }
  })

  return { nodes, edges }
}
