import { PrivateHydration } from '@components/dashboard/private-hydration'
import { prefetchDashboard } from '@lib/server/dashboard-prefetch'
import { textEntryEnabled } from '@lib/server/text-entry-model'
import { DashboardLayout } from '@components/NavigationMenu'
import { TextEntryProvider } from '@components/text-entry/context'
import { Toaster } from '@components/ui/sonner'
import { TooltipProvider } from '@components/ui/tooltip'
import { authOptions } from '@lib/auth'
import { hasUser } from '@lib/session'
import { StoreProvider } from '@store'
import { redirect } from 'next/navigation'
import { getServerSession } from 'next-auth'

export const dynamic = 'force-dynamic'
export default async function Layout({
  children
}: {
  children: React.ReactNode
}) {
  const data = await getServerSession(authOptions)
  if (!hasUser(data)) redirect('/')
  const state = await prefetchDashboard(['notifications', 'buckets'])
  return (
    <StoreProvider session={data}>
      <PrivateHydration state={state}>
        <TooltipProvider delayDuration={75}>
          <TextEntryProvider value={textEntryEnabled()}>
            <DashboardLayout>
              <Toaster />
              {children}
            </DashboardLayout>
          </TextEntryProvider>
        </TooltipProvider>
      </PrivateHydration>
    </StoreProvider>
  )
}
