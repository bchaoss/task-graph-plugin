import type { TaskGraphDocument } from '../../protocol/src'
import { App } from '@modelcontextprotocol/ext-apps'
import { VueFlowProvider } from '@xyflow/vue'
import { createApp, defineComponent, h, ref } from 'vue'
import { TaskGraphRenderer } from '../../renderer-web/src'
import '../../renderer-web/src/main.css'

const app = new App({
  name: 'Task Graph',
  version: '1.0.0',
  description: 'Interactive renderer for Task Graph Protocol documents.',
})

function readDocument(value: unknown): TaskGraphDocument | null {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    return null
  const document = (value as { document?: unknown }).document
  if (!document || typeof document !== 'object' || Array.isArray(document))
    return null
  return document as TaskGraphDocument
}

const Root = defineComponent({
  setup() {
    const document = ref<TaskGraphDocument | null>(null)
    const status = ref('Waiting for a Task Graph document from the host.')
    const busy = ref(false)

    app.addEventListener('toolresult', (result) => {
      if (result.isError) {
        status.value = result.content?.map(item => item.type === 'text' ? item.text : '').join('\n') || 'The MCP tool call failed.'
        return
      }
      const next = readDocument(result.structuredContent)
      if (next) {
        document.value = next
        status.value = ''
      }
      else if (!document.value) {
        status.value = 'The host did not provide a valid TaskGraphDocument in structuredContent.'
      }
    })

    async function sendSelection(selection: TaskGraphDocument['selection']) {
      if (!document.value || busy.value)
        return
      const selectedNodes = selection.selected_node_ids.map((id) => {
        const node = document.value?.task_graph.nodes.find(item => item.id === id)
        return node ? { id, title: node.title } : { id }
      })

      busy.value = true
      try {
        await app.sendMessage({
          role: 'user',
          content: [{
            type: 'text',
            text: [
              'The user confirmed this Task Graph selection. Treat it as the current selected path:',
              JSON.stringify({
                selected_nodes: selectedNodes,
                inferred_node_ids: selection.inferred_node_ids,
                or_choices: selection.or_choices,
              }),
              'Use this selection as context for the next response. This is not authorization to execute tasks.',
            ].join('\n'),
          }],
        })
        status.value = ''
      }
      catch (error) {
        status.value = error instanceof Error ? error.message : String(error)
      }
      finally {
        busy.value = false
      }
    }

    async function requestNodeAction(action: 'expand' | 'reference', nodeId: string) {
      if (!document.value || busy.value)
        return
      const node = document.value.task_graph.nodes.find(item => item.id === nodeId)
      if (!node)
        return
      busy.value = true
      try {
        await app.sendMessage({
          role: 'user',
          content: [{
            type: 'text',
            text: action === 'expand'
              ? `Expand the Task Graph node "${node.title}" (node_id: ${nodeId}) into more detailed steps. Preserve the existing Task Graph and return an updated TaskGraphDocument.`
              : `The user referenced the Task Graph node "${node.title}" (node_id: ${nodeId}). Use this node as context for the next response.`,
          }],
        })
      }
      catch (error) {
        status.value = error instanceof Error ? error.message : String(error)
      }
      finally {
        busy.value = false
      }
    }

    return () => h('main', { class: 'adapter-root' }, [
      document.value
        ? h(VueFlowProvider, null, {
            default: () => h(TaskGraphRenderer, {
              'document': document.value!,
              'onUpdate:document': (next: TaskGraphDocument) => {
                document.value = next
              },
              'onSelectionChange': (selection: TaskGraphDocument['selection']) => {
                if (document.value)
                  document.value = { ...document.value, selection }
              },
              'onSelectionConfirm': (selection: TaskGraphDocument['selection']) => {
                void sendSelection(selection)
              },
              'onNodeExpand': ({ node_id }: { node_id: string }) => void requestNodeAction('expand', node_id),
              'onNodeReference': ({ node_id }: { node_id: string }) => void requestNodeAction('reference', node_id),
            }),
          })
        : h('p', { role: 'status', class: 'adapter-status' }, status.value),
      status.value && document.value
        ? h('p', { role: 'status', class: 'adapter-error' }, status.value)
        : null,
    ])
  },
})

createApp(Root).mount('#app')

app.connect().catch((error) => {
  const message = error instanceof Error ? error.message : String(error)
  const root = document.getElementById('app')
  if (root)
    root.textContent = `Unable to connect to the MCP Apps host: ${message}`
})
