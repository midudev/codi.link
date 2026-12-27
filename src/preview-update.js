import { $ } from './utils/dom.js'
import { getHistoryState } from './history-store.js'
import { encodedPath, getEncodedString } from './utils/url.js'
import { syncPath } from './url-sync.js'
import { getEditorValues, isEmptyCode } from './utils/code.js'
import { BUTTON_ACTIONS } from './constants/button-actions.js'
import debounce from './utils/debounce.js'
import { getState } from './state.js'

export function createPreviewUpdater ({ editors, iframe }) {
  const emptyPreview = $('#empty-preview')
  const download = $(`button[data-action='${BUTTON_ACTIONS.downloadUserCode}']`)
  const copy = $(`button[data-action='${BUTTON_ACTIONS.copyToClipboard}']`)
  const open = $(`button[data-action='${BUTTON_ACTIONS.openIframeTab}']`)
  const errorBanner = $('#preview-error')
  $('.preview-error-close', errorBanner).addEventListener('click', () => {
    errorBanner.hidden = true
  })
  let renderer
  let revision = 0

  // History and sharing use the same Base64 data, so encode each change only once.
  function persist (values, syncUrl) {
    const { history, updateHistoryItem } = getHistoryState()
    const save = getState().saveLocalstorage && (history.current || !isEmptyCode(values))
    if (!save && !syncUrl) return

    const value = getEncodedString(values)
    if (save) updateHistoryItem({ value })
    if (syncUrl) syncPath(encodedPath(value))
  }

  // Read live values in case the project changed during the debounce window.
  const debouncedPersist = debounce(() => persist(getEditorValues(editors), getState().urlSync), 1000)

  window.addEventListener('pagehide', () => {
    debouncedPersist.cancel()
    if (!getState().saveLocalstorage) return
    const values = getEditorValues(editors)
    if (revision || !isEmptyCode(values)) persist(values, false)
  })

  return async function update ({ notReload, restored } = {}) {
    const values = getEditorValues(editors)
    const hasContent = Boolean(values.html || values.css || values.js)
    emptyPreview.hidden = hasContent
    download.disabled = copy.disabled = !hasContent
    if (!hasContent) open.disabled = true
    const { saveLocalstorage, urlSync } = getState()
    if (!restored && (hasContent || revision) && (saveLocalstorage || urlSync)) debouncedPersist()
    if (!hasContent && !renderer) {
      errorBanner.hidden = true
      return
    }

    // Keep saving and sharing independent of the lazy preview and its console.
    const current = ++revision
    renderer ??= import('./preview-renderer.js').then(({ createPreviewRenderer }) =>
      createPreviewRenderer(iframe, open)
    )
    let render
    try {
      render = await renderer
    } catch (error) {
      if (revision !== current) return
      renderer = null
      errorBanner.hidden = false
      console.error(error)
      return
    }
    if (revision !== current) return
    errorBanner.hidden = true
    render(values, notReload)
    open.disabled = !hasContent
  }
}
