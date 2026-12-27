import { persist } from 'zustand/middleware'
import { createStore } from 'zustand/vanilla'
import { storage } from './utils/storage.js'

const genId = () => `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`

const useHistoryStore = createStore(
  persist(
    (set, get) => ({
      history: {
        current: null,
        items: []
      },
      updateHistory: ({ key, value }) => {
        set({ history: { ...get().history, [key]: value } })
      },
      // Autosave must never replace a different project when following a link.
      selectSharedProject: pathname => {
        const { history } = get()
        const shared = pathname.slice(1).replace(/%7c/gi, '|').replaceAll('+', '-').replaceAll('/', '_')
        const legacy = shared.replaceAll('-', '+').replaceAll('_', '/')
        const matches = item => item.value === shared || item.value === legacy
        if (history.items.some(item => item.id === history.current && matches(item))) return
        const current = history.items.find(matches)?.id ?? null
        if (current !== history.current) set({ history: { ...history, current } })
      },
      updateHistoryItem: ({ value }) => {
        const id = get().history.current || genId()
        const currentHistory = get().history.items
        const item = currentHistory.find(item => item.id === id)
        const alreadyExists = !!item
        const timestamp = new Date().getTime() / 1000

        if (alreadyExists) {
          if (value === item.value) return

          set({
            history: {
              current: id,
              items: currentHistory.map(item =>
                item.id === id
                  ? { ...item, value, timestamp }
                  : item
              )
            }
          })
        } else {
          const instanceName = 'Untitled'
          const regex = new RegExp(`^${instanceName}(\\(\\d+\\))?$`)
          const newNameItems = currentHistory.filter(item => regex.test(item.name))
          const itemName = newNameItems.length > 0 ? `${instanceName}(${newNameItems.length})` : instanceName
          set({ history: { current: id, items: [...currentHistory, { id, name: itemName, value, timestamp }] } })
        }
      },
      removeHistoryItem: ({ id }) => {
        const { current, items } = get().history
        set({
          history:
          {
            current: current === id
              ? null
              : current,
            items: items.filter(item => item.id !== id)
          }
        })
      },
      updateHistoryItemName: ({ id, prevName, newName }) => {
        const prevNameLower = prevName.toLocaleLowerCase()
        const newNameLower = newName.toLocaleLowerCase()

        if (!newName || prevNameLower === newNameLower) return

        const { items, ...history } = get().history
        const newNameItems = items.filter(item => {
          if (item.id === id) return false
          const name = item.name.toLocaleLowerCase()
          return name === newNameLower ||
            (name.startsWith(newNameLower) && /^\(\d+\)$/.test(name.slice(newNameLower.length)))
        })
        const alreadyExists = newNameItems.length > 0

        let name
        if (alreadyExists) {
          const existingNumbers = newNameItems
            .map(item => {
              const match = item.name.toLocaleLowerCase().match(/\((\d+)\)$/)
              return match ? parseInt(match[1], 10) : 0
            })
            .sort((a, b) => a - b)
          const highestNumber = existingNumbers.length > 0 ? existingNumbers[existingNumbers.length - 1] : 0
          name = `${newName}(${highestNumber + 1})`
        } else {
          name = newName
        }

        set({
          history: {
            ...history,
            items: items.map(item =>
              item.id === id
                ? { ...item, name }
                : item)
          }
        })
      },
      clearHistory: () => set({ history: { current: null, items: [] } })
    }),
    { name: 'history', storage }
  )
)

export const {
  getState: getHistoryState,
  setState: setHistoryState,
  subscribe: subscribeHistory
} = useHistoryStore
