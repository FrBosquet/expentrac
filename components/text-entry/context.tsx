'use client'

import { createContext, useContext } from 'react'

// Whether the server has a model to read texts with.
const TextEntryContext = createContext(false)

export const TextEntryProvider = TextEntryContext.Provider
export const useTextEntryEnabled = () => useContext(TextEntryContext)
