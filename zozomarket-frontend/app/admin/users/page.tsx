'use client'

import { useEffect, useState } from 'react'
import { Building2, KeyRound, Search, Shield, Trash2, Users } from 'lucide-react'
import { PageHeader, Panel } from '@/components/app/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, type AdminUser, type AdminWorkspace } from '@/lib/api'
import { loadUser } from '@/lib/session'

export default function AdminUsersPage() {
  const [tab, setTab] = useState<'users' | 'workspaces'>('users')
  const [q, setQ] = useState('')
  const [users, setUsers] = useState<AdminUser[]>([])
  const [usersTotal, setUsersTotal] = useState(0)
  const [usersPage, setUsersPage] = useState(1)
  const [workspaces, setWorkspaces] = useState<AdminWorkspace[]>([])
  const [wsTotal, setWsTotal] = useState(0)
  const [wsPage, setWsPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const [resetUser, setResetUser] = useState<AdminUser | null>(null)
  const [newPassword, setNewPassword] = useState('')

  const currentUserId = loadUser()?.id

  const loadData = async () => {
    setLoading(true)
    setError(null)
    try {
      if (tab === 'users') {
        const res = await api.admin.users({ q: q.trim() || undefined, page: usersPage, pageSize: 20 })
        setUsers(res.data)
        setUsersTotal(res.total)
      } else {
        const res = await api.admin.workspaces({ q: q.trim() || undefined, page: wsPage, pageSize: 20 })
        setWorkspaces(res.data)
        setWsTotal(res.total)
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load data')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void loadData()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab, usersPage, wsPage])

  const toggleUserActive = async (u: AdminUser) => {
    setBusyId(u.id)
    try {
      const updated = await api.admin.updateUser(u.id, { isActive: !u.isActive })
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  const toggleUserRole = async (u: AdminUser) => {
    const nextRole = u.role === 'super_admin' ? 'user' : 'super_admin'
    setBusyId(u.id)
    try {
      const updated = await api.admin.updateUser(u.id, { role: nextRole })
      setUsers((prev) => prev.map((x) => (x.id === u.id ? updated : x)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Role update failed')
    } finally {
      setBusyId(null)
    }
  }

  const handleResetPassword = async () => {
    if (!resetUser || newPassword.length < 8) return
    setBusyId(resetUser.id)
    try {
      await api.admin.updateUser(resetUser.id, { newPassword })
      setResetUser(null)
      setNewPassword('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Password reset failed')
    } finally {
      setBusyId(null)
    }
  }

  const handleDeleteUser = async (u: AdminUser) => {
    if (!confirm(`Delete user ${u.email}? This action cannot be undone.`)) return
    setBusyId(u.id)
    try {
      await api.admin.deleteUser(u.id)
      setUsers((prev) => prev.filter((x) => x.id !== u.id))
      setUsersTotal((t) => Math.max(0, t - 1))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
    } finally {
      setBusyId(null)
    }
  }

  const toggleWorkspaceSuspend = async (ws: AdminWorkspace) => {
    setBusyId(ws.id)
    try {
      const updated = await api.admin.updateWorkspace(ws.id, { isSuspended: !ws.isSuspended })
      setWorkspaces((prev) => prev.map((x) => (x.id === ws.id ? updated : x)))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
    } finally {
      setBusyId(null)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Workspaces"
        description="Manage accounts, roles, and workspace suspension."
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant={tab === 'users' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab('users')}
              className="gap-1.5"
            >
              <Users className="size-3.5" />
              Users ({usersTotal})
            </Button>
            <Button
              variant={tab === 'workspaces' ? 'default' : 'outline'}
              size="sm"
              onClick={() => setTab('workspaces')}
              className="gap-1.5"
            >
              <Building2 className="size-3.5" />
              Workspaces ({wsTotal})
            </Button>
          </div>
        }
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault()
            setUsersPage(1)
            setWsPage(1)
            void loadData()
          }}
          className="mb-4 flex items-center gap-2"
        >
          <div className="relative flex-1 max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={tab === 'users' ? 'Search by email or name…' : 'Search workspace name…'}
              className="pl-9"
            />
          </div>
          <Button type="submit" variant="secondary" size="sm">
            Search
          </Button>
        </form>

        {tab === 'users' ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-4 font-medium">User</th>
                  <th className="pb-2.5 pr-4 font-medium">Workspace</th>
                  <th className="pb-2.5 pr-4 font-medium">Role</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 pr-4 font-medium">Last Login</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{u.name}</div>
                      <div className="text-xs text-muted-foreground">{u.email}</div>
                    </td>
                    <td className="py-3 pr-4">
                      <div>{u.workspaceName}</div>
                      <div className="text-xs text-muted-foreground">
                        {u.awsConfigured ? 'AWS SES configured' : 'AWS not configured'}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={u.role === 'super_admin' ? 'default' : 'secondary'}>
                        {u.role}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={u.isActive ? 'default' : 'destructive'}>
                        {u.isActive ? 'Active' : 'Suspended'}
                      </Badge>
                    </td>
                    <td className="py-3 pr-4 text-xs text-muted-foreground">
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString() : 'Never'}
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={busyId === u.id || u.id === currentUserId}
                          onClick={() => void toggleUserActive(u)}
                        >
                          {u.isActive ? 'Suspend' : 'Activate'}
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={busyId === u.id || u.id === currentUserId}
                          onClick={() => void toggleUserRole(u)}
                          title="Toggle role"
                        >
                          <Shield className="size-3" />
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={busyId === u.id}
                          onClick={() => {
                            setResetUser(u)
                            setNewPassword('')
                          }}
                          title="Reset password"
                        >
                          <KeyRound className="size-3" />
                        </Button>
                        <Button
                          variant="outline"
                          size="xs"
                          disabled={busyId === u.id || u.id === currentUserId}
                          onClick={() => void handleDeleteUser(u)}
                          title="Delete user"
                          className="text-destructive hover:text-destructive"
                        >
                          <Trash2 className="size-3" />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && users.length === 0 && (
                  <tr>
                    <td colSpan={6} className="py-8 text-center text-muted-foreground">
                      No users found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th className="pb-2.5 pr-4 font-medium">Workspace</th>
                  <th className="pb-2.5 pr-4 font-medium">Owner</th>
                  <th className="pb-2.5 pr-4 font-medium">Contacts / Sends</th>
                  <th className="pb-2.5 pr-4 font-medium">Status</th>
                  <th className="pb-2.5 text-right font-medium">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {workspaces.map((ws) => (
                  <tr key={ws.id}>
                    <td className="py-3 pr-4">
                      <div className="font-medium">{ws.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {ws.awsConfigured ? `SES (${ws.awsRegion})` : 'SES not configured'}
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <div>{ws.ownerName || '—'}</div>
                      <div className="text-xs text-muted-foreground">{ws.ownerEmail || '—'}</div>
                    </td>
                    <td className="py-3 pr-4 text-xs tabular-nums">
                      <div>{ws.contactsCount.toLocaleString()} contacts</div>
                      <div className="text-muted-foreground">
                        {ws.campaignsCount} campaigns · {ws.emailsSent.toLocaleString()} sent
                      </div>
                    </td>
                    <td className="py-3 pr-4">
                      <Badge variant={ws.isSuspended ? 'destructive' : 'default'}>
                        {ws.isSuspended ? 'Suspended' : 'Active'}
                      </Badge>
                    </td>
                    <td className="py-3 text-right">
                      <div className="flex justify-end gap-1.5">
                        <Button
                          variant={ws.isSuspended ? 'default' : 'destructive'}
                          size="xs"
                          disabled={busyId === ws.id}
                          onClick={() => void toggleWorkspaceSuspend(ws)}
                        >
                          {ws.isSuspended ? 'Unsuspend' : 'Suspend'}
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
                {!loading && workspaces.length === 0 && (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-muted-foreground">
                      No workspaces found.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        )}
      </Panel>

      <Dialog open={Boolean(resetUser)} onOpenChange={(o) => !o && setResetUser(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reset User Password</DialogTitle>
            <DialogDescription>
              Set a new password for {resetUser?.email}. Minimum 8 characters.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="admin-new-password">New Password</Label>
            <Input
              id="admin-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimum 8 characters"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setResetUser(null)}>
              Cancel
            </Button>
            <Button disabled={newPassword.length < 8 || busyId === resetUser?.id} onClick={() => void handleResetPassword()}>
              Save Password
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
