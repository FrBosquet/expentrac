'use client'
import { useDarkMode } from '@store/dark-mode'
import { Inter } from 'next/font/google'
import { usePathname } from 'next/navigation'
import { type ReactNode, useLayoutEffect } from 'react'
import { twMerge } from 'tailwind-merge'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  fallback: ['sans-serif']
})

export const RootBody = ({ children }: { children: ReactNode }) => {
  const pathname = usePathname()
  const { darkMode, loadDarkMode } = useDarkMode()

  useLayoutEffect(() => {
    loadDarkMode()
  }, [loadDarkMode])

  const forceDarkMode = pathname.includes('dashboard') ? darkMode : true

  return (
    <body
      className={twMerge(
        inter.variable,
        'font-sans [view-timeline-name: fall] bg-theme-back border-theme-border text-foreground',
        forceDarkMode && 'dark'
      )}
    >
      {children}
    </body>
  )
}
