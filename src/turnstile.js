// Cloudflare Turnstile for the AI chat. The widget lives in an iframe served by
// codi.link (public/turnstile.html) so it also works in the desktop app and in
// local development, where the page origin is not codi.link.
const TYPE = 'codi-turnstile'
const TOKEN_TIMEOUT_MS = 90_000

let $frame = null
let bridgeOrigin = ''
let token = ''
let needsReset = false
let waiters = []

const bridgeBase = () => {
  const { origin, hostname } = window.location
  return hostname === 'codi.link' || hostname === 'www.codi.link' ? origin : 'https://codi.link'
}

const settle = (error) => {
  const pending = waiters
  waiters = []
  for (const waiter of pending) {
    if (error) waiter.reject(error)
    else waiter.resolve()
  }
}

const turnstileError = (code) => {
  const error = new Error(`turnstile_${code}`)
  error.code = 'turnstile_failed'
  return error
}

const post = (command) => {
  $frame?.contentWindow?.postMessage({ type: TYPE, command }, bridgeOrigin)
}

const onMessage = (event) => {
  if (!$frame || event.source !== $frame.contentWindow || event.origin !== bridgeOrigin) return
  const data = event.data
  if (data?.type !== TYPE) return

  if (data.event === 'token' && typeof data.token === 'string') {
    token = data.token
    needsReset = false
    settle()
  } else if (data.event === 'expired') {
    token = ''
  } else if (data.event === 'interactive') {
    $frame.parentElement?.classList.toggle('is-visible', Boolean(data.visible))
  } else if (data.event === 'error') {
    token = ''
    needsReset = true
    $frame.parentElement?.classList.remove('is-visible')
    settle(turnstileError(data.code))
  }
}

export const prepareTurnstile = ($container) => {
  if ($frame || !$container) return
  const base = bridgeBase()
  bridgeOrigin = new URL(base).origin

  const src = new URL('/turnstile', base)
  src.searchParams.set('parent', window.location.origin)

  $frame = document.createElement('iframe')
  $frame.title = 'Cloudflare Turnstile'
  $frame.src = src.href
  $frame.referrerPolicy = 'no-referrer'
  window.addEventListener('message', onMessage)
  $container.append($frame)
}

// Each token works once: hand it out and start fetching the next one, so the
// following question usually finds one ready.
export const getTurnstileToken = async ($container, signal) => {
  prepareTurnstile($container)

  if (!token) {
    if (needsReset) {
      needsReset = false
      post('reset')
    }
    await new Promise((resolve, reject) => {
      const waiter = { resolve, reject }
      const done = () => {
        clearTimeout(timer)
        signal?.removeEventListener('abort', abort)
      }
      const timer = setTimeout(() => {
        waiters = waiters.filter((item) => item !== waiter)
        needsReset = true
        done()
        reject(turnstileError('timeout'))
      }, TOKEN_TIMEOUT_MS)
      const abort = () => {
        waiters = waiters.filter((item) => item !== waiter)
        done()
        reject(new DOMException('Aborted', 'AbortError'))
      }
      waiter.resolve = () => { done(); resolve() }
      waiter.reject = (error) => { done(); reject(error) }
      signal?.addEventListener('abort', abort, { once: true })
      waiters.push(waiter)
    })
  }

  const value = token
  token = ''
  post('reset')
  return value
}
