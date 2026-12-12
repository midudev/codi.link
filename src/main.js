import { $, $$ } from './utils/dom.js'
import { applyEditorOptions, createEditorHandle, hasEditorSettingsChanged } from './editor.js'
import debounce from './utils/debounce.js'
import { initializeEventsController, eventBus, EVENTS } from './events-controller.js'
import { getState, subscribe } from './state.js'
import setGridLayout from './grid.js'
import setTheme from './theme.js'
import setLanguage from './language.js'
import { getHistoryState, subscribeHistory } from './history-store.js'
import { languageForPath } from './locales.js'
import { decodeCodeFromPath } from './utils/url.js'
import { getLayoutType, resolveLayoutType } from './utils/layout.js'
import { setUrlSync } from './url-sync.js'
import { createPreviewUpdater } from './preview-update.js'
import { BUTTON_ACTIONS } from './constants/button-actions.js'

import './aside.js'
import './scroll.js'
import './drag-file.js'
import './console.js'

if (navigator.userAgent.includes('Electron')) {
  document.documentElement.dataset.shell = 'electron'
}

const { layout: currentLayout, theme, language, saveLocalstorage, lineNumbers, minimap } = getState()
const { history } = getHistoryState()

setGridLayout(currentLayout)
setTheme(theme)
setLanguage(language)

const iframe = $('iframe')
const $runJavascriptOnChangeCheckbox = $("input[name='runJavascriptOnChange']")
const editorElements = $$('#editor .editor')

const { pathname } = window.location
const home = languageForPath(pathname)
const savedItem = home && saveLocalstorage && history.current
  ? history.items.find(item => item.id === history.current)
  : null
const VALUES = decodeCodeFromPath(savedItem ? '/' + savedItem.value : pathname)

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

  if (state.urlSync !== previousState.urlSync || state.language !== previousState.language) {
    setUrlSync(state.urlSync, EDITORS)
  }

  previousState = state
})

if (!previousState.urlSync || home) setUrlSync(previousState.urlSync, EDITORS)
if (!home) document.querySelector('meta[name="robots"]').content = 'noindex, follow'

const MS_UPDATE_DEBOUNCED_TIME = 400
const update = createPreviewUpdater({ editors: EDITORS, iframe, saveLocalstorage })
// One debounce serves every editor, so it must remember if HTML or JS changed
// in the same burst. Otherwise a trailing CSS edit skips the iframe reload.
let previewNeedsReload = false
const debouncedUpdate = debounce(() => {
  const notReload = !previewNeedsReload
  previewNeedsReload = false
  update({ notReload })
}, MS_UPDATE_DEBOUNCED_TIME)

const { html: htmlEditor, css: cssEditor, javascript: jsEditor } = EDITORS

if (saveLocalstorage) {
  subscribeHistory(store => {
    if (!store.history.current) {
      jsEditor.setValue('')
      cssEditor.setValue('')
      htmlEditor.setValue('')
    }
  })
}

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
