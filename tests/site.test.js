import { expect, test } from 'bun:test'
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
import { parseHTML } from 'linkedom'
import { decodeCodeFromPath, getEncodedPath, getEncodedString } from '../src/utils/url.js'
import { homePaths } from '../src/locales.js'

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
    expect(find('meta[name="robots"]').content).not.toContain('noindex')
    expect(find('link[rel="canonical"]').href).toBe(origin + path)
    expect(find('meta[property="og:url"]').content).toBe(origin + path)
    expect(find('meta[property="og:title"]').content).toBe(document.title)
    expect(find('meta[name="twitter:description"]').content).toBe(description)
    expect(schema).toMatchObject({ inLanguage: language, description, url: origin + path })
    expect(read('/sitemap.xml')).toContain(`<loc>${origin + path}</loc>`)
    for (const [lang, href] of Object.entries({ ...homePaths, 'x-default': '/' })) {
      expect(find(`link[rel="alternate"][hreflang="${lang}"]`).href).toBe(origin + href)
    }
  })
}

test('the initial HTML, scripts and styles stay below 55 KiB gzipped', () => {
  const html = read('/index.html')
  const { document } = parseHTML(html)
  const resources = document.querySelectorAll('script[src], link[rel="stylesheet"], link[rel$="preload"]')
  let bytes = gzipSync(html).length
  for (const resource of resources) {
    const path = resource.getAttribute('src') || resource.getAttribute('href')
    expect(path).toStartWith('/static/')
    expect(path).not.toMatch(/monaco|editor\.api|worker|woff/)
    bytes += gzipSync(read(path)).length
  }
  expect(bytes).toBeLessThan(55 * 1024)
})

test('localized homes and empty or malformed links open an empty editor', () => {
  expect(getEncodedPath({})).toBe('/')
  for (const path of [...Object.values(homePaths), '/%7C%7C', '/not-a-link!']) {
    expect(decodeCodeFromPath(path)).toEqual({ html: '', css: '', javascript: '' })
  }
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
