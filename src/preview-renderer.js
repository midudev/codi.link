import * as Preview from './utils/WindowPreviewer.js'
import { getState } from './state.js'
import { clearConsole, notifyLoop, receiveConsoleMessage } from './console.js'

const INFINITE_LOOP_PATTERN = /while\s*\(\s*(?:true|1)\s*\)|for\s*\(\s*;\s*;\s*\)/

function looksLikeInfiniteLoop(js) {
  return INFINITE_LOOP_PATTERN.test(js)
}

export function createPreviewRenderer(iframe, openButton) {
  openButton.addEventListener('click', () => Preview.showPreviewerWindow(iframe))

  let previewGeneration = 0
  let watchdogId = 0
  let lastValues = { html: '', css: '', js: '' }
  let renderedValues = null
  let wantedPreviewId = 0
  let seenPreviewId = 0
  let ackTimer = 0
  let ackAttempts = 0
  let ackMissed = false
  let wasVisible = false
  let visibleRetries = 0

  function clearWatchdog() {
    window.clearTimeout(watchdogId)
    watchdogId = 0
  }

  function clearAckTimer() {
    window.clearTimeout(ackTimer)
    ackTimer = 0
  }

  function previewIsVisible() {
    const rect = iframe.getBoundingClientRect()
    return rect.width > 2 && rect.height > 2
  }

  function acknowledgePreview(id) {
    if (id !== wantedPreviewId) return
    seenPreviewId = id
    ackMissed = false
    visibleRetries = 0
    clearAckTimer()
  }

  function scheduleAck(previewId) {
    wantedPreviewId = previewId
    ackAttempts = 0
    ackMissed = false
    clearAckTimer()
    if (seenPreviewId === previewId) return

    const check = () => {
      ackTimer = 0
      if (seenPreviewId === wantedPreviewId) return
      ackMissed = true
      if (ackAttempts >= 2) return
      ackAttempts += 1
      Preview.reloadIframe(iframe)
      ackTimer = window.setTimeout(check, 300)
    }

    ackTimer = window.setTimeout(check, 300)
  }

  function renderPreview(values, includeJavascript) {
    const previewSettled = wantedPreviewId !== 0 && seenPreviewId === wantedPreviewId
    if (
      previewSettled &&
      renderedValues?.includeJavascript === includeJavascript &&
      renderedValues.html === values.html &&
      renderedValues.css === values.css &&
      renderedValues.js === values.js
    )
      return

    renderedValues = { ...values, includeJavascript }
    previewGeneration++
    clearWatchdog()
    clearConsole()
    scheduleAck(Preview.updatePreview(iframe, values, includeJavascript))
  }

  function stopPreviewJs(message = 'Process terminated to avoid infinite loop') {
    renderPreview(lastValues, false)
    notifyLoop(message)
  }

  function armWatchdog(timeout) {
    const generation = previewGeneration
    clearWatchdog()
    watchdogId = window.setTimeout(() => {
      if (generation !== previewGeneration) return
      stopPreviewJs()
    }, timeout)
  }

  const visibilityObserver = new window.ResizeObserver(() => {
    const visible = previewIsVisible()
    const becameVisible = visible && !wasVisible
    wasVisible = visible
    if (!becameVisible || !ackMissed || !wantedPreviewId) return
    if (seenPreviewId === wantedPreviewId || visibleRetries >= 2) return
    visibleRetries += 1
    Preview.reloadIframe(iframe)
  })
  visibilityObserver.observe(iframe)

  Preview.connectPreview(iframe, (id, port) => {
    acknowledgePreview(id)
    port.onmessage = ({ data }) => {
      if (id !== wantedPreviewId) return
      if (data?.preview === 'exec-start') {
        const timeout = parseInt(getState().maxExecutionTime, 10) || 200
        armWatchdog(timeout)
      } else if (data?.preview === 'done') {
        previewGeneration++
        clearWatchdog()
      } else {
        receiveConsoleMessage(data?.console)
      }
    }
  })

  return function render(values, notReload) {
    lastValues = values
    if (notReload && renderedValues) {
      renderedValues.css = values.css
      Preview.updateCss(iframe, values.css)
    } else {
      const { runJavascriptOnChange } = getState()
      const shouldRunJs = runJavascriptOnChange && !looksLikeInfiniteLoop(values.js)

      renderPreview(values, shouldRunJs)
      if (runJavascriptOnChange && !shouldRunJs) {
        notifyLoop('Process terminated to avoid infinite loop')
      }
    }
  }
}
