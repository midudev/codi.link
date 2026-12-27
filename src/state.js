import { persist } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'

import { homePaths, languageForPath } from './locales.js'
import { storage } from './utils/storage.js'
import { DEFAULT_INITIAL_SETTINGS } from './constants/initial-settings'

const useStore = createStore(
  persist(
    (set) => ({
      ...DEFAULT_INITIAL_SETTINGS,
      updateSettings: ({ key, value }) => {
        set({ [key]: value })
      }
    }),
    {
      name: 'appInitialState',
      storage,
      merge (saved, defaults) {
        const locale = languageForPath(window.location.pathname)
        const preferred = Object.hasOwn(homePaths, saved?.language) ? saved.language : defaults.language
        return {
          ...defaults,
          ...saved,
          language: locale && locale !== 'es' ? locale : preferred
        }
      }
    }
  )
)

export const { getState, setState, subscribe } = useStore
