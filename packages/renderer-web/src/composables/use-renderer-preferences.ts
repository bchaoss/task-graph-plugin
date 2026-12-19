import { ref, watch } from 'vue'

const descriptionsStorageKey = 'task-graph-renderer:show-descriptions:v1'

function readDescriptionPreference(): boolean {
  try {
    return localStorage.getItem(descriptionsStorageKey) === 'true'
  }
  catch {
    return false
  }
}

export function useRendererPreferences() {
  const showDescriptions = ref(readDescriptionPreference())

  watch(showDescriptions, (value) => {
    try {
      localStorage.setItem(descriptionsStorageKey, String(value))
    }
    catch {

    }
  })

  return { showDescriptions }
}
