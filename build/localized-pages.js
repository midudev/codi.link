import { DEMOS } from '../src/demos/catalog.js'
import { parseHTML } from 'linkedom'
import { homePaths, languageForPath } from '../src/locales.js'
import setLanguage from '../src/language.js'

const origin = 'https://codi.link'

const alternates = Object.entries({ ...homePaths, 'x-default': homePaths.es })

function renderSitemap () {
  const links = alternates.map(([language, path]) =>
    `    <xhtml:link rel="alternate" hreflang="${language}" href="${origin}${path}" />`
  ).join('\n')
  const pages = Object.values(homePaths).map(path =>
    `  <url>\n    <loc>${origin}${path}</loc>\n${links}\n  </url>`
  ).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${pages}
</urlset>
`
}

function createDemoCard (document, demo) {
  const $item = document.createElement('li')
  const $button = document.createElement('button')
  $button.type = 'button'
  $button.className = 'demo-card'
  $button.dataset.demoId = demo.id
  $button.setAttribute('aria-current', 'false')

  const $title = document.createElement('strong')
  $title.dataset.translate = demo.titleKey

  const $description = document.createElement('span')
  $description.className = 'demo-card-description'
  $description.dataset.translate = demo.descriptionKey

  $button.append($title, $description)
  $item.appendChild($button)
  return $item
}

function renderPage (html, language) {
  const { document } = parseHTML(html)
  document.querySelector('.demos-list').append(...DEMOS.map(demo => createDemoCard(document, demo)))
  setLanguage(language, document)
  for (const [hreflang, path] of alternates) {
    const link = document.createElement('link')
    link.rel = 'alternate'
    link.setAttribute('hreflang', hreflang)
    link.href = origin + path
    document.head.append(link, '\n')
  }
  return document.toString()
}

export default function localizedPages () {
  return {
    name: 'localized-pages',
    configureServer (server) {
      server.middlewares.use('/sitemap.xml', (_, response) => {
        response.setHeader('Content-Type', 'application/xml')
        response.end(renderSitemap())
      })
    },
    transformIndexHtml: {
      order: 'post',
      handler (html, { server, originalUrl }) {
        if (!server) return
        const pathname = new URL(originalUrl, origin).pathname
        return renderPage(html, languageForPath(pathname) || 'es')
      }
    },
    generateBundle: {
      order: 'post',
      handler (_, bundle) {
        const index = bundle['index.html']
        if (!index) return
        this.emitFile({ type: 'asset', fileName: 'sitemap.xml', source: renderSitemap() })
        const html = index.source
        for (const [language, path] of Object.entries(homePaths)) {
          const source = renderPage(html, language)
          if (path === '/') index.source = source
          else this.emitFile({ type: 'asset', fileName: path.slice(1) + 'index.html', source })
        }
      }
    }
  }
}
