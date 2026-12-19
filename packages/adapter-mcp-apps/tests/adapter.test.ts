import type { TaskGraphDocument } from '../../protocol/src'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'

const appInstances = vi.hoisted(() => [] as Array<{
  connect: ReturnType<typeof vi.fn>
  updateModelContext: ReturnType<typeof vi.fn>
  sendMessage: ReturnType<typeof vi.fn>
  emit: (event: string, payload: unknown) => void
}>)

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
        h('output', { 'data-testid': 'selected-node-ids' }, props.document.selection.selected_node_ids.join(',')),
        h('button', {
          'data-testid': 'selection-change',
          'onClick': () => emit('selectionChange', {
            ...props.document.selection,
            selected_node_ids: ['prepare'],
          }),
        }, 'Change selection'),
        h('button', {
          'data-testid': 'selection-confirm',
          'onClick': () => emit('selectionConfirm', props.document.selection),
        }, 'Confirm selection'),
        h('button', {
          'data-testid': 'expand-node',
          'onClick': () => emit('nodeExpand', { node_id: 'prepare' }),
        }, 'Expand node'),
      ])
    },
  }),
}))

const fixture: TaskGraphDocument = {
  protocol_version: '1.0.0',
  task_graph: {
    id: 'deployment',
    version: 1,
    title: 'Deploy an application',
    nodes: [{
      id: 'prepare',
      title: 'Prepare the application',
      description: 'Prepare the application for deployment.',
    }],
  },
  selection: {
    task_graph_id: 'deployment',
    version: 1,
    selected_node_ids: [],
    inferred_node_ids: [],
    or_choices: [],
  },
}

describe('mCP Apps Adapter', () => {
  beforeEach(() => {
    document.body.innerHTML = '<div id="app"></div>'
    appInstances.length = 0
    vi.resetModules()
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  async function mountAdapter() {
    await import('../src/main')
    await nextTick()
    return appInstances.at(-1)!
  }

  it('connects to the MCP Apps host and shows its waiting state', async () => {
    const app = await mountAdapter()

    expect(app.connect).toHaveBeenCalledOnce()
    expect(document.body.textContent).toContain('Waiting for a Task Graph document from the host.')
  })

  it('renders a TaskGraphDocument received in structuredContent', async () => {
    const app = await mountAdapter()
    app.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()

    expect(document.body.textContent).toContain('Deploy an application')
    expect(document.querySelector('[data-testid="renderer"]')).not.toBeNull()
  })

  it('shows tool errors returned by the host', async () => {
    const app = await mountAdapter()
    app.emit('toolresult', {
      isError: true,
      content: [{ type: 'text', text: 'The requested graph is invalid.' }],
    })
    await nextTick()

    expect(document.body.textContent).toContain('The requested graph is invalid.')
  })

  it('keeps selection changes local until confirmed', async () => {
    const app = await mountAdapter()
    app.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="selection-change"]')?.click()
    await nextTick()

    expect(document.querySelector('[data-testid="selected-node-ids"]')?.textContent).toBe('prepare')
    expect(app.updateModelContext).not.toHaveBeenCalled()
    expect(app.sendMessage).not.toHaveBeenCalled()
  })

  it('sends the selected path to the host when selection is confirmed', async () => {
    const app = await mountAdapter()
    app.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="selection-change"]')?.click()
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="selection-confirm"]')?.click()
    await nextTick()

    expect(app.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      role: 'user',
      content: [expect.objectContaining({
        text: expect.stringContaining('"selected_nodes":[{"id":"prepare","title":"Prepare the application"}]'),
      })],
    }))
  })

  it('forwards node expansion requests to the host as a user message', async () => {
    const app = await mountAdapter()
    app.emit('toolresult', {
      isError: false,
      structuredContent: { document: fixture },
    })
    await nextTick()
    document.querySelector<HTMLButtonElement>('[data-testid="expand-node"]')?.click()
    await nextTick()

    expect(app.sendMessage).toHaveBeenCalledWith(expect.objectContaining({
      role: 'user',
      content: [expect.objectContaining({ text: expect.stringContaining('Prepare the application') })],
    }))
  })
})
