<script setup lang="ts">
import type { Edge, Node } from '@vue-flow/core'
import type { TaskGraphData } from '@/entrypoints/content'
import dagre from '@dagrejs/dagre'
import { Position, useVueFlow, VueFlow } from '@vue-flow/core'
import { ref, watchEffect } from 'vue'

import '@vue-flow/core/dist/style.css'
import '@vue-flow/core/dist/theme-default.css'

const props = defineProps<{
  graphData: TaskGraphData
  onToggleRaw: () => void
}>()

const { fitView } = useVueFlow()
const nodes = shallowRef<Node[]>([])
const edges = shallowRef<Edge[]>([])

const selectedPaths = ref<Record<string, string>>({})

const activeNode = ref<TaskGraphData['nodes'][0] | null>(null)

function buildAndLayoutGraph() {
  const g = new dagre.graphlib.Graph()
  g.setGraph({ rankdir: 'TB', nodesep: 40, ranksep: 60 })
  g.setDefaultEdgeLabel(() => ({}))

  const rawNodes = props.graphData.nodes
  const validNodeIds = new Set(rawNodes.map(n => n.id))
  const tempEdges: Edge[] = []

  rawNodes.forEach((item) => {
    g.setNode(item.id, { width: 200, height: 85 })

    if (item.type === 'decision' && item.options) {
      item.options.forEach((opt, idx) => {
        if (!validNodeIds.has(opt.next_id))
          return
        const isSelected = selectedPaths.value[item.id] === opt.next_id
        const hasMadeChoice = !!selectedPaths.value[item.id]

        tempEdges.push({
          id: `${item.id}-${opt.next_id}-${idx}`,
          source: item.id,
          target: opt.next_id,
          label: opt.label,
          animated: isSelected,
          style: {
            stroke: isSelected ? '#2563eb' : hasMadeChoice ? '#cbd5e1' : '#64748b',
            strokeWidth: isSelected ? 2.5 : 1.5,
          },
          labelStyle: {
            fill: isSelected ? '#1d4ed8' : '#475569',
            fontWeight: isSelected ? 700 : 400,
            fontSize: '11px',
          },
        })
        g.setEdge(item.id, opt.next_id)
      })
    }

    if (item.type === 'action' && item.next_ids) {
      item.next_ids.forEach((nextId, idx) => {
        if (!validNodeIds.has(nextId))
          return
        tempEdges.push({
          id: `${item.id}-${nextId}-${idx}`,
          source: item.id,
          target: nextId,
          style: { stroke: '#64748b', strokeWidth: 1.5 },
        })
        g.setEdge(item.id, nextId)
      })
    }
  })

  dagre.layout(g)

  const layoutNodes: Node[] = rawNodes.map((item): Node => {
    const pos = g.node(item.id)
    return {
      id: item.id,
      position: {
        x: pos.x - 100,
        y: pos.y - 42,
      },
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      data: item,
      style: {
        width: '200px',
        padding: '10px',
        borderRadius: '8px',
        border: item.type === 'decision'
          ? '2px solid #3b82f6'
          : '1px solid #cbd5e1',
        background: item.type === 'decision'
          ? '#eff6ff'
          : '#ffffff',
        fontSize: '12px',
        cursor: 'pointer',
      },
    }
  })

  nodes.value = layoutNodes
  edges.value = tempEdges

  setTimeout(fitView, 50, { padding: 0.15 })
}

watchEffect(() => {
  buildAndLayoutGraph()
})

function selectOption(nodeId: string, nextId: string) {
  selectedPaths.value[nodeId] = nextId
}

function drillDownStep(stepTitle: string) {
  const promptInput = document.querySelector('#prompt-textarea') as HTMLElement
  if (!promptInput) {
    // eslint-disable-next-line no-alert
    alert('ChatGPT input field not found. Please copy the follow-up prompt manually.')
    return
  }

  const followUpText = `Please break down the step "${stepTitle}" into 3-5 more granular sub-steps with dependencies and choices. Follow the exact same strict JSON schema rules (raw JSON block only).`

  promptInput.focus()
  if (promptInput.tagName === 'TEXTAREA') {
    (promptInput as HTMLTextAreaElement).value = followUpText
  }
  else {
    promptInput.innerHTML = `<p>${followUpText}</p>`
  }
  promptInput.dispatchEvent(new Event('input', { bubbles: true }))

  setTimeout(() => {
    const sendBtn = document.querySelector('button[data-testid="send-button"]') as HTMLButtonElement
    if (sendBtn && !sendBtn.disabled) {
      sendBtn.click()
    }
  }, 150)
}
</script>

<template>
  <div class="tg-container">
    <div class="tg-header">
      <div class="tg-title">
        <span>🌲 {{ graphData.task_title }}</span>
        <span class="tg-badge">{{ graphData.nodes.length }} Steps</span>
      </div>
      <button class="tg-btn-ghost" @click="onToggleRaw">
        View Raw JSON
      </button>
    </div>

    <div class="tg-canvas">
      <VueFlow
        v-model:nodes="nodes"
        v-model:edges="edges"
        :fit-view-on-init="true"
        @node-click="({ node }) => (activeNode = node.data)"
      >
        <template #node-default="{ data }">
          <div class="tg-node-card">
            <div class="tg-node-header">
              <span class="tg-node-tag">{{ data.type === 'decision' ? '🔀 Decision' : '⚡ Action' }}</span>
              <button
                class="tg-drill-btn"
                title="Ask AI to break down this step"
                @click.stop="drillDownStep(data.title)"
              >
                🔍 Refine
              </button>
            </div>
            <div class="tg-node-title">
              {{ data.title }}
            </div>
            <div class="tg-node-desc">
              {{ data.desc }}
            </div>

            <div v-if="data.type === 'decision' && data.options" class="tg-options">
              <button
                v-for="opt in data.options"
                :key="opt.next_id"
                class="tg-opt-btn"
                :class="{ active: selectedPaths[data.id] === opt.next_id }"
                @click.stop="selectOption(data.id, opt.next_id)"
              >
                {{ opt.label }}
              </button>
            </div>
          </div>
        </template>
      </VueFlow>
    </div>

    <div class="tg-footer">
      💡 Tip: Click an option inside a blue decision card to highlight the selected path. Click "🔍 Refine" in the top-right corner of a node to ask AI to break it down into smaller sub-steps.
    </div>
  </div>
</template>

<style scoped>
.tg-container {
  border: 1px solid #e2e8f0;
  border-radius: 12px;
  background: #f8fafc;
  margin: 12px 0;
  overflow: hidden;
  font-family: system-ui, -apple-system, sans-serif;
  box-shadow: 0 4px 12px rgb(0 0 0 / 6%);
}

.tg-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 10px 14px;
  background: #fff;
  border-bottom: 1px solid #e2e8f0;
}

.tg-title {
  font-weight: 600;
  font-size: 14px;
  color: #0f172a;
  display: flex;
  align-items: center;
  gap: 8px;
}

.tg-badge {
  font-size: 11px;
  background: #e0f2fe;
  color: #0369a1;
  padding: 2px 6px;
  border-radius: 99px;
}

.tg-btn-ghost {
  font-size: 12px;
  color: #64748b;
  background: transparent;
  border: 1px solid #cbd5e1;
  border-radius: 6px;
  padding: 4px 8px;
  cursor: pointer;
}

.tg-btn-ghost:hover {
  background: #f1f5f9;
}

.tg-canvas {
  width: 100%;
  height: 440px;
  background: #f8fafc;
}

.tg-node-card {
  text-align: left;
  color: #1e293b;
}

.tg-node-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 4px;
}

.tg-node-tag {
  font-size: 10px;
  font-weight: 600;
  color: #475569;
}

.tg-drill-btn {
  font-size: 10px;
  background: #f1f5f9;
  border: 1px solid #cbd5e1;
  border-radius: 4px;
  padding: 1px 5px;
  cursor: pointer;
  color: #334155;
}

.tg-drill-btn:hover {
  background: #e2e8f0;
}

.tg-node-title {
  font-weight: 700;
  font-size: 12px;
  margin-bottom: 3px;
  line-height: 1.3;
}

.tg-node-desc {
  font-size: 10px;
  color: #64748b;
  line-height: 1.3;
}

.tg-options {
  margin-top: 6px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.tg-opt-btn {
  font-size: 10px;
  text-align: left;
  padding: 4px 6px;
  border-radius: 4px;
  border: 1px solid #93c5fd;
  background: #fff;
  color: #1d4ed8;
  cursor: pointer;
  transition: all 0.15s;
}

.tg-opt-btn:hover {
  background: #dbeafe;
}

.tg-opt-btn.active {
  background: #2563eb;
  color: #fff;
  border-color: #2563eb;
  font-weight: 600;
}

.tg-footer {
  padding: 8px 14px;
  font-size: 11px;
  color: #64748b;
  background: #fff;
  border-top: 1px solid #e2e8f0;
}
</style>
