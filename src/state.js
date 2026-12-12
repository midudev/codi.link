import { persist } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'

import { languageForPath } from './locales.js'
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
      merge (saved, defaults) {
        const locale = languageForPath(window.location.pathname)
        return {
          ...defaults,
          ...saved,
          language: locale && locale !== 'es' ? locale : saved?.language || defaults.language
        }
      }
    }
  )
)

export const { getState, setState, subscribe } = useStore
