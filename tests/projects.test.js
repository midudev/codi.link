import { afterEach, beforeEach, expect, test } from 'bun:test'
import { parseHTML } from 'linkedom'
import { getHistoryState } from '../src/history-store.js'
import { getEncodedPath, getEncodedString } from '../src/utils/url.js'
import { isPackageResult, packageSearchBody } from '../src/utils/packages.js'
import { storage } from '../src/utils/storage.js'

const originalWindow = globalThis.window
beforeEach(() => {
  const saved = new Map()
  globalThis.window = Object.assign(new EventTarget(), {
    EventTarget,
    CustomEvent,
    location: { pathname: '/' },
    localStorage: {
      getItem: key => saved.get(key) ?? null,
      setItem: (key, value) => saved.set(key, value),
      removeItem: key => saved.delete(key)
    }
  })
})

afterEach(() => {
  globalThis.window = originalWindow
})

test('opening a shared project does not overwrite the previous local project', () => {
  const { updateHistoryItem, selectSharedProject, clearHistory } = getHistoryState()
  const original = getEncodedString({ html: '<p>Original</p>' })
  const shared = { html: '<p>Shared</p>' }
  try {
    updateHistoryItem({ value: original })
    const saved = getHistoryState().history.current
    selectSharedProject(getEncodedPath(shared))
    expect(getHistoryState().history.current).toBeNull()
    updateHistoryItem({ value: getEncodedString(shared) })
    const history = getHistoryState().history
    expect(history.items).toHaveLength(2)
    expect(storage.getItem('history').state.history).toEqual(history)
    expect(history.items.find(item => item.id === saved).value).toBe(original)
    selectSharedProject('/' + original)
    expect(getHistoryState().history.current).toBe(saved)
  } finally {
    clearHistory()
  }
})

test('renaming a project treats punctuation literally', () => {
  const { updateHistoryItem, updateHistoryItemName, clearHistory } = getHistoryState()
  try {
    updateHistoryItem({ value: getEncodedString({ html: 'Hello' }) })
    const [item] = getHistoryState().history.items
    updateHistoryItemName({ id: item.id, prevName: item.name, newName: 'draft [1' })
    expect(getHistoryState().history.items[0].name).toBe('draft [1')
  } finally {
    clearHistory()
  }
})

test('disabling local saves takes effect for demo changes and pagehide without reloading', async () => {
  const { getState } = await import('../src/state.js')
  const { eventBus, EVENTS, initializeEventsController } = await import('../src/events-controller.js')
  const { createPreviewUpdater } = await import('../src/preview-update.js')
  const previous = globalThis.document
  const { document } = parseHTML(
    '<div id="preview-error"><button class="preview-error-close"></button></div>'
  )
  const editor = (text = '') => ({
    getValue: () => text,
    setValue: value => {
      text = value
    },
    focus() {}
  })
  const editors = { html: editor('unsaved text'), css: editor(), javascript: editor() }
  const changeSaving = value => getState().updateSettings({ key: 'saveLocalstorage', value })
  try {
    globalThis.document = document
    initializeEventsController({
      htmlEditor: editors.html,
      cssEditor: editors.css,
      jsEditor: editors.javascript
    })
    createPreviewUpdater({ editors })
    changeSaving(false)
    eventBus.emit(EVENTS.LOAD_DEMO, { html: 'demo' })
    expect(editors.html.getValue()).toBe('demo')
    window.dispatchEvent(new Event('pagehide'))
    expect(storage.getItem('history')).toBeNull()
    changeSaving(true)
    window.dispatchEvent(new Event('pagehide'))
    const saved = storage.getItem('history').state.history.items
    expect(saved).toHaveLength(1)
    expect(saved[0].value).toBe(getEncodedString({ html: 'demo' }))
    changeSaving(false)
    eventBus.emit(EVENTS.OPEN_NEW_INSTANCE)
    expect(editors.html.getValue()).toBe('')
  } finally {
    globalThis.document = previous
    changeSaving(true)
    getHistoryState().clearHistory()
  }
})

test('only package names and versions valid for imports are accepted', () => {
  expect(isPackageResult({ name: '@scope/npm-package', version: '1.2.3-beta.1+build.2' })).toBe(true)
  expect(isPackageResult({ name: 'd3', version: '7.9.0' })).toBe(true)
  for (const name of ['with spaces', 'invalid/name', 'draft"', '../folder', '']) {
    expect(isPackageResult({ name, version: '1.0.0' })).toBe(false)
  }
  expect(isPackageResult({ name: 'example', version: 'unpublished' })).toBe(false)
  const term = '@scope/r&d "example"'
  const { params } = JSON.parse(packageSearchBody(term, 2))
  const search = new URLSearchParams(params)
  expect(search.get('query')).toBe(term)
  expect(search.get('page')).toBe('2')
  expect(search.get('attributesToHighlight')).toBe('[]')
  expect(search.get('attributesToSnippet')).toBe('[]')
  expect(search.get('facetFilters')).toBe('moduleTypes:esm')
})

test.each([true, false])('ZIP contents are usable (single HTML: %s)', async zipInSingleFile => {
  const { createProjectZip } = await import('../src/download.js')
  const htmlContent = '<p>¡Hola! 👋</p>'
  const cssContent = 'p { color: red }'
  const jsContent = 'console.log("hello")'
  const zip = await createProjectZip({ htmlContent, cssContent, jsContent, zipInSingleFile })
  const files = await new Bun.Archive(await zip.bytes()).files()
  expect(files.size).toBe(zipInSingleFile ? 1 : 3)
  const html = await files.get('index.html').text()
  expect(html).toContain(htmlContent)
  expect(html).not.toContain('codiPreviewPort')
  if (zipInSingleFile) {
    expect(html).toContain(cssContent)
    expect(html).toContain(jsContent)
  } else {
    expect(html).toContain('href="style.css"')
    expect(html).toContain('src="script.js"')
    expect(await files.get('style.css').text()).toBe(cssContent)
    expect(await files.get('script.js').text()).toBe(jsContent)
  }
})
