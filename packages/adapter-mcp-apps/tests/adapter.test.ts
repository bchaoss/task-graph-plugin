import type { TaskGraphDocument } from '../../protocol/src'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'

const appInstances = vi.hoisted(() => [] as Array<{
  addEventListener: ReturnType<typeof vi.fn>
  connect: ReturnType<typeof vi.fn>
  updateModelContext: ReturnType<typeof vi.fn>
  sendMessage: ReturnType<typeof vi.fn>
  emit: (event: string, payload: unknown) => void
}>())

vi.mock('@modelcontextprotocol/ext-apps', () => ({
  App: class {
    listeners = new Map<string, (payload: any) => void>()
    addEventListener = vi.fn((event: string, handler: (payload: any) => void) => {
      this.listeners.set(event, handler)
    })
    connect = vi.fn().mockResolvedValue(undefined)
    updateModelContext = vi.fn().mockResolvedValue(undefined)
    sendMessage = vi.fn().mockResolvedValue(undefined)
    constructor() {
      appInstances.push({
        addEventListener: this.addEventListener,
        connect: this.connect,
        updateModelContext: this.updateModelContext,
        sendMessage: this.sendMessage,
        emit: (event, payload) => this.listeners.get(event)?.(payload),
      })
    }
  },
}))

vi.mock('@xyflow/vue', () => ({
  VueFlowProvider: defineComponent({
    setup(_, { slots }) {
      return () => slots.default?.()
    },
  }),
}))

vi.mock('../../renderer-web/src', () => ({
  TaskGraphRenderer: defineComponent({
    props: ['document'],
    emits: ['selectionChange', 'selectionConfirm', 'nodeExpand', 'nodeReference'],
    setup(props, { emit }) {
      return () => h('section', { 'data-testid': 'renderer' }, [
        h('h1', props.document.task_graph.title),
        h('button', {
          'data-testid': 'selection-change',
          onClick: () => emit('selectionChange', {
            ...props.document.selection,
            selected_node_ids: ['prepare'],
          }),
        }, 'Change selection'),
        h('button', {
          'data-testid': 'expand-node',
          onClick: () => emit('nodeExpand', { node_id: 'prepare' }),
        }, 'Expand node'),
      ])
    },
  }),
}))

import '../src/main'

const fixture: TaskGraphDocument = {
  protocol_version: '1.0.0',
  task_graph: {
    id: 'deployment',
    version: 1,
    title: 'Deploy an application',
    nodes: [{ id: 'prepare', title: 'Prepare the application' }],
  },
  selection: {
    task_graph_id: 'deployment',
    version: 1,
    selected_node_ids: [],
    inferred_node_ids: [],
    or_choices: [],
  },
}

describe('MCP Apps Adapter', () => {
  let wrapper: ReturnType<typeof mount>

  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'
    appInstances.length = 0
    vi.resetModules()
  })

  afterEach(() => {
    wrapper?.unmount()
    document.body.innerHTML = ''
  })

  async function mountAdapter() {
    const module = await import('../src/main')
    void module
    await nextTick()
    wrapper = mount(defineComponent({
      setup() {
        return () => h('div')
      },
    }))
  }

  it('connects to the MCP Apps host and shows its waiting state', async () => {
    await mountAdapter()

    expect(appInstances.at(-1)?.connect).toHaveBeenCalledOnce()
    expect(document.body.textContent).toContain('Waiting for a Task Graph document from the host.')
  })

  it('renders a TaskGraphDocument received in structuredContent', async () => {
    await mountAdapter()
    appInstances.at(-1)?.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()

    expect(document.body.textContent).toContain('Deploy an application')
    expect(document.querySelector('[data-testid="renderer"]')).not.toBeNull()
  })

  it('shows tool errors returned by the host', async () => {
    await mountAdapter()
    appInstances.at(-1)?.emit('toolresult', {
      isError: true,
      content: [{ type: 'text', text: 'The requested graph is invalid.' }],
    })
    await nextTick()

    expect(document.body.textContent).toContain('The requested graph is invalid.')
  })

  it('sends selection changes to the host model context', async () => {
    await mountAdapter()
    appInstances.at(-1)?.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="selection-change"]')?.click()
    await nextTick()

    expect(appInstances.at(-1)?.updateModelContext).toHaveBeenCalledWith(expect.objectContaining({
      structuredContent: {
        document: expect.objectContaining({
          selection: expect.objectContaining({ selected_node_ids: ['prepare'] }),
        }),
      },
    }))
  })

  it('forwards node expansion requests to the host as a user message', async () => {
    await mountAdapter()
    appInstances.at(-1)?.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="expand-node"]')?.click()
    await nextTick()

    expect(appInstances.at(-1)?.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      role: 'user',
      content: [expect.objectContaining({ text: expect.stringContaining('Prepare the application') })],
    }))
  })
})
