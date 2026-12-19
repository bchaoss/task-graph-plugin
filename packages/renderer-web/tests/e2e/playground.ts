import type { TaskGraphDocument } from '../../../protocol/src'
import { VueFlowProvider } from '@xyflow/vue'
import { createApp, defineComponent, h, ref } from 'vue'
import { PROTOCOL_VERSION } from '../../../protocol/src'
import TaskGraphRenderer from '../../src/components/TaskGraph.vue'
import graphFixture from './graph.fixture.json'
import '../../src/main.css'

const Playground = defineComponent({
  setup() {
    const document = ref<TaskGraphDocument>({
      protocol_version: PROTOCOL_VERSION,
      task_graph: graphFixture,
      selection: {
        task_graph_id: graphFixture.id,
        version: graphFixture.version,
        selected_node_ids: [],
        inferred_node_ids: [],
        or_choices: [],
      },
    })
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
