import { $, $$ } from './utils/dom.js'
import { applyEditorOptions, createEditorHandle, hasEditorSettingsChanged } from './editor.js'
import debounce from './utils/debounce.js'
import { initializeEventsController, eventBus, EVENTS } from './events-controller.js'
import { getState, subscribe } from './state.js'
import setGridLayout from './grid.js'
import setTheme from './theme.js'
import { getHistoryState } from './history-store.js'
import { languageForPath } from './locales.js'
import { decodeCodeFromPath, getEncodedString } from './utils/url.js'
import { getEditorValues, isEmptyCode } from './utils/code.js'
import { getLayoutType, resolveLayoutType } from './utils/layout.js'
import { setUrlSync } from './url-sync.js'
import { createPreviewUpdater } from './preview-update.js'
import { BUTTON_ACTIONS } from './constants/button-actions.js'

import './aside.js'
import './scroll.js'
import './drag-file.js'

if (navigator.userAgent.includes('Electron')) {
  document.documentElement.dataset.shell = 'electron'
}

const { layout: currentLayout, theme, language, saveLocalstorage, lineNumbers, minimap } = getState()
const { history } = getHistoryState()

setGridLayout(currentLayout)
setTheme(theme)
// The build already translated each home. Load dictionaries only on a switch
// or when a saved language differs from the HTML of a shared link.
async function setLanguage (language) {
  if (document.documentElement.dataset.language === language) return
  const { default: translatePage } = await import('./language.js')
  if (getState().language === language) translatePage(language)
}
setLanguage(language)

const iframe = $('#editor-preview iframe')
const $runJavascriptOnChangeCheckbox = $("input[name='runJavascriptOnChange']")
const editorElements = $$('#editor .editor')

const { pathname } = window.location
const home = languageForPath(pathname)
const savedItem = home && saveLocalstorage && history.current
  ? history.items.find(item => item.id === history.current)
  : null
const VALUES = decodeCodeFromPath(savedItem ? '/' + savedItem.value : pathname)
if (!home && saveLocalstorage) {
  getHistoryState().selectSharedProject(pathname)
}

const EDITORS = editorElements.reduce((acc, domElement) => {
  const language = domElement.dataset.language
  acc[language] = createEditorHandle(domElement, {
    language,
    value: VALUES[language]
  })
  return acc
}, {})

if (resolveLayoutType(currentLayout) !== 'tabs') {
  Object.values(EDITORS).forEach(editor => editor.ensureCreated())
} else if (VALUES.html || VALUES.css || VALUES.javascript || lineNumbers || minimap) {
  EDITORS.html.ensureCreated()
}

let previousState = getState()

subscribe(state => {
  if (hasEditorSettingsChanged(previousState, state)) {
    applyEditorOptions(EDITORS, state)
    if (state.lineNumbers || state.minimap) EDITORS.html.ensureCreated()
  }

  if (getLayoutType(previousState.layout) !== getLayoutType(state.layout)) {
    setGridLayout(state.layout)
  }

  if (state.theme !== previousState.theme) {
    setTheme(state.theme)
  }

  if (state.language !== previousState.language) {
    setLanguage(state.language)
  }

  if (state.saveLocalstorage && !previousState.saveLocalstorage) {
    // Code edited while saving was off may belong to a different project.
    const values = getEditorValues(EDITORS)
    const value = getEncodedString(values)
    const { selectSharedProject, updateHistoryItem } = getHistoryState()
    selectSharedProject('/' + value)
    if (!isEmptyCode(values)) updateHistoryItem({ value })
  }

  if (state.urlSync !== previousState.urlSync || state.language !== previousState.language) {
    setUrlSync(state.urlSync, EDITORS)
  }

  previousState = state
})

if (!previousState.urlSync || home) setUrlSync(previousState.urlSync, EDITORS)
if (!home) document.querySelector('meta[name="robots"]').content = 'noindex, follow'

const update = createPreviewUpdater({ editors: EDITORS, iframe })
// CSS can update in place. Keep the longer delay for full document reloads,
// including bursts that start in HTML or JS and finish in CSS.
let previewNeedsReload = false
const debouncedUpdate = debounce(() => {
  const notReload = !previewNeedsReload
  previewNeedsReload = false
  update({ notReload })
}, () => previewNeedsReload ? 400 : 60)

const { html: htmlEditor, css: cssEditor, javascript: jsEditor } = EDITORS

htmlEditor.focus()
Object.values(EDITORS).forEach(editor => {
  editor.onDidChangeModelContent(() => {
    if (editor !== cssEditor) previewNeedsReload = true
    debouncedUpdate()
  })
})

window.addEventListener('codi:editor-mutated', (event) => {
  if (event.detail?.language !== 'css') previewNeedsReload = true
  debouncedUpdate.cancel()
})

window.addEventListener('codi:preview-flush', () => {
  debouncedUpdate.flush()
})

initializeEventsController({ htmlEditor, cssEditor, jsEditor })

update({ restored: Boolean(home) })

$runJavascriptOnChangeCheckbox?.addEventListener('change', ({ target }) => {
  if (target.checked) {
    update()
  }
})

window.addEventListener('keydown', (event) => {
  const hasModifier = event.metaKey || event.ctrlKey

  if (hasModifier && event.key.toLowerCase() === 'p') {
    event.preventDefault()
    const focusedEditor = Object.values(EDITORS).find(editor => editor.hasTextFocus())
    const activeTab = $('#tabs button.active')?.getAttribute('aria-controls')
    if (activeTab === 'editor-preview') $('#tabs [aria-controls="markup"]').click()
    const activeEditor = focusedEditor || document.getElementById(activeTab)?.editorHandle || htmlEditor
    activeEditor.trigger('keyboard', 'editor.action.quickCommand')
    return
  }

  if (!hasModifier || event.key !== 's') return

  event.preventDefault()

  const downloadButton = $(`button[data-action='${BUTTON_ACTIONS.downloadUserCode}']`)

  if (!downloadButton.disabled) {
    eventBus.emit(EVENTS.DOWNLOAD_USER_CODE)
  }
})
