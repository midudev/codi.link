export const MOBILE_LAYOUT_QUERY = '(max-width: 650px)'

export function getLayoutType (layout) {
  if (typeof layout === 'string' && layout) return layout
  if (layout && typeof layout === 'object' && layout.type) return layout.type
  return 'tabs'
}

export function isNestedLayout (layout) {
  const type = getLayoutType(layout)
  return type === 'default' || type === 'layout-2'
}

export function isMobileLayout () {
  return window.matchMedia(MOBILE_LAYOUT_QUERY).matches
}

export function resolveLayoutType (layout) {
  if (isMobileLayout()) return 'tabs'
  return getLayoutType(layout)
}

export const DEFAULT_RATIOS = {
  top: 0.5,
  bottom: 0.5,
  left: 0.5,
  right: 0.5
}

export function trackRatio (template) {
  if (!template) return 0.5
  const nums = template
    .trim()
    .split(/\s+/)
    .filter(track => track !== '8px')
    .map(track => parseFloat(track))
    .filter(num => !Number.isNaN(num))

  if (nums.length < 2) return 0.5
  const sum = nums[0] + nums[1]
  return sum ? nums[0] / sum : 0.5
}
