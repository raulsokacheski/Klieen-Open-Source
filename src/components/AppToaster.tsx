'use client'

import 'sonner/dist/styles.css'
import { Toaster } from 'sonner'
import { useTheme } from '@/components/ThemeProvider'

export function AppToaster() {
  const { theme } = useTheme()

  return (
    <Toaster
      theme={theme}
      position="top-right"
      richColors
      closeButton
      duration={5000}
      offset={20}
      mobileOffset={16}
      visibleToasts={4}
      toastOptions={{
        classNames: {
          toast: 'font-sans shadow-lg',
          title: 'font-semibold',
          description: 'text-on-surface-variant',
        },
      }}
    />
  )
}
