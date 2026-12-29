import { create } from 'zustand'

interface DarkModeStore {
  darkMode: boolean
  loadDarkMode: () => void
  toggleDarkMode: () => void
}

const getPreference = () => {
  const stored = window.localStorage.getItem('darkMode')

  return stored === null
    ? window.matchMedia('(prefers-color-scheme: dark)').matches
    : stored === 'true'
}

// A store rather than a React context: a context that changes while the page is
// still streaming makes React throw away the server HTML below it and render it
// again. The initial value is what the server renders.
export const useDarkMode = create<DarkModeStore>((set, get) => ({
  darkMode: true,
  loadDarkMode: () => {
    set({ darkMode: getPreference() })
  },
  toggleDarkMode: () => {
    const darkMode = !get().darkMode
    window.localStorage.setItem('darkMode', String(darkMode))
    set({ darkMode })
  }
}))
