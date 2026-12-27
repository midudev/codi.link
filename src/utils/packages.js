// These fields appear in generated imports as well as in package links.
const NAME = /^(?:@[\w-][\w.-]*\/)?[\w-][\w.-]*$/
const VERSION = /^\d+\.\d+\.\d+(?:-[\w.-]+)?(?:\+[\w.-]+)?$/

export function isPackageResult(item) {
  return (
    typeof item?.name === 'string' &&
    NAME.test(item.name) &&
    typeof item.version === 'string' &&
    VERSION.test(item.version) &&
    (item.description == null || typeof item.description === 'string')
  )
}

export function packageSearchBody(query, page) {
  const params = new URLSearchParams({
    query,
    page: String(page),
    hitsPerPage: '10',
    // The UI renders plain text. Skip Algolia's duplicate, marked-up fields.
    attributesToHighlight: '[]',
    attributesToSnippet: '[]',
    attributesToRetrieve: JSON.stringify([
      'name',
      'version',
      'description',
      'popularityScore',
      'hasTypes',
      'isDeprecated'
    ]),
    analyticsTags: '["jsdelivr"]',
    facetFilters: 'moduleTypes:esm'
  })
  return JSON.stringify({ params: params.toString() })
}
