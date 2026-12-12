export const homePaths = { es: '/', en: '/en/', pt: '/pt/' }
export const locales = { es: 'es_ES', en: 'en_US', pt: 'pt_BR' }

export function languageForPath (pathname) {
  return Object.keys(homePaths).find(language => {
    const home = homePaths[language]
    return pathname === home || pathname === home.slice(0, -1) || pathname === home + 'index.html'
  })
}
