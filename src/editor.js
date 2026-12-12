import { isLineNumbersEnabled } from './constants/initial-settings.js'
import { getState } from './state.js'
import { initEditorHotKeys } from './components/codi-editor/extensions/editor-hotkeys.js'

let monacoModulePromise

function loadMonacoModule () {
  monacoModulePromise ??= import('./components/codi-editor/monaco.js')
  return monacoModulePromise
}

const STATIC_EDITOR_OPTIONS = {
  automaticLayout: false,
  fixedOverflowWidgets: true,
  scrollBeyondLastLine: false,
  roundedSelection: false,
  glyphMargin: false,
  folding: false,
  lineDecorationsWidth: 16,
  lineNumbersMinChars: 3,
  padding: {
    top: 16
  }
}

export const EDITOR_SETTING_KEYS = [
  'fontSize',
  'lineNumbers',
  'minimap',
  'theme',
  'wordWrap',
  'fontLigatures',
  'fontFamily',
  'tabSize',
  'cursorBlinking',
  'cursorSmoothCaretAnimation'
]

export function getEditorOptions (state = getState()) {
  return {
    fontSize: state.fontSize,
    lineNumbers: isLineNumbersEnabled(state.lineNumbers) ? 'on' : 'off',
    tabSize: state.tabSize,
    minimap: {
      enabled: state.minimap
    },
    wordWrap: state.wordWrap,
    theme: state.theme,
    fontLigatures: state.fontLigatures,
    fontFamily: state.fontFamily,
    cursorBlinking: state.cursorBlinking,
    cursorSmoothCaretAnimation: state.cursorSmoothCaretAnimation,
    ...STATIC_EDITOR_OPTIONS
  }
}

export function hasEditorSettingsChanged (previousState, nextState) {
  return EDITOR_SETTING_KEYS.some(key => previousState[key] !== nextState[key])
}

let layoutObserver
let layoutFrame = 0
const pendingLayoutTargets = new Set()

function getLayoutObserver () {
  if (!layoutObserver) {
    layoutObserver = new window.ResizeObserver(entries => {
      for (const entry of entries) {
        pendingLayoutTargets.add(entry.target)
      }

      if (layoutFrame) return

      layoutFrame = window.requestAnimationFrame(() => {
        layoutFrame = 0
        pendingLayoutTargets.forEach(element => element.editorHandle?.layout())
        pendingLayoutTargets.clear()
      })
    })
  }

  return layoutObserver
}

export function applyEditorOptions (editors, state) {
  const options = getEditorOptions(state)
  Object.values(editors).forEach(editor => {
    editor.updateOptions?.(options)
  })
}

export function createEditorHandle (domElement, { language, value = '' } = {}) {
  let editor = null
  let creating = null
  let initialValue = value
  let composition
  const contentListeners = []

  // Accept input immediately, including while the full editor is in flight.
  const input = document.createElement('textarea')
  input.className = 'initial-editor'
  input.ariaLabel = language === 'javascript' ? 'JavaScript' : language.toUpperCase()
  input.spellcheck = false
  input.autocapitalize = 'off'
  input.autocomplete = 'off'
  input.setAttribute('autocorrect', 'off')
  input.value = value
  input.setSelectionRange(0, 0)
  domElement.append(input)

  const notifyChange = () => contentListeners.forEach(listener => listener())
  const handle = {
    getValue () {
      return editor ? editor.getValue() : input.value
    },
    setValue (nextValue) {
      if (editor) return editor.setValue(nextValue)
      if (input.value === nextValue) return
      initialValue = nextValue
      input.value = nextValue
      input.setSelectionRange(0, 0)
      notifyChange()
      if (domElement.style.display !== 'none') handle.ensureCreated()
    },
    focus () {
      if (editor) editor.focus()
      else input.focus({ preventScroll: true })
    },
    revealLine (lineNumber, column = 1) {
      return handle.ensureCreated().then(ed => {
        const model = ed.getModel()
        const maxLine = model?.getLineCount() ?? lineNumber
        const line = Math.min(Math.max(lineNumber, 1), maxLine)
        const maxColumn = model?.getLineMaxColumn(line) ?? column
        const col = Math.min(Math.max(column, 1), maxColumn)
        ed.revealLineInCenter(line)
        ed.setPosition({ lineNumber: line, column: col })
        ed.focus()
      })
    },
    updateOptions (options) {
      if (editor) return editor.updateOptions(options)
      input.style.fontSize = options.fontSize + 'px'
      input.style.tabSize = options.tabSize
      input.wrap = options.wordWrap === 'off' ? 'off' : 'soft'
    },
    trigger (...args) {
      return handle.ensureCreated().then(ed => {
        ed.focus()
        ed.trigger(...args)
      })
    },
    layout () {
      editor?.layout()
    },
    hasTextFocus () {
      return editor ? editor.hasTextFocus() : document.activeElement === input
    },
    onDidChangeModelContent (listener) {
      contentListeners.push(listener)
      if (editor) editor.onDidChangeModelContent(listener)
    },
    ensureCreated () {
      if (editor) return Promise.resolve(editor)
      if (creating) return creating

      creating = loadMonacoModule().then(async ({ monaco, initMonaco, ensureEmmet }) => {
        if (composition) await composition
        initMonaco()
        if (language === 'html') ensureEmmet()
        // Monaco tracks focus on the whole container, including the command palette.
        // Start outside it so the editor receives its first widget focus event.
        const hadFocus = document.activeElement === input
        if (hadFocus) input.blur()
        editor = monaco.editor.create(domElement, {
          value: initialValue,
          ariaLabel: input.ariaLabel,
          language,
          ...getEditorOptions()
        })
        const model = editor.getModel()
        if (input.value !== initialValue) {
          // Keep the first burst of typing undoable after the handoff.
          editor.executeEdits('initial-input', [{ range: model.getFullModelRange(), text: input.value }])
          editor.pushUndoStop()
        }
        const start = model.getPositionAt(input.selectionStart)
        const end = model.getPositionAt(input.selectionEnd)
        const backwards = input.selectionDirection === 'backward'
        editor.setSelection(monaco.Selection.fromPositions(backwards ? end : start, backwards ? start : end))
        editor.setScrollPosition({ scrollTop: input.scrollTop, scrollLeft: input.scrollLeft })
        if (hadFocus) editor.focus()
        input.remove()
        input.value = ''
        initialValue = ''
        initEditorHotKeys(monaco, editor)
        getLayoutObserver().observe(domElement)
        contentListeners.forEach(listener => {
          editor.onDidChangeModelContent(listener)
        })
        return editor
      })

      return creating
    }
  }

  handle.updateOptions(getEditorOptions())
  input.addEventListener('compositionstart', () => {
    composition = new Promise(resolve => {
      input.addEventListener('compositionend', () => {
        composition = null
        resolve()
      }, { once: true })
    })
  })
  input.addEventListener('pointerdown', handle.ensureCreated, { once: true })
  input.addEventListener('input', () => {
    notifyChange()
    handle.ensureCreated()
  })
  input.addEventListener('keydown', event => {
    handle.ensureCreated()
    if (event.key === 'Tab' && !event.shiftKey && !event.isComposing) {
      event.preventDefault()
      input.setRangeText(' '.repeat(getState().tabSize), input.selectionStart, input.selectionEnd, 'end')
      notifyChange()
    }
    if (event.metaKey || event.ctrlKey) {
      if (event.key === ',') {
        event.preventDefault()
        document.querySelector('[data-action="show-settings-bar"]').click()
      } else if (event.shiftKey && event.key.toLowerCase() === 'c') {
        event.preventDefault()
        document.querySelector('[data-action="copy-to-clipboard"]').click()
      }
    }
  })
  domElement.editorHandle = handle
  return handle
}
