'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import {
  Activity,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Sparkles,
  Users,
} from 'lucide-react'
import { AdminGate } from '@/components/app/admin-gate'
import { LogoWithText } from '@/components/app/logo'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { clearSession, loadUser } from '@/lib/session'
import { cn } from '@/lib/utils'

const ADMIN_NAV = [
  { href: '/admin', label: 'Overview', icon: LayoutDashboard, exact: true },
  { href: '/admin/users', label: 'Users & Workspaces', icon: Users },
  { href: '/admin/deliverability', label: 'Deliverability & Logs', icon: Activity },
  { href: '/admin/ai', label: 'AI Management', icon: Sparkles },
  { href: '/admin/settings', label: 'Settings & Audit', icon: Settings },
]

function AdminSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname()

  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div className="flex flex-col gap-3 border-b border-sidebar-border p-4">
        <LogoWithText priority />
        <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/10 px-2.5 py-1.5 text-xs font-semibold text-primary">
          <ShieldCheck className="size-4 shrink-0" />
          <span>Super Admin Console</span>
        </div>
      </div>

      <nav aria-label="Admin Navigation" className="assistant-scroll flex-1 overflow-y-auto px-3 py-4">
        <ul className="flex flex-col gap-1">
          {ADMIN_NAV.map((item) => {
            const active = item.exact
              ? pathname === item.href
              : pathname.startsWith(item.href)
            const Icon = item.icon
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'flex h-9 items-center gap-2.5 rounded-lg px-2.5 text-sm transition-colors',
                    active
                      ? 'bg-accent font-medium text-accent-foreground'
                      : 'text-foreground/80 hover:bg-muted hover:text-foreground'
                  )}
                >
                  <Icon className="size-4 shrink-0" aria-hidden />
                  <span className="truncate">{item.label}</span>
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [userEmail, setUserEmail] = useState<string | null>(null)

  useEffect(() => {
    const syncUser = () => setUserEmail(loadUser()?.email ?? null)
    syncUser()
    window.addEventListener('zozo-session', syncUser)
    return () => window.removeEventListener('zozo-session', syncUser)
  }, [])

  // /admin/login renders standalone without AdminGate or AdminSidebar
  if (pathname === '/admin/login') {
    return <>{children}</>
  }

  const current = ADMIN_NAV.find((n) => (n.exact ? pathname === n.href : pathname.startsWith(n.href)))

  const handleLogout = () => {
    clearSession()
    router.replace('/admin/login')
  }

  return (
    <AdminGate>
      <div className="flex min-h-screen bg-background">
        <aside className="hidden w-60 shrink-0 border-r border-sidebar-border bg-sidebar lg:block">
          <div className="sticky top-0 h-screen">
            <AdminSidebar />
          </div>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-border bg-card/85 px-4 backdrop-blur-md sm:px-6">
            <div className="flex items-center gap-2.5 min-w-0">
              <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open admin menu" onClick={() => setOpen(true)}>
                <Menu className="size-5" />
              </Button>
              <Sheet open={open} onOpenChange={setOpen}>
                <SheetContent side="left" className="w-60 p-0">
                  <SheetTitle className="sr-only">Admin navigation</SheetTitle>
                  <AdminSidebar onNavigate={() => setOpen(false)} />
                </SheetContent>
              </Sheet>
              <span className="text-sm font-medium text-muted-foreground">Admin</span>
              <span className="text-muted-foreground/50">/</span>
              <h1 className="truncate text-sm font-semibold">{current?.label ?? 'Overview'}</h1>
            </div>

            <div className="flex items-center gap-3">
              {userEmail && (
                <span className="hidden text-xs text-muted-foreground sm:inline">
                  {userEmail}
                </span>
              )}
              <Button variant="outline" size="sm" onClick={handleLogout} className="gap-1.5">
                <LogOut className="size-3.5" />
                <span>Sign out</span>
              </Button>
            </div>
          </header>

          <main className="min-w-0 flex-1 overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-[1400px]">{children}</div>
          </main>
        </div>
      </div>
    </AdminGate>
  )
}
