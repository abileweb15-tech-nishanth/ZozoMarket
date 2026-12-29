'use client'

import Link from 'next/link'
import { usePathname, useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { BookOpen, ChevronRight, CircleHelp, Menu, PanelLeft, PanelLeftClose } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger, DropdownMenuGroup,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { findNav } from '@/lib/nav'
import { clearSession, loadUser, type SessionUser } from '@/lib/session'
import { AppSidebar } from './app-sidebar'
import { ApprovalBellButton } from './automation-approval-tray'
import { AssistantTriggerButton } from '@/components/assistant/assistant-trigger-button'
import { ThemeToggle } from './theme-toggle'
import { useSidebar } from './sidebar-provider'

export function AppHeader() {
  const pathname = usePathname()
  const router = useRouter()
  const nav = findNav(pathname)
  const [user, setUser] = useState<SessionUser | null>(null)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const { isOpen, toggle, mobileOpen, setMobileOpen } = useSidebar()

  useEffect(() => {
    const read = () => setUser(loadUser())
    read()
    window.addEventListener('zozo-session', read)
    return () => window.removeEventListener('zozo-session', read)
  }, [])

  useEffect(() => {
    setAvatarFailed(false)
  }, [user?.avatarUrl])

  const initials = (user?.name || 'You').split(' ').map((part) => part[0]).slice(0, 2).join('').toUpperCase()

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-background/95 px-4 backdrop-blur md:px-8">
      {/* Mobile drawer trigger */}
      <Button variant="ghost" size="icon" className="lg:hidden" aria-label="Open navigation" onClick={() => setMobileOpen(true)}>
        <Menu />
      </Button>
      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <AppSidebar onNavigate={() => setMobileOpen(false)} />
        </SheetContent>
      </Sheet>

      {/* Desktop sidebar toggle button */}
      <Button
        variant="ghost"
        size="icon"
        type="button"
        className="hidden size-9 text-muted-foreground hover:text-foreground lg:flex cursor-pointer"
        aria-label={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        title={isOpen ? 'Collapse sidebar' : 'Expand sidebar'}
        onClick={toggle}
      >
        {isOpen ? <PanelLeftClose className="size-5" /> : <PanelLeft className="size-5" />}
      </Button>

      <nav aria-label="Breadcrumb" className="min-w-0">
        <ol className="flex items-center gap-1.5 text-sm">
          {nav && (
            <li className="hidden items-center gap-1.5 text-muted-foreground sm:flex">
              {nav.group} <ChevronRight className="size-3.5" aria-hidden />
            </li>
          )}
          <li className="truncate font-medium" aria-current="page">{nav?.item.label ?? 'ZozoMarket'}</li>
        </ol>
      </nav>

      <div className="ml-auto flex items-center gap-2">
        <span className="hidden max-w-44 truncate rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-medium text-foreground sm:inline">
          {user?.workspaceName ?? 'Workspace'}
        </span>

        <ApprovalBellButton />
        <ThemeToggle />
        <Button
          variant="outline"
          size="sm"
          nativeButton={false}
          render={<Link href="/documentation" target="_blank" rel="noopener noreferrer" />}
          className="hidden h-8 gap-1.5 px-2.5 text-xs sm:inline-flex"
        >
          <BookOpen className="size-3.5" />
          Docs
        </Button>
        <Button
          variant="ghost"
          size="icon"
          nativeButton={false}
          render={<Link href="/documentation" target="_blank" rel="noopener noreferrer" />}
          aria-label="Help & Documentation"
          title="Documentation"
          className="sm:hidden"
        >
          <CircleHelp />
        </Button>

        <AssistantTriggerButton />

        <DropdownMenu>
          <DropdownMenuTrigger render={<button type="button" aria-label="Account menu" className="flex size-8 items-center justify-center overflow-hidden rounded-full border border-border bg-accent text-xs font-semibold text-accent-foreground focus-visible:outline-2 focus-visible:outline-ring" />}>
            {user?.avatarUrl && !avatarFailed ? (
              <img
                src={user.avatarUrl}
                alt={user.name || 'Profile photo'}
                className="size-full object-cover"
                onError={() => setAvatarFailed(true)}
              />
            ) : (
              initials
            )}
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuGroup>
              <DropdownMenuLabel>{user?.name ?? 'Account'} · Owner</DropdownMenuLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem render={<Link href="/profile" />}>Profile</DropdownMenuItem>
            <DropdownMenuItem render={<Link href="/settings" />}>Workspace settings</DropdownMenuItem>
            <DropdownMenuItem onClick={() => { clearSession(); router.replace('/login') }}>Sign out</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}
