import type { TaskGraphDocument } from '../../protocol/src'
import { mount } from '@vue/test-utils'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h } from 'vue'
import TaskGraphRenderer from '../src/components/TaskGraph.vue'

vi.mock('@xyflow/vue', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@xyflow/vue')>()

  return {
    ...actual,
    useVueFlow: () => ({ fitView: vi.fn() }),
  }
})

const ButtonStub = defineComponent({
  setup(_, { slots }) {
    return () => h('button', slots.default?.())
  },
})

function makeDocument(): TaskGraphDocument {
  return {
    protocol_version: '1.0.0',
    task_graph: {
      id: 'deployment',
      version: 1,
      title: 'Deploy an application',
      description: 'Prepare and deploy the application.',
      nodes: [
        {
          id: 'prepare',
          title: 'Prepare the application',
          description: 'Install dependencies and build the application.',
        },
      ],
    },
    selection: {
      task_graph_id: 'deployment',
      version: 1,
      selected_node_ids: ['prepare'],
      inferred_node_ids: [],
      or_choices: [],
    },
  }
}

function mountRenderer(document = makeDocument(), readonly = false) {
  return mount(TaskGraphRenderer, {
    props: { document, readonly },
    global: {
      stubs: {
        Button: ButtonStub,
        Controls: true,
        VueFlow: true,
        Menu: true,
        MenuContent: true,
        MenuContextTrigger: true,
        MenuItem: true,
        Dialog: true,
        DialogBackdrop: true,
        DialogClose: true,
        DialogContent: true,
        DialogDescription: true,
        DialogTitle: true,
        Checkbox: true,
        CheckboxGroup: true,
        CheckboxIndicator: true,
        Switch: true,
        SwitchThumb: true,
        Tooltip: true,
        TooltipContent: true,
        TooltipTrigger: true,
      },
    },
  })
}

afterEach(() => {
  localStorage.clear()
})

describe('taskGraphRenderer', () => {
  it('renders the graph title and description', () => {
    const wrapper = mountRenderer()

    expect(wrapper.text()).toContain('Deploy an application')
    expect(wrapper.text()).toContain('Prepare and deploy the application.')
  })

  it('emits the current selection when the user confirms it', async () => {
    const document = makeDocument()
    const wrapper = mountRenderer(document)

    await wrapper.get('button').trigger('click')

    expect(wrapper.emitted('selectionConfirm')).toEqual([[document.selection]])
  })

  it('does not show the confirmation action in readonly mode', () => {
    const wrapper = mountRenderer(makeDocument(), true)

    expect(wrapper.text()).not.toContain('Confirm selection')
  })

  it('shows a validation error when the graph has no nodes', () => {
    const document = makeDocument()
    document.task_graph.nodes = []
    document.selection.selected_node_ids = []

    const wrapper = mountRenderer(document)
    const alert = wrapper.get('[role="alert"]')

    expect(alert.text()).toContain('This task graph cannot be displayed.')
    expect(alert.text()).toContain('A Task Graph must contain at least one node.')
  })

  it('shows a validation error for an invalid document', () => {
    const document = makeDocument()
    document.selection.task_graph_id = 'another-graph'

    const wrapper = mountRenderer(document)

    expect(wrapper.get('[role="alert"]').text()).toContain('This task graph cannot be displayed.')
  })
})
