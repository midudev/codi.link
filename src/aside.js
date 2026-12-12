import { eventBus, EVENTS } from './events-controller.js'
import { $, $$ } from './utils/dom.js'
import * as Preview from './utils/WindowPreviewer.js'
import { BUTTON_ACTIONS } from './constants/button-actions.js'
import { clearConsole, resetConsoleBadge } from './console.js'
import { closeLayoutSwitcher, toggleLayoutSwitcher } from './layout-switcher.js'

const $aside = $('aside')
const $asideBar = $('.aside-bar')
const $buttons = $$('button', $aside)
const $editorAsideButton = $('#editor-aside-button')
const $scrollButtons = $('.scroll-buttons-container')

const toggleAsideBar = isHidden => {
  $asideBar.toggleAttribute('hidden', isHidden)
}

const SIMPLE_CLICK_ACTIONS = {
  [BUTTON_ACTIONS.downloadUserCode]: () => {
    eventBus.emit(EVENTS.DOWNLOAD_USER_CODE)
  },

  [BUTTON_ACTIONS.openIframeTab]: () => {
    Preview.showPreviewerWindow()
  },

  [BUTTON_ACTIONS.copyToClipboard]: () => {
    eventBus.emit(EVENTS.COPY_CURRENT_CODE_URL)
  },

  [BUTTON_ACTIONS.clearHistory]: () => {
    eventBus.emit(EVENTS.CLEAR_HISTORY)
  },

  [BUTTON_ACTIONS.openNewInstance]: () => {
    eventBus.emit(EVENTS.OPEN_NEW_INSTANCE)
  },

  [BUTTON_ACTIONS.clearConsole]: () => {
    clearConsole()
  },

  [BUTTON_ACTIONS.toggleLayoutSwitcher]: () => {
    if (!$asideBar.hasAttribute('hidden')) {
      toggleAsideBar(true)
      $scrollButtons.removeAttribute('hidden')
      $('.is-active')?.classList.remove('is-active')
      $editorAsideButton.classList.add('is-active')
    }

    toggleLayoutSwitcher()
  }
}

const PANEL_LOADERS = {
  [BUTTON_ACTIONS.showHistoryBar]: () => import('./history.js'),
  [BUTTON_ACTIONS.showSkypackBar]: () => import('./skypack.js'),
  [BUTTON_ACTIONS.showSettingsBar]: () => import('./settings.js'),
  [BUTTON_ACTIONS.showDemosBar]: () => import('./demos.js'),
  [BUTTON_ACTIONS.showAiChatBar]: () => import('./ai-chat.js')
}

const NON_SIMPLE_CLICK_ACTIONS = {
  [BUTTON_ACTIONS.closeAsideBar]: () => {
    toggleAsideBar(true)
    $scrollButtons.removeAttribute('hidden')
    $('.is-active')?.classList.remove('is-active')
    $editorAsideButton.classList.add('is-active')
  },

  [BUTTON_ACTIONS.showSkypackBar]: () => {
    showAsideBar('#skypack')
    $('#skypack-search-input').focus()
    $scrollButtons.setAttribute('hidden', '')
  },

  [BUTTON_ACTIONS.showSettingsBar]: () => {
    showAsideBar('#settings')
    $scrollButtons.setAttribute('hidden', '')
  },
  [BUTTON_ACTIONS.showConsoleBar]: () => {
    showAsideBar('#console')
    $scrollButtons.setAttribute('hidden', '')
    resetConsoleBadge()
  },

  [BUTTON_ACTIONS.showHistoryBar]: panel => {
    showAsideBar('#history')
    panel.showHistory()
    $scrollButtons.setAttribute('hidden', '')
  },

  [BUTTON_ACTIONS.showDemosBar]: () => {
    showAsideBar('#demos')
    $scrollButtons.setAttribute('hidden', '')
  },

  [BUTTON_ACTIONS.showAiChatBar]: () => {
    showAsideBar('#ai-chat')
    $('#ai-chat-input')?.focus()
    $scrollButtons.setAttribute('hidden', '')
  }
}

const showAsideBar = selector => {
  closeLayoutSwitcher()
  $asideBar.removeAttribute('hidden')
  $$('.bar-content').forEach(el => el.setAttribute('hidden', ''))
  $(selector).removeAttribute('hidden')
}

const ACTIONS = {
  ...SIMPLE_CLICK_ACTIONS,
  ...NON_SIMPLE_CLICK_ACTIONS
}

const runAction = async (action) => {
  const panel = await PANEL_LOADERS[action]?.()
  // A slow panel import may finish after another panel has already been selected.
  if (panel && !$(`[data-action="${action}"]`).classList.contains('is-active')) return
  ACTIONS[action](panel)
}

$buttons.forEach(button => {
  button.addEventListener('click', ({ currentTarget }) => {
    let action = button.getAttribute('data-action')
    if (!ACTIONS[action]) return

    const isSimpleClickAction =
      button.getAttribute('data-is-simple-click-action') === 'true'

    if (isSimpleClickAction) return runAction(action)

    const alreadyActive = currentTarget.classList.contains('is-active')
    $('.is-active').classList.remove('is-active')

    const buttonToActive = alreadyActive ? $editorAsideButton : currentTarget
    buttonToActive.classList.add('is-active')

    action = alreadyActive ? 'close-aside-bar' : action

    runAction(action)
  })
})

$('#empty-preview button').addEventListener('click', () => {
  $(`[data-action="${BUTTON_ACTIONS.showDemosBar}"]`).click()
})
