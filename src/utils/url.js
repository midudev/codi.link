import { languageForPath } from '../locales.js'

const textEncoder = new TextEncoder()
const textDecoder = new TextDecoder()

function encode (value) {
  const bytes = textEncoder.encode(value)
  if (bytes.toBase64) return bytes.toBase64()
  let binary = ''

  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000))
  }

  return btoa(binary)
}

function decode (value) {
  const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
  const padding = (4 - (normalized.length % 4)) % 4
  if (Uint8Array.fromBase64) return textDecoder.decode(Uint8Array.fromBase64(normalized))
  const binary = atob(`${normalized}${'='.repeat(padding)}`)
  const bytes = Uint8Array.from(binary, char => char.charCodeAt(0))

  return textDecoder.decode(bytes)
}

export function encodedPath (encoded) {
  return encoded === '||' ? '/' : '/' + encoded.replaceAll('|', '%7C')
}

export function getEncodedPath (values) {
  return encodedPath(getEncodedString(values))
}

export function getEncodedString ({ html = '', css = '', js = '' }) {
  return `${encode(html)}|${encode(css)}|${encode(js)}`
}

export function decodeCodeFromPath (pathname = window.location.pathname) {
  const empty = { html: '', css: '', javascript: '' }
  if (languageForPath(pathname)) return empty

  const encoded = pathname.startsWith('/') ? pathname.slice(1) : pathname
  const [html, css, js] = encoded.split(/%7c|\|/i)
  try {
    return {
      html: html ? decode(html) : '',
      css: css ? decode(css) : '',
      javascript: js ? decode(js) : ''
    }
  } catch {
    // Invalid or truncated share URLs must not prevent the editor from loading.
    return empty
  }
}
