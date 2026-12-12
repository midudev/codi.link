import en from '../language/en.js'
import es from '../language/es.js'
import pt from '../language/pt.js'

const translations = { en, es, pt }

export function getTranslation (key, language = 'en') {
  return translations[language]?.[key] || en[key] || key
}

// Use the same translations for the static HTML and for live language changes.
export function translate (language, root = document) {
  for (const element of root.querySelectorAll('[data-translate]')) {
    const text = getTranslation(element.dataset.translate, language)
    if (element.textContent !== text) element.textContent = text
  }

  for (const element of root.querySelectorAll('[data-translate-placeholder]')) {
    element.setAttribute('placeholder', getTranslation(element.dataset.translatePlaceholder, language))
  }

  for (const element of root.querySelectorAll('[data-translate-aria]')) {
    element.setAttribute('aria-label', getTranslation(element.dataset.translateAria, language))
  }
}
