import { getEncodedPath } from './utils/url.js'
import { getEditorValues } from './utils/code.js'
import { homePaths } from './locales.js'
import { getState } from './state.js'

export function syncPath (path) {
  const nextPath = !path || path === '/' ? homePaths[getState().language] : path
  if (window.location.pathname !== nextPath) {
    window.history.replaceState(null, null, nextPath)
    document.querySelector('meta[name="robots"]').content = path && path !== '/'
      ? 'noindex, follow'
      : 'index, follow, max-image-preview:large'
  }
}

export function setUrlSync (enabled, editors) {
  syncPath(enabled ? getEncodedPath(getEditorValues(editors)) : null)
}
