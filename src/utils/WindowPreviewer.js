import { createHtml } from './createHtml.js'

const usesBlobIframe = typeof navigator !== 'undefined' && navigator.userAgent.includes('Electron')
let popupFrame = null
let lastHtml = ''
let lastPreviewId = 0
let currentCss = ''
let initialCss = ''

// A port belongs to a single preview document. Navigating away must not
// subscribe the next document in the same frame to the user's CSS edits.
const ports = new WeakMap()

function disconnect (frame) {
  ports.get(frame)?.close()
  ports.delete(frame)
}

export function connectPreview (frame, onReady) {
  frame.ownerDocument.defaultView.addEventListener('message', event => {
    if (!frame.contentWindow || event.source !== frame.contentWindow || event.origin !== 'null') return
    if (!lastPreviewId || event.data?.preview !== 'ready' || event.data.id !== lastPreviewId) return
    const port = event.ports[0]
    if (!port || ports.has(frame)) return

    ports.set(frame, port)
    if (currentCss !== initialCss) port.postMessage(currentCss)
    if (onReady) onReady(lastPreviewId, port)
    else port.start()
  })
}

export function updateCss (iframe, css) {
  currentCss = css
  ports.get(iframe)?.postMessage(css)
  ports.get(popupFrame)?.postMessage(css)
}

function setIframeContent (iframe) {
  disconnect(iframe)
  if (!usesBlobIframe) {
    iframe.removeAttribute('src')
    iframe.srcdoc = lastHtml
    return
  }

  // Electron paints the preview reliably when it is loaded from a blob.
  if (iframe.src.startsWith('blob:')) URL.revokeObjectURL(iframe.src)
  const blob = new window.Blob([lastHtml], { type: 'text/html' })
  iframe.src = URL.createObjectURL(blob)
}

export function reloadIframe (iframe) {
  if (!lastHtml) return
  if (!usesBlobIframe) {
    const parent = iframe.parentNode
    const next = iframe.nextSibling
    iframe.remove()
    iframe.removeAttribute('srcdoc')
    parent?.insertBefore(iframe, next)
  }
  setIframeContent(iframe)
}

export function updatePreview (iframe, { html, css, js }, includeJavascript) {
  lastPreviewId++
  initialCss = currentCss = css
  lastHtml = createHtml({
    html,
    css,
    js: includeJavascript ? js : '',
    previewId: lastPreviewId
  }, true)
  setIframeContent(iframe)
  if (popupFrame) setIframeContent(popupFrame)
  return lastPreviewId
}

export function showPreviewerWindow (iframe) {
  const popup = window.open('about:blank', '_blank')
  if (!popup) return
  popup.opener = null

  // Keep the new window a trusted shell. Only its sandbox runs project code.
  const page = popup.document
  page.title = `${document.title} | Preview`
  page.body.style.margin = '0'
  const frame = page.createElement('iframe')
  frame.title = iframe.title
  frame.setAttribute('sandbox', iframe.getAttribute('sandbox') || '')
  frame.referrerPolicy = 'no-referrer'
  frame.style.cssText = 'display:block;width:100%;height:100vh;border:0'

  popupFrame = frame
  connectPreview(frame)
  popup.addEventListener('pagehide', () => {
    disconnect(frame)
    if (frame.src.startsWith('blob:')) URL.revokeObjectURL(frame.src)
    if (popupFrame === frame) popupFrame = null
  }, { once: true })
  setIframeContent(frame)
  page.body.append(frame)
}
