import { Footer } from '@components/footer'
import { Header } from '@components/web/Header'
import { PublicSession } from '@components/web/session'

export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <PublicSession>
      <main className="relative flex min-h-screen flex-col overflow-x-hidden bg-linear-to-r from-slate-800 to-slate-500 text-slate-200">
        <Header key="header" />
        {children}
        <Footer />
      </main>
    </PublicSession>
  )
}
