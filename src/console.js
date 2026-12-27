import './css/console.css'
import { BUTTON_ACTIONS } from './constants/button-actions.js'
import { CONSOLE_BADGES, createConsoleBadge } from './constants/console-icons'
import { getState } from './state.js'
import { $ } from './utils/dom'
import { resolveLayoutType } from './utils/layout.js'
import { formatTable, formatValue } from './console/formatters.js'

const MAX_CONSOLE_LOGS = 200

const $consoleList = $('#console .console-list')
const $consoleBadge = $('.console-badge-count')
const $consoleErrorBadge = $('.console-badge-error')

let consoleLogCount = 0
let consoleErrorCount = 0

const isErrorLog = (type, extraClass) =>
  extraClass === 'error' || type === 'error' || type === 'log:error' || type === 'log:assert'

const updateConsoleBadge = () => {
  if (consoleLogCount === 0) {
    $consoleBadge.setAttribute('hidden', '')
  } else {
    $consoleBadge.removeAttribute('hidden')
    $consoleBadge.textContent = consoleLogCount > 99 ? '+99' : consoleLogCount
  }

  $consoleErrorBadge.toggleAttribute('hidden', consoleErrorCount === 0)
}

export const clearConsole = () => {
  $consoleList.innerHTML = ''
  consoleLogCount = 0
  consoleErrorCount = 0
  updateConsoleBadge()
}

export const resetConsoleBadge = () => {
  consoleLogCount = 0
  updateConsoleBadge()
}

const revealJsLine = (line, column) => {
  const $script = $('#script')
  if (resolveLayoutType(getState().layout) === 'tabs') {
    $('#tabs [aria-controls="script"]')?.click()
  }
  $script.editorHandle?.revealLine(line, column)
}

const createLocationButton = (location) => {
  if (!Number.isSafeInteger(location?.line) || location.line < 1) return null

  const $loc = document.createElement('button')
  $loc.type = 'button'
  $loc.className = 'console-location'
  $loc.textContent = String(location.line)
  $loc.title = `JavaScript:${location.line}`
  $loc.dataset.line = String(location.line)
  if (Number.isSafeInteger(location.column) && location.column > 0) $loc.dataset.column = String(location.column)
  return $loc
}

const createListItem = (content, type, location) => {
  const $li = document.createElement('li')
  $li.classList.add(`log-${type.split(':').at(-1)}`)

  const badge = createConsoleBadge(type)
  if (badge) {
    $li.innerHTML = badge
  }

  const $pre = document.createElement('pre')
  if (type === 'error') $pre.textContent = content
  else $pre.innerHTML = content

  $li.appendChild($pre)

  const $location = createLocationButton(location)
  if ($location) $li.appendChild($location)

  return $li
}

const appendLogItem = (content, type, extraClass, location) => {
  const listItem = createListItem(content, type, location)
  if (extraClass) listItem.classList.add(extraClass)

  if (isErrorLog(type, extraClass)) {
    listItem.dataset.error = ''
    consoleErrorCount++
  }

  $consoleList.appendChild(listItem)
  consoleLogCount++

  while ($consoleList.childElementCount > MAX_CONSOLE_LOGS) {
    const $first = $consoleList.firstElementChild
    if ($first.hasAttribute('data-error')) {
      consoleErrorCount = Math.max(0, consoleErrorCount - 1)
    }
    $first.remove()
  }

  updateConsoleBadge()
}

export function notifyLoop (message) {
  clearConsole()
  appendLogItem(message, 'error', 'error')
}

export function receiveConsoleMessage (data) {
  if (!data || typeof data !== 'object') return
  const { payload, type, location } = data
  if (type === 'system' && payload === 'clear') return clearConsole()
  if (type === 'error') {
    if (typeof payload?.message !== 'string') return
    return appendLogItem(payload.message, type, 'error', location || payload)
  }
  if (typeof type !== 'string' || !Object.hasOwn(CONSOLE_BADGES, type) || !Array.isArray(payload)) return

  const format = type === 'log:table' ? formatTable : formatValue
  const content = payload.map(item => format(item)).join(' ')
  appendLogItem(content, type, undefined, location)
}

$(`button[data-action='${BUTTON_ACTIONS.clearConsole}']`).addEventListener('click', clearConsole)

$consoleList.addEventListener('click', (ev) => {
  const $location = ev.target.closest('.console-location')
  if (!$location) return

  revealJsLine(
    Number($location.dataset.line),
    Number($location.dataset.column || 1)
  )
})
