import { expect, test } from 'bun:test'
import { runInNewContext } from 'node:vm'
import { parseHTML } from 'linkedom'
import { createHtml } from '../src/utils/createHtml.js'
import {
  connectPreview,
  updateCss,
  updatePreview,
  showPreviewerWindow
} from '../src/utils/WindowPreviewer.js'
import { formatTable, formatValue } from '../src/console/formatters.js'

const project = {
  html: '<p>__JS_LINE_OFFSET__</p>',
  css: 'p { color: red }',
  js: 'window.console.log("hello", Symbol("key"), new Date(NaN))'
}

function makeFrame() {
  const events = new EventTarget()
  const frame = {
    ownerDocument: { defaultView: events },
    contentWindow: {},
    removeAttribute() {}
  }
  function send(data, ports, source = frame.contentWindow, origin = 'null') {
    events.dispatchEvent(Object.assign(new Event('message'), { data, ports, source, origin }))
  }
  return { frame, send }
}

test('the generated preview exchanges logs, execution status and CSS on its own port', async () => {
  const { frame, send } = makeFrame()
  const messages = []
  const done = Promise.withResolvers()
  let editorPort
  connectPreview(frame, (_, port) => {
    editorPort = port
    port.onmessage = ({ data }) => {
      messages.push(data)
      if (data.preview === 'done') done.resolve()
    }
  })
  updatePreview(frame, project, true)
  const { document } = parseHTML(frame.srcdoc)
  const sandbox = {
    document,
    addEventListener() {},
    parent: { postMessage: (data, _, ports) => send(data, ports) }
  }
  const scripts = [...document.querySelectorAll('script')].map(script => script.textContent)
  const framePort = runInNewContext([...scripts, 'codiPreviewPort'].join('\n'), {
    window: sandbox,
    MessageChannel
  })
  try {
    await done.promise
    expect(messages).toMatchObject([
      { preview: 'exec-start' },
      {
        console: {
          type: 'log:log',
          payload: [
            'hello',
            { type: 'unknown', value: 'Symbol(key)' },
            { type: 'date', value: 'Invalid Date' }
          ]
        }
      },
      { preview: 'done' }
    ])
    const received = new Promise(resolve => framePort.addEventListener('message', resolve, { once: true }))
    updateCss(frame, 'p { color: blue }')
    await received
    expect(document.querySelector('#preview-style').textContent).toBe('p { color: blue }')
    expect(document.querySelector('p').textContent).toBe('__JS_LINE_OFFSET__')
  } finally {
    framePort.close()
    editorPort?.close()
  }
})

test('only the current sandbox can connect and old ports close on reload', () => {
  const { frame, send } = makeFrame()
  const accepted = []
  connectPreview(frame, id => accepted.push(id))
  const id = updatePreview(frame, project, true)
  const data = { preview: 'ready', id }
  let closed = false
  const styles = []
  const port = {
    postMessage: css => styles.push(css),
    close: () => {
      closed = true
    }
  }
  updateCss(frame, 'p { color: green }')
  send(data, [port], {})
  send(data, [port], frame.contentWindow, 'https://example.org')
  send({ ...data, id: id - 1 }, [port])
  send(data, [])
  expect(accepted).toEqual([])
  expect(styles).toEqual([])
  send(data, [port])
  send(data, [port])
  expect(accepted).toEqual([id])
  expect(styles).toEqual(['p { color: green }'])
  updatePreview(frame, project, false)
  expect(closed).toBe(true)
  updateCss(frame, 'p { color: pink }')
  expect(styles).toHaveLength(1)
  expect(frame.srcdoc).not.toContain(project.js)
})

test('the popup uses the same restricted sandbox and tolerates blocked windows', () => {
  const { document } = parseHTML(
    '<html><head><title>Editor</title></head><body><iframe sandbox="allow-scripts"></iframe></body></html>'
  )
  const { document: page } = parseHTML('<html><head></head><body></body></html>')
  const frame = document.querySelector('iframe')
  const popup = Object.assign(new EventTarget(), { document: page, opener: {} })
  const original = { window: globalThis.window, document: globalThis.document }
  try {
    globalThis.document = document
    globalThis.window = { open: () => null }
    updatePreview(frame, project, true)
    showPreviewerWindow(frame)
    globalThis.window.open = url => {
      expect(url).toBe('about:blank')
      return popup
    }
    showPreviewerWindow(frame)
    const preview = page.querySelector('iframe')
    expect(popup.opener).toBeNull()
    expect(preview.getAttribute('sandbox')).toBe('allow-scripts')
    expect(preview.srcdoc).toContain(project.html)
    expect(page.querySelector('script')).toBeNull()
    updatePreview(frame, { ...project, html: '<p>Updated</p>' }, true)
    expect(preview.srcdoc).toContain('<p>Updated</p>')
    popup.dispatchEvent(new Event('pagehide'))
  } finally {
    Object.assign(globalThis, original)
  }
})

test('exported projects contain no editor bridge and keep user text intact', () => {
  const exported = createHtml(project)
  expect(exported).not.toContain('MessageChannel')
  expect(exported).not.toContain('codiPreviewPort')
  expect(exported).toContain(project.html)
  expect(exported).toContain(project.js)
})

test('console formatting handles mixed tables, literal markup and circular objects', () => {
  const markup = '<b>literal</b>'
  const circular = {}
  circular.self = circular
  expect(formatValue(circular)).toContain('[Circular]')
  expect(formatTable([{ [markup]: markup }, null])).not.toContain('<b>')
  expect(formatValue({ type: 'map', size: markup, entries: [[42, markup]] })).toContain('Map(1)')
  expect(formatValue({ type: 'set', size: markup, values: [] })).toContain('Set(0)')
  for (const value of [
    { type: 'date', value: null },
    { type: 'map', entries: [null] },
    { type: 'set', values: {} },
    { type: 'function', content: {} },
    { type: 'regexp', value: markup }
  ]) {
    expect(formatValue(value)).not.toContain('<b>')
  }
})

test('only known console events render, and errors stay plain text', async () => {
  const previous = globalThis.document
  const { document } = parseHTML(`<button data-action="clear-console"></button>
    <div id="console"><ul class="console-list"></ul></div>
    <span class="console-badge-count"></span><span class="console-badge-error"></span>`)
  globalThis.document = document
  try {
    const { receiveConsoleMessage } = await import('../src/console.js')
    const list = document.querySelector('.console-list')
    receiveConsoleMessage({ type: 'unknown', payload: ['ignored'] })
    receiveConsoleMessage({ type: 'loop', payload: { message: 'ignored' } })
    receiveConsoleMessage({ type: 'error', payload: null })
    expect(list.childElementCount).toBe(0)
    receiveConsoleMessage({ type: 'error', payload: { message: '<b>literal</b>', line: 12 } })
    expect(list.querySelector('b')).toBeNull()
    expect(list.querySelector('pre').textContent).toBe('<b>literal</b>')
    expect(list.querySelector('.console-location').textContent).toBe('12')
    receiveConsoleMessage({ type: 'log:log', payload: [42] })
    expect(list.querySelector('.console-number').textContent).toBe('42')
    document.querySelector('button').click()
    expect(list.childElementCount).toBe(0)
  } finally {
    globalThis.document = previous
  }
})
