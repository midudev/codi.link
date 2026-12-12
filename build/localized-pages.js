import { parseHTML } from 'linkedom'
import { homePaths, languageForPath } from '../src/locales.js'
import setLanguage from '../src/language.js'

const origin = 'https://codi.link'

function renderPage (html, language) {
  const { document } = parseHTML(html)
  setLanguage(language, document)
  for (const [hreflang, path] of Object.entries({ ...homePaths, 'x-default': '/' })) {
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
