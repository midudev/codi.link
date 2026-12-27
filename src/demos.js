import './css/demos.css'
import { $, $$ } from './utils/dom.js'
import { eventBus, EVENTS } from './events-controller.js'
import { loadDemo } from './demos/catalog.js'

const $demosList = $('#demos .demos-list')
const $previewError = $('#preview-error')

let loadRequestId = 0

const setActiveDemo = (id) => {
  $$('.demo-card', $demosList).forEach(card => {
    const isActive = card.dataset.demoId === id
    card.classList.toggle('is-active', isActive)
    card.setAttribute('aria-current', String(isActive))
  })
}

const setCardLoading = (id, isLoading) => {
  const card = $(`[data-demo-id="${id}"]`, $demosList)
  if (!card) return

  card.classList.toggle('is-loading', isLoading)
  card.setAttribute('aria-busy', String(isLoading))
  card.disabled = isLoading
}

const showPreviewError = () => {
  $previewError.removeAttribute('hidden')
}

const hidePreviewError = () => {
  $previewError.setAttribute('hidden', '')
}

const applyDemo = async (id) => {
  const requestId = ++loadRequestId

  hidePreviewError()
  setCardLoading(id, true)

  try {
    const code = await loadDemo(id)

    if (requestId !== loadRequestId) return

    eventBus.emit(EVENTS.LOAD_DEMO, code)
    setActiveDemo(id)
  } catch (error) {
    if (requestId !== loadRequestId) return

    console.error(error)
    showPreviewError()
  } finally {
    setCardLoading(id, false)
  }
}

$demosList.addEventListener('click', ({ target }) => {
  const card = target.closest('[data-demo-id]')
  if (!card || card.disabled) return

  applyDemo(card.dataset.demoId)
})
