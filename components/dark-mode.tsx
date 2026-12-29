'use client'
import { Button } from '@components/ui/button'
import { useDarkMode } from '@store/dark-mode'
import { Moon, Sun } from 'lucide-react'

export const DarkModeTogle = () => {
  const { darkMode, toggleDarkMode } = useDarkMode()

  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={darkMode ? 'Switch to light theme' : 'Switch to dark theme'}
      onClick={toggleDarkMode}
    >
      {darkMode ? <Moon /> : <Sun />}
    </Button>
  )
}
