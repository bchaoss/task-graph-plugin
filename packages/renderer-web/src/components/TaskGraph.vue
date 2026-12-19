<script setup lang="ts">
import type { OrChoice, Selection, TaskGraphDocument } from '../../../protocol/src'
import type { TaskGraphRendererProps } from '../types'
import type { GraphNodeData } from '../utils/graph-view'
import { Button } from '@ui-sdk/vue/button'
import { Checkbox, CheckboxGroup, CheckboxIndicator } from '@ui-sdk/vue/checkbox'
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from '@ui-sdk/vue/dialog'
import {
  Menu,
  MenuContent,
  MenuContextTrigger,
  MenuItem,
} from '@ui-sdk/vue/menu'
import { Switch, SwitchThumb } from '@ui-sdk/vue/switch'
import { Tooltip, TooltipContent, TooltipTrigger } from '@ui-sdk/vue/tooltip'
import { Controls, Handle, Position, useVueFlow, VueFlow } from '@xyflow/vue'
import { computed, ref, watch } from 'vue'
import { updateSelection, validateTaskGraphDocument } from '../../../graph-core/src'
import { useRendererPreferences } from '../composables/use-renderer-preferences'
import validateShape from '../generated/validate-task-graph-document.js'
import {
  buildGraphElements,
  getBranchChoicesForNode,
  getSiblingNodeIds,
} from '../utils/graph-view'

const props = withDefaults(defineProps<TaskGraphRendererProps>(), {
  readonly: false,
  class: '',
})

const emit = defineEmits<{
  'update:document': [document: TaskGraphDocument]
  'selectionChange': [selection: Selection]
  'selectionConfirm': [selection: Selection]
  'nodeExpand': [payload: { node_id: string }]
  'nodeReference': [payload: { node_id: string }]
}>()

const { showDescriptions } = useRendererPreferences()
const { fitView } = useVueFlow()
const compareOpen = ref(false)
const compareNodeId = ref<string | null>(null)
const compareSelection = ref<string[]>([])

const graph = computed(() => props.document.task_graph)
const selection = computed(() => props.document.selection)
const schemaValid = computed(() => validateShape(props.document))
const semanticValidation = computed(() => schemaValid.value
  ? validateTaskGraphDocument(props.document)
  : {
      valid: false,
      issues: (validateShape.errors ?? []).map(error => ({
        code: 'protocol.invalid_document',
        message: `${error.instancePath || '/'} ${error.message || 'is invalid'}`,
        path: error.instancePath || '/',
      })),
    })
const documentValid = computed(() => schemaValid.value && semanticValidation.value.valid)
const validationIssues = computed(() => semanticValidation.value.issues)
const graphElements = computed(() => documentValid.value
  ? buildGraphElements(
      graph.value,
      showDescriptions.value,
      selection.value.selected_node_ids,
      selection.value.inferred_node_ids,
    )
  : { nodes: [], edges: [] })
const siblingNodes = computed(() => compareNodeId.value
  ? getSiblingNodeIds(graph.value, compareNodeId.value)
      .map(id => graph.value.nodes.find(node => node.id === id))
      .filter((node): node is NonNullable<typeof node> => Boolean(node))
  : [])
const currentCompareNode = computed(() => graph.value.nodes.find(node => node.id === compareNodeId.value))

function fitGraph() {
  if (graph.value.nodes.length)
    fitView({ padding: '8%' })
}

watch(() => [props.document.task_graph.id, props.document.task_graph.version] as const, () => {
  compareOpen.value = false
  compareNodeId.value = null
  fitGraph()
})

watch(showDescriptions, fitGraph)

function commitSelection(next: Selection) {
  const document = { ...props.document, selection: next }
  emit('update:document', document)
  emit('selectionChange', next)
}

function applySelection(selectedNodeIds: string[], orChoices: OrChoice[]) {
  try {
    commitSelection(updateSelection(graph.value, selection.value, {
      selected_node_ids: selectedNodeIds,
      or_choices: orChoices,
    }))
  }
  catch {

  }
}

function toggleNode(nodeId: string) {
  if (props.readonly || !documentValid.value)
    return

  const selected = new Set(selection.value.selected_node_ids)
  const nextSelected = selected.has(nodeId)
    ? [...selected].filter(id => id !== nodeId)
    : [...selected, nodeId]
  let nextChoices = [...selection.value.or_choices]
  const branchChoices = getBranchChoicesForNode(graph.value, nodeId)

  if (selected.has(nodeId)) {
    const remainingChoices = nextSelected.flatMap(id => getBranchChoicesForNode(graph.value, id))
    nextChoices = nextChoices.filter(choice => remainingChoices.some(item =>
      item.task_node_id === choice.task_node_id
      && item.expression_id === choice.expression_id
      && item.branch_id === choice.branch_id,
    ))
  }
  else {
    for (const choice of branchChoices) {
      nextChoices = nextChoices.filter(item =>
        item.task_node_id !== choice.task_node_id || item.expression_id !== choice.expression_id,
      )
      nextChoices.push(choice)
    }
  }

  applySelection(nextSelected, nextChoices)
}

function selectEdgeEndpoints(edge: { source: string, target: string }) {
  if (props.readonly || !documentValid.value)
    return

  const nextSelected = [...new Set([
    ...selection.value.selected_node_ids,
    edge.source,
    edge.target,
  ])]
  const choices = nextSelected.flatMap(id => getBranchChoicesForNode(graph.value, id))
  const uniqueChoices = choices.filter((choice, index) => choices.findIndex(item =>
    item.task_node_id === choice.task_node_id && item.expression_id === choice.expression_id,
  ) === index)

  applySelection(nextSelected, uniqueChoices)
}

function confirmSelection() {
  emit('selectionConfirm', selection.value)
}

function openComparison(nodeId: string) {
  compareNodeId.value = nodeId
  const siblings = getSiblingNodeIds(graph.value, nodeId)
  compareSelection.value = [...new Set([
    ...selection.value.selected_node_ids.filter(id => siblings.includes(id)),
    nodeId,
  ])]
  compareOpen.value = true
}

function updateComparisonSelection(nextIds: string[]) {
  if (props.readonly)
    return

  compareSelection.value = nextIds
  const siblings = getSiblingNodeIds(graph.value, compareNodeId.value ?? '')
  const siblingSet = new Set(siblings)
  const retained = selection.value.selected_node_ids.filter(id => !siblingSet.has(id))
  const nextSelected = [...retained, ...nextIds]
  const choices = nextSelected.flatMap(id => getBranchChoicesForNode(graph.value, id))
  const uniqueChoices = choices.filter((choice, index) => choices.findIndex(item =>
    item.task_node_id === choice.task_node_id && item.expression_id === choice.expression_id,
  ) === index)
  applySelection(nextSelected, uniqueChoices)
}

function handleNodeAction(action: string, nodeId: string) {
  if (action === 'compare')
    openComparison(nodeId)
  if (action === 'expand')
    emit('nodeExpand', { node_id: nodeId })
  if (action === 'reference')
    emit('nodeReference', { node_id: nodeId })
}

function nodeClass(data: { selected: boolean, inferred: boolean, recommended: boolean }) {
  return {
    'is-selected': data.selected,
    'is-inferred': data.inferred,
    'is-recommended': data.recommended,
  }
}

function nodeCountLabel() {
  const count = graph.value.nodes.length
  return `${count} ${count === 1 ? 'step' : 'steps'}`
}
</script>

<template>
  <section class="task-graph-renderer" :class="props.class">
    <template v-if="documentValid">
      <header class="tg-toolbar">
        <div class="tg-heading">
          <h2>{{ graph.title }}</h2>
          <p v-if="graph.description">
            {{ graph.description }}
          </p>
          <span class="tg-count">{{ nodeCountLabel() }}</span>
        </div>
        <div class="tg-toolbar-actions">
          <label class="tg-description-toggle">
            <span>Descriptions</span>
            <Switch v-model:checked="showDescriptions" aria-label="Show all descriptions">
              <SwitchThumb />
            </Switch>
          </label>
          <Button
            v-if="!readonly"
            class="tg-confirm-button"
            :disabled="selection.selected_node_ids.length === 0"
            @click="confirmSelection"
          >
            Confirm selection
            <span v-if="selection.selected_node_ids.length" class="tg-confirm-count">
              {{ selection.selected_node_ids.length }}
            </span>
          </Button>
        </div>
      </header>

      <div v-if="graph.nodes.length" class="tg-legend" aria-label="Graph legend">
        <span><i class="tg-legend-dot is-selected" /> Selected</span>
        <span><i class="tg-legend-dot is-inferred" /> Required</span>
        <span><i class="tg-legend-dot is-recommended" /> Recommended</span>
      </div>

      <div v-if="graph.nodes.length" class="tg-canvas">
        <VueFlow
          :nodes="graphElements.nodes"
          :edges="graphElements.edges"
          :nodes-draggable="false"
          :nodes-connectable="false"
          :elements-selectable="false"
          :fit-view="true"
          :fit-view-options="{ padding: '8%' }"
          :min-zoom="0.25"
          :max-zoom="1.8"
          @edge-click="({ edge }) => selectEdgeEndpoints(edge)"
        >
          <Controls position="bottom-right" />

          <template #node-default="{ data }: { data: GraphNodeData }">
            <Handle
              type="target"
              :position="Position.Top"
              :connectable="false"
              :style="{ opacity: 0 }"
            />
            <Menu @action="(action: string) => handleNodeAction(action, data.id)">
              <MenuContextTrigger
                class="tg-node-context"
                tabindex="0"
                role="button"
                :aria-pressed="data.selected"
                :aria-label="`${data.title}, open step actions`"
                :payload="data.id"
                @keydown.enter.prevent="toggleNode(data.id)"
                @keydown.space.prevent="toggleNode(data.id)"
              >
                <article
                  class="tg-node"
                  :class="nodeClass(data)"
                  @click.stop="toggleNode(data.id)"
                >
                  <div class="tg-node-topline">
                    <span v-if="data.type" class="tg-node-type">{{ data.type }}</span>
                    <span v-if="data.recommended" class="tg-recommended-label">Recommended</span>
                    <span v-if="data.selected" class="tg-state-label">Selected</span>
                    <span v-else-if="data.inferred" class="tg-state-label">Required</span>
                  </div>
                  <Tooltip :disabled="showDescriptions">
                    <TooltipTrigger>
                      <template #render="{ props: triggerProps }">
                        <span v-bind="triggerProps" class="tg-node-title">{{ data.title }}</span>
                      </template>
                    </TooltipTrigger>
                    <TooltipContent side="right" :collision-padding="16">
                      {{ data.description }}
                    </TooltipContent>
                  </Tooltip>
                  <p v-if="showDescriptions" class="tg-node-description">
                    {{ data.description }}
                  </p>
                  <p v-if="data.recommendationTitles.length" class="tg-node-recommendation">
                    {{ data.recommendationTitles[0] }}
                  </p>
                </article>
              </MenuContextTrigger>
              <MenuContent>
                <MenuItem value="compare">
                  Compare related steps
                </MenuItem>
                <MenuItem value="expand">
                  Break down this step
                </MenuItem>
                <MenuItem value="reference">
                  Reference this step
                </MenuItem>
              </MenuContent>
            </Menu>
            <Handle
              type="source"
              :position="Position.Bottom"
              :connectable="false"
              :style="{ opacity: 0 }"
            />
          </template>
        </VueFlow>
      </div>
      <div v-else class="tg-empty">
        <strong>No steps to display</strong>
        <span>This task graph does not contain any nodes.</span>
      </div>

      <footer class="tg-footer">
        <span>{{ selection.selected_node_ids.length }} selected</span>
        <span v-if="selection.inferred_node_ids.length">
          {{ selection.inferred_node_ids.length }} required by dependencies
        </span>
        <span class="tg-footer-hint">Select steps, then confirm to send your path.</span>
      </footer>
    </template>

    <div v-else class="tg-error" role="alert">
      <strong>This task graph cannot be displayed.</strong>
      <p>The document does not match the Task Graph Protocol or contains invalid dependencies.</p>
      <details>
        <summary>View validation details</summary>
        <ul>
          <li v-for="(issue, index) in validationIssues" :key="`${issue.code}-${index}`">
            <code>{{ issue.path }}</code> — {{ issue.message }}
          </li>
        </ul>
      </details>
    </div>

    <Dialog v-model:open="compareOpen">
      <DialogBackdrop />
      <DialogContent class="tg-compare-dialog">
        <div class="tg-dialog-heading">
          <div>
            <DialogTitle>Compare related steps</DialogTitle>
            <DialogDescription>
              Choose which alternatives to keep in your selected path.
            </DialogDescription>
          </div>
          <DialogClose class="tg-close-button" aria-label="Close comparison">
            ×
          </DialogClose>
        </div>

        <div v-if="currentCompareNode" class="tg-compare-context">
          Comparing alternatives related to <strong>{{ currentCompareNode.title }}</strong>
        </div>

        <p v-if="siblingNodes.length < 2" class="tg-empty-compare">
          No other related steps at this level.
        </p>
        <CheckboxGroup
          v-else
          v-model:value="compareSelection"
          class="tg-compare-options"
          aria-label="Steps to keep selected"
          @value-change="updateComparisonSelection"
        >
          <label
            v-for="node in siblingNodes"
            :key="node.id"
            class="tg-compare-option"
          >
            <Checkbox :value="node.id" :disabled="readonly">
              <CheckboxIndicator>✓</CheckboxIndicator>
            </Checkbox>
            <span>
              <strong>{{ node.title }}</strong>
              <small>{{ node.description }}</small>
            </span>
          </label>
        </CheckboxGroup>

        <div class="tg-dialog-footer">
          <span>{{ compareSelection.length }} kept</span>
          <DialogClose class="tg-confirm-button">
            Done
          </DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  </section>
</template>
