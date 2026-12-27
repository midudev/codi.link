// Access to localStorage itself can throw in private or restricted contexts.
// Keep the in-memory editor usable even when persistence is unavailable.
export const storage = {
  getItem(key) {
    try {
      return JSON.parse(window.localStorage.getItem(key))
    } catch {
      return null
    }
  },
  setItem(key, value) {
    try {
      window.localStorage.setItem(key, JSON.stringify(value))
    } catch {
      console.warn('Could not save local data:', key)
    }
  },
  removeItem(key) {
    try {
      window.localStorage.removeItem(key)
    } catch {
      console.warn('Could not remove local data:', key)
    }
  }
}
