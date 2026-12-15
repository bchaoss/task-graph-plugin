import type { TaskGraphDocument } from '../../../protocol/src'
import { VueFlowProvider } from '@vue-flow/core'
import { createApp, defineComponent, h, ref } from 'vue'
import { PROTOCOL_VERSION } from '../../../protocol/src'
import TaskGraphRenderer from '../../src/components/TaskGraph.vue'
import '../../src/main.css'

function createDocument(): TaskGraphDocument {
  return {
    protocol_version: PROTOCOL_VERSION,
    task_graph: {
      id: 'renderer-playground',
      version: 1,
      title: 'Prepare a project for release',
      description: 'A small graph used to exercise the Renderer in a real browser.',
      nodes: [
        {
          id: 'prepare',
          title: 'Prepare the application',
          description: 'Install dependencies and create a production build.',
        },
      ],
    },
    selection: {
      task_graph_id: 'renderer-playground',
      version: 1,
      selected_node_ids: [],
      inferred_node_ids: [],
      or_choices: [],
    },
  }
}

const Playground = defineComponent({
  setup() {
    const document = ref(createDocument())
    const confirmation = ref('No selection confirmed')

    return () => h('main', { class: 'playground' }, [
      h('h1', 'Renderer E2E playground'),
      h(VueFlowProvider, null, {
        default: () => h(TaskGraphRenderer, {
          'document': document.value,
          'onUpdate:document': (nextDocument: TaskGraphDocument) => {
            document.value = nextDocument
          },
          'onSelectionConfirm': (selection: TaskGraphDocument['selection']) => {
            confirmation.value = `${selection.selected_node_ids.length} selected`
          },
        }),
      }),
      h('output', { 'data-testid': 'confirmation-status' }, confirmation.value),
    ])
  },
})

createApp(Playground).mount('#app')
