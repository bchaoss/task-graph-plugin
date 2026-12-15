import { ref, watch } from 'vue'

const descriptionsStorageKey = 'task-graph-renderer:show-descriptions:v1'

function readDescriptionPreference(): boolean {
  if (typeof localStorage === 'undefined')
    return false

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
      return
    }
  })

  return { showDescriptions }
}
