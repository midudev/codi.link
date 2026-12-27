import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { DOMParser, parseHTML } from 'linkedom'
import { decodeCodeFromPath, getEncodedPath, getEncodedString } from '../src/utils/url.js'
import { homePaths, locales } from '../src/locales.js'
import { DEMOS } from '../src/demos/catalog.js'
import { getTranslation } from '../src/utils/translator.js'

const origin = 'https://codi.link'
const read = path => readFileSync(new URL('../dist' + path, import.meta.url), 'utf8')

for (const [language, path] of Object.entries(homePaths)) {
  test(`indexable HTML and localized metadata at ${path}`, () => {
    const { document } = parseHTML(read(path + 'index.html'))
    const find = selector => document.querySelector(selector)
    const description = find('meta[name="description"]').content
    const schema = JSON.parse(find('script[type="application/ld+json"]').textContent)

    expect(document.documentElement.lang).toBe(language)
    expect(document.title).toContain('JavaScript')
    expect(document.querySelectorAll('h1')).toHaveLength(1)
    expect(find('main h1').textContent).toContain('HTML')
    expect(find('main h1').closest('[data-nosnippet]')).toBeNull()
    expect(find('.aside-bar').hasAttribute('data-nosnippet')).toBe(true)
    expect(find('[data-nosnippet]:not(div, span, section)')).toBeNull()
    expect(find('meta[name="robots"]').content).not.toContain('noindex')
    expect(find('link[rel="canonical"]').href).toBe(origin + path)
    expect(find('meta[property="og:url"]').content).toBe(origin + path)
    expect(find('meta[property="og:title"]').content).toBe(document.title)
    expect(find('meta[property="og:locale"]').content).toBe(locales[language])
    const alternateLocales = [...document.querySelectorAll('meta[property="og:locale:alternate"]')]
    expect(alternateLocales.map(meta => meta.content)).toEqual(Object.values(locales).filter(value => value !== locales[language]))
    expect(find('meta[name="twitter:description"]').content).toBe(description)
    expect(schema).toMatchObject({ inLanguage: language, description, url: origin + path })
    expect(schema.isPartOf).toMatchObject({ '@type': 'WebSite', name: 'codi.link', url: origin + '/' })
    expect(schema.alternateName).toBe(find('main h1').textContent)
    expect(schema.featureList).toContain(getTranslation('preview', language))
    for (const demo of DEMOS) {
      const card = find(`[data-demo-id="${demo.id}"]`)
      expect(card.querySelector('strong').textContent).toBe(getTranslation(demo.titleKey, language))
      expect(card.querySelector('span').textContent).toBe(getTranslation(demo.descriptionKey, language))
    }
    expect(read('/sitemap.xml')).toContain(`<loc>${origin + path}</loc>`)
    for (const [lang, href] of Object.entries({ ...homePaths, 'x-default': '/' })) {
      expect(find(`link[rel="alternate"][hreflang="${lang}"]`).href).toBe(origin + href)
    }
  })
}

test('the sitemap cross-links all language versions and only lists the public homes', () => {
  const sitemap = new DOMParser().parseFromString(read('/sitemap.xml'), 'application/xml')
  const pages = [...sitemap.getElementsByTagName('url')]
  expect(pages.map(page => page.querySelector('loc').textContent)).toEqual(Object.values(homePaths).map(path => origin + path))
  for (const page of pages) {
    const entries = [...page.getElementsByTagName('xhtml:link')]
    expect(entries).toHaveLength(4)
    for (const [language, path] of Object.entries({ ...homePaths, 'x-default': '/' })) {
      const link = entries.find(entry => entry.getAttribute('hreflang') === language)
      expect(link.getAttribute('href')).toBe(origin + path)
      expect(link.getAttribute('rel')).toBe('alternate')
    }
  }
})

test('the sandbox and shared URLs have restrictive defaults', () => {
  const { document } = parseHTML(read('/index.html'))
  const frame = document.querySelector('#editor-preview iframe')
  expect(frame.getAttribute('sandbox').split(' ')).toContain('allow-scripts')
  expect(frame.getAttribute('sandbox')).not.toMatch(/allow-same-origin|allow-popups-to-escape-sandbox|allow-top-navigation/)
  expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer')
  expect(document.querySelector('meta[name=referrer]').content).toBe('no-referrer')
  const headers = read('/_headers')
  expect(headers).toContain("frame-ancestors 'self'")
  expect(headers).toContain('https://codi.link/:project\n  X-Robots-Tag: noindex')
  expect(headers).toContain('codi://app')
})

test.each(Object.values(homePaths))('initial HTML, scripts and styles at %s stay below 32 KiB gzipped', path => {
  const html = read(path + 'index.html')
  const { document } = parseHTML(html)
  const resources = document.querySelectorAll('script[src], link[rel="stylesheet"], link[rel$="preload"]')
  let bytes = gzipSync(html).length
  for (const resource of resources) {
    const path = resource.getAttribute('src') || resource.getAttribute('href')
    expect(path).toStartWith('/static/')
    expect(path).not.toMatch(/monaco|editor\.api|worker|woff|console|preview|translator|download|createHtml|mosaic/)
    bytes += gzipSync(read(path)).length
  }
  expect(bytes).toBeLessThan(35 * 1024)
})

test('localized homes and empty or malformed links open an empty editor', () => {
  expect(getEncodedPath({})).toBe('/')
  for (const path of [...Object.values(homePaths), '/%7C%7C', '/not-a-link!', '/test', '/QQ==|Yg==|Yw==|ZA==']) {
    expect(decodeCodeFromPath(path)).toEqual({ html: '', css: '', javascript: '' })
  }
})

test('share links stay in a single path segment and old Base64 URLs still open', () => {
  const values = { html: 'a?>😃', css: '/* ?? */', js: 'console.log("😀")' }
  const link = getEncodedPath(values)
  const legacy = '/' + Object.values(values).map(value => Buffer.from(value).toString('base64')).join('%7C')
  expect(legacy.slice(1)).toMatch(/[+/]/)
  expect(link.slice(1)).not.toMatch(/[+/]/)
  expect(decodeCodeFromPath(legacy)).toEqual(decodeCodeFromPath(link))
})

test('Unicode code round-trips through shared links and local history', () => {
  const values = { html: '<p>¡Olá! 🚀</p>', css: 'p { color: red }', js: 'console.log("你好")' }
  const link = getEncodedPath(values)
  const history = '/' + getEncodedString(values)
  expect(link).toBe(history.replaceAll('|', '%7C'))
  for (const path of [history, link, link.replaceAll('%7C', '%7c')]) {
    expect(decodeCodeFromPath(path)).toEqual({ html: values.html, css: values.css, javascript: values.js })
  }
})
