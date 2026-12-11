import { jsonrepair } from 'jsonrepair'
import { createApp } from 'vue'
import TaskGraph from '@/components/TaskGraph.vue'
import '@/assets/main.css'

export interface TaskGraphData {
  task_title: string
  nodes: Array<{
    id: string
    title: string
    desc: string
    type: 'decision' | 'action'
    options?: Array<{ label: string, next_id: string }>
    next_ids?: string[]
  }>
}

export default defineContentScript({
  matches: ['*://://chatgpt.com*', '*://://openai.com*'],
  cssInjectionMode: 'ui',

  async main(ctx) {
    console.log('[TaskGraph Plugin] Activated. Listening for conversations...')

    const processedBlocks = new WeakSet<HTMLElement>()

    const observer = new MutationObserver(() => {
      const codeBlocks = document.querySelectorAll('pre')

      codeBlocks.forEach((preEl) => {
        if (processedBlocks.has(preEl))
          return

        const codeEl = preEl.querySelector('code.language-json')
        if (!codeEl)
          return

        processedBlocks.add(preEl)
        watchCodeBlockUntilComplete(preEl, codeEl as HTMLElement, ctx)
      })
    })

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    })
  },
})

function watchCodeBlockUntilComplete(
  preEl: HTMLElement,
  codeEl: HTMLElement,
  ctx: any,
) {
  let timer: ReturnType<typeof setTimeout>
  let lastText = ''

  const checkAndMount = async () => {
    const rawText = codeEl.innerText.trim()

    if (rawText !== lastText || !rawText.endsWith('}')) {
      lastText = rawText
      timer = setTimeout(checkAndMount, 800)
      return
    }

    try {
      const repaired = jsonrepair(rawText)
      const parsedData: TaskGraphData = JSON.parse(repaired)

      if (!parsedData.task_title || !Array.isArray(parsedData.nodes)) {
        return
      }

      preEl.style.display = 'none'

      const ui = await createShadowRootUi(ctx, {
        name: 'task-graph-widget',
        position: 'inline',
        anchor: preEl,
        append: 'after',
        onMount: (container) => {
          const app = createApp(TaskGraph, {
            graphData: parsedData,
            onToggleRaw: () => {
              preEl.style.display = preEl.style.display === 'none' ? 'block' : 'none'
            },
          })
          app.mount(container)
          return app
        },
        onRemove: (app) => {
          app?.unmount()
        },
      })

      ui.mount()
    }
    catch (err) {
      timer = setTimeout(checkAndMount, 1000)
    }
  }

  timer = setTimeout(checkAndMount, 800)
}
