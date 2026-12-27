// @ts-check

/**
 * Function to create a debounce function
 * @template {unknown[]} Args
 * @param {(...args: Args) => void} func Function to debounce
 * @param {number | (() => number)} msWait Delay in milliseconds, evaluated on each call
 */
export default function debounce (func, msWait) {
  /** @type {ReturnType<typeof setTimeout> | undefined} */
  let timeout

  /**
   * @this {unknown}
   * @param {Args} args
   */
  function debounced (...args) {
    const context = this
    clearTimeout(timeout)
    timeout = setTimeout(() => {
      timeout = undefined
      func.apply(context, args)
    }, typeof msWait === 'function' ? msWait() : msWait)
  }

  debounced.cancel = () => {
    clearTimeout(timeout)
    timeout = undefined
  }

  /** @param {Args} args */
  debounced.flush = (...args) => {
    clearTimeout(timeout)
    timeout = undefined
    func(...args)
  }

  return debounced
}
