import { homePaths, locales } from './locales.js'
import { getTranslation, translate } from './utils/translator.js'

export default function setLanguage (language, page = document) {
  const root = page.documentElement
  if (root.dataset.language === language) return

  root.lang = language
  root.dataset.language = language
  translate(language, page)

  const title = getTranslation('pageTitle', language)
  const description = getTranslation('pageDescription', language)
  const imageAlt = getTranslation('imageAlt', language)
  const canonical = page.querySelector('link[rel="canonical"]')
  const url = new URL(homePaths[language], canonical.href).href
  page.title = title
  canonical.href = url
  page.querySelector('meta[name="description"]').content = description
  page.querySelector('meta[property="og:url"]').content = url
  page.querySelector('meta[property="og:locale"]').content = locales[language]
  for (const [key, content] of Object.entries({ title, description, 'image:alt': imageAlt })) {
    page.querySelector(`meta[property="og:${key}"]`).content = content
    page.querySelector(`meta[name="twitter:${key}"]`).content = content
  }
  const schema = page.querySelector('script[type="application/ld+json"]')
  schema.textContent = JSON.stringify({ ...JSON.parse(schema.textContent), url, description, inLanguage: language })
}
