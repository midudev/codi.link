import './css/skypack.css'
import { eventBus, EVENTS } from './events-controller.js'
import debounce from './utils/debounce.js'
import { $ } from './utils/dom.js'
import escapeHTML from 'escape-html'
import { isPackageResult, packageSearchBody } from './utils/packages.js'

const PACKAGE_VIEW_URL = 'https://www.skypack.dev/view'

const $asideBar = $('.aside-bar')
const $searchResults = $('#skypack .search-results')
const $searchResultsList = $('ul', $searchResults)
const $searchResultsMessage = $('#skypack .search-results-message')
const $skypackSearch = $('#skypack input[type="search"]')
const $spinner = $('.spinner', $searchResults)

$skypackSearch.addEventListener('input', debounce(handleSearchInput, 200))

let lastSearchInput = ''
let currentPage = 1
let totalPages = 1
let lastFetchAbortController
let nextPageObserver

async function handleSearchInput () {
  const $searchInput = $skypackSearch

  const searchTerm = $searchInput.value.toLowerCase().trim()

  if (searchTerm === lastSearchInput) return

  nextPageObserver?.disconnect()
  nextPageObserver = null
  lastSearchInput = searchTerm

  if (!searchTerm) return clearSearch()

  await startSearch()
}

function clearSearch () {
  lastFetchAbortController?.abort()
  hideSpinner()
  $searchResultsMessage.textContent = ''
  $searchResults.classList.add('hidden')
}

async function startSearch () {
  $searchResults.classList.remove('hidden')
  $searchResultsList.innerHTML = ''

  $searchResultsMessage.textContent = 'Searching...'

  showSpinner()
  await fetchPackagesAndDisplayResults({ page: 1 })
}

function finishSearch () {
  hideSpinner()
}

async function fetchPackagesAndDisplayResults ({ page = 1 }) {
  lastFetchAbortController?.abort()
  const controller = new window.AbortController()
  lastFetchAbortController = controller

  const [error, fetchResult] = await fetchPackages({
    page,
    abortController: controller,
    packageName: lastSearchInput
  })

  if (controller.signal.aborted) return
  if (error || !Array.isArray(fetchResult?.hits)) {
    $searchResultsMessage.textContent = 'Could not load packages.'
    return finishSearch()
  }

  const {
    page: resultPage,
    hits: results,
    nbPages,
    nbHits: totalCount
  } = fetchResult
  currentPage = resultPage + 1
  totalPages = nbPages

  // microbenchmark: only displays total count at first time
  currentPage === 1 && displayTotalCount(totalCount)

  const packages = results.filter(isPackageResult)
  if (packages.length === 0) return finishSearch()

  displayResults({ results: packages, searchTerm: lastSearchInput })
  if (currentPage >= totalPages) return finishSearch()

  const $loadMoreResultsSentinel =
    $('li:last-child', $searchResultsList)
  createLoadMoreResultsSentinelObserver($loadMoreResultsSentinel)
}

function displayTotalCount (totalCount) {
  const moreResultsSymbol = totalCount === 10_000 ? '+' : ''
  const formattedTotalCount =
    Intl.NumberFormat('es').format(totalCount) + moreResultsSymbol
  $searchResultsMessage.textContent = `${formattedTotalCount} results for "${lastSearchInput}"`
}

async function fetchNextPagePackagesAndDisplayResults () {
  const nextPage = currentPage + 1
  if (nextPage > totalPages) return finishSearch()

  await fetchPackagesAndDisplayResults({ page: nextPage })
}

async function fetchPackages ({ abortController, packageName, page = 1 }) {
  try {
    // Restamos 1 porque la API de Algolia usa índice 0 para la primera página
    const pageIndex = page - 1
    const resultFetch = await window.fetch(
      'https://ofcncog2cu-dsn.algolia.net/1/indexes/npm-search/query?x-algolia-agent=Algolia%20for%20JavaScript%20(3.35.1)%3B%20Browser%20(lite)&x-algolia-application-id=OFCNCOG2CU&x-algolia-api-key=f54e21fa3a2a0160595bb058179bfb1e',
      {
        headers: {
          accept: 'application/json',
          'content-type': 'application/x-www-form-urlencoded'
        },
        referrerPolicy: 'no-referrer',
        body: packageSearchBody(packageName, pageIndex),
        method: 'POST',
        mode: 'cors',
        credentials: 'omit',
        signal: abortController.signal
      }
    )

    if (!resultFetch.ok) throw new Error(`Package search failed: ${resultFetch.status}`)
    const resultFetchJson = await resultFetch.json()
    return [null, resultFetchJson]
  } catch (error) {
    return [error, {}]
  }
}

function displayResults ({ results, searchTerm }) {
  results.forEach((result) => {
    const $li = document.createElement('li')
    $li.title = result.description
    $li.innerHTML = getResultHTML({ result, searchTerm })
    $li.tabIndex = 0

    $li.addEventListener('click', async (e) => {
      const url = getPackageUrl(result)

      if (e.target.className === 'skypack-open') {
        if (e.target.hasAttribute('data-copy')) {
          e.preventDefault()
          navigator.clipboard.writeText(url)
        }
        return
      }

      handlePackageSelected(result.name, url)
    })

    $li.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') handlePackageSelected(result.name, getPackageUrl(result))
    })

    $searchResultsList.appendChild($li)
  })
}

function getResultHTML ({ result, searchTerm }) {
  const resultBadgesHTML = getResultBadgesHTML({ result, searchTerm })

  return `
    <header>
      <strong>${escapeHTML(result.name)}</strong>
      ${resultBadgesHTML}
    </header>
    <section class="skypack-description">${escapeHTML(
      result.description ?? ''
    )}</section>
    <footer>
      <div class="skypack-updated">version: ${escapeHTML(result.version)}</div>
      <div>
        <a tabindex="-1" class="skypack-open" data-copy href="${escapeHTML(getPackageUrl(result))}">copy</a>
        <a tabindex="-1" class="skypack-open" target="_blank" rel="noopener noreferrer" href="${PACKAGE_VIEW_URL}/${escapeHTML(result.name)}">details</a>
      </div>
    </footer>`
}

function getResultBadgesHTML ({ result, searchTerm }) {
  const isPopular = result.popularityScore >= 0.8
  const popularHtml = isPopular
    ? '<div class="skypack-badge popular">popular</div>'
    : ''
  const typescriptHtml = result.hasTypes
    ? '<div class="skypack-badge typescript"></div>'
    : ''
  const deprecatedHtml = result.isDeprecated
    ? '<div class="skypack-badge deprecated">deprecated</div>'
    : ''
  const exactMatchHtml =
    result.name === searchTerm
      ? '<div class="skypack-badge exact-match">exact match</div>'
      : ''
  return `
    <div class="skypack-result-badges">
      ${typescriptHtml}
      ${popularHtml}
      ${deprecatedHtml}
      ${exactMatchHtml}
    </div>`
}

function getPackageUrl (result) {
  return `https://cdn.jsdelivr.net/npm/${result.name}@${result.version}/+esm`
}

function handlePackageSelected (packageName, packageUrl) {
  let parsedName = packageName.split('/').join('-')
  if (parsedName.startsWith('@')) parsedName = parsedName.slice(1)
  eventBus.emit(EVENTS.ADD_SKYPACK_PACKAGE, {
    skypackPackage: parsedName,
    url: packageUrl
  })
}

function createLoadMoreResultsSentinelObserver ($sentinelEl) {
  const handleIntersect = async (entries, observer) => {
    const [entry] = entries
    if (!entry.isIntersecting || observer !== nextPageObserver) return

    observer.disconnect()
    nextPageObserver = null
    await fetchNextPagePackagesAndDisplayResults()
  }

  const observerOptions = {
    root: $asideBar,
    rootMargin: '100%'
  }

  nextPageObserver = new window.IntersectionObserver(
    handleIntersect,
    observerOptions
  )
  nextPageObserver.observe($sentinelEl)
}

function showSpinner () {
  $spinner.removeAttribute('hidden')
}

function hideSpinner () {
  $spinner.setAttribute('hidden', '')
}
