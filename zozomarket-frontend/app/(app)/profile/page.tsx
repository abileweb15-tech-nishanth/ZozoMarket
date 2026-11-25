'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { Camera, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { PageHeader, Panel } from '@/components/app/shared'
import { api } from '@/lib/api'
import { clearSession, loadUser, updateSessionUser, type SessionUser } from '@/lib/session'

const ALLOWED_AVATAR_MIMES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp'])
const MAX_AVATAR_BYTES = 5 * 1024 * 1024

export default function ProfilePage() {
  const router = useRouter()
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [user, setUser] = useState<SessionUser | null>(null)
  const [name, setName] = useState('')
  const [workspaceName, setWorkspaceName] = useState('')
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [pending, setPending] = useState(false)
  const [avatarPending, setAvatarPending] = useState(false)
  const [avatarFailed, setAvatarFailed] = useState(false)
  const [deleteOpen, setDeleteOpen] = useState(false)
  const [deletePassword, setDeletePassword] = useState('')
  const [deleteError, setDeleteError] = useState('')
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    const cached = loadUser()
    if (cached) {
      setUser(cached)
      setName(cached.name)
      setWorkspaceName(cached.workspaceName)
    }
    api.auth.me().then((fresh) => {
      setUser(fresh)
      setName(fresh.name)
      setWorkspaceName(fresh.workspaceName)
      updateSessionUser(fresh)
    }).catch((err) => toast.error(err instanceof Error ? err.message : 'Could not load your profile'))
  }, [])

  useEffect(() => {
    setAvatarFailed(false)
  }, [user?.avatarUrl])

  const initials = (user?.name || name || 'You')
    .split(' ')
    .map((part) => part[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase()

  async function handleAvatarChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return

    const validType = file.type
      ? ALLOWED_AVATAR_MIMES.has(file.type.toLowerCase())
      : /\.(png|jpe?g|gif|webp)$/i.test(file.name)
    if (!validType) {
      toast.error('Please select a PNG, JPG, GIF, or WebP image.')
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      toast.error('Profile photo must be 5 MB or smaller.')
      return
    }

    setAvatarPending(true)
    try {
      const fresh = await api.auth.uploadAvatar(file)
      setUser(fresh)
      updateSessionUser(fresh)
      toast.success('Profile photo updated')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload profile photo')
    } finally {
      setAvatarPending(false)
    }
  }

  async function handleAvatarRemove() {
    setAvatarPending(true)
    try {
      const fresh = await api.auth.removeAvatar()
      setUser(fresh)
      updateSessionUser(fresh)
      toast.success('Profile photo removed')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not remove profile photo')
    } finally {
      setAvatarPending(false)
    }
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6 pb-10">
      <PageHeader title="Profile" description="Your account details, workspace identity, and security settings." />
      <Panel
        title="Account & Security"
        description="Update your display name, workspace label, and sign-in password."
      >
        <div className="mb-6 flex flex-wrap items-center gap-4 border-b border-border pb-6">
          <div className="flex size-16 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border bg-accent text-base font-semibold text-accent-foreground">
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
          </div>
          <div className="flex flex-1 flex-col gap-2">
            <div>
              <p className="text-sm font-medium text-foreground">Profile photo</p>
              <p className="text-xs text-muted-foreground">PNG, JPG, GIF, or WebP up to 5 MB. Shown in your account menu.</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/gif,image/webp"
                className="hidden"
                onChange={handleAvatarChange}
              />
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={avatarPending}
                onClick={() => fileInputRef.current?.click()}
              >
                <Camera className="size-3.5" />
                {avatarPending ? 'Uploading…' : user?.avatarUrl ? 'Change photo' : 'Upload photo'}
              </Button>
              {user?.avatarUrl ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={avatarPending}
                  onClick={handleAvatarRemove}
                  className="text-muted-foreground hover:text-destructive"
                >
                  <Trash2 className="size-3.5" />
                  Remove
                </Button>
              ) : null}
            </div>
          </div>
        </div>

        <form
          className="flex flex-col gap-4"
          onSubmit={async (event) => {
            event.preventDefault()
            setPending(true)
            try {
              const fresh = await api.auth.updateProfile({
                name,
                workspaceName,
                ...(newPassword ? { currentPassword, newPassword } : {}),
              })
              setUser(fresh)
              updateSessionUser(fresh)
              setCurrentPassword('')
              setNewPassword('')
              toast.success('Profile saved')
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Could not save your profile')
            } finally {
              setPending(false)
            }
          }}
        >
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-email">Email</Label>
            <Input id="profile-email" value={user?.email ?? ''} disabled />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-name">Name</Label>
            <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} required />
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="profile-workspace">Workspace</Label>
            <Input id="profile-workspace" value={workspaceName} onChange={(e) => setWorkspaceName(e.target.value)} required />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="current-password">Current password</Label>
              <Input id="current-password" type="password" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} autoComplete="current-password" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="new-password">New password</Label>
              <Input id="new-password" type="password" minLength={8} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} autoComplete="new-password" />
            </div>
          </div>
          <Button type="submit" disabled={pending} className="self-start">{pending ? 'Saving…' : 'Save profile'}</Button>
        </form>
      </Panel>

      <Panel title="Delete account" description="This removes your sign-in, this workspace, and the campaigns, contacts, templates, automations, forms, and media in it. That cannot be undone.">
        <Button
          type="button"
          variant="destructive"
          onClick={() => {
            setDeletePassword('')
            setDeleteError('')
            setDeleteOpen(true)
          }}
        >
          Delete account
        </Button>
      </Panel>

      <Dialog open={deleteOpen} onOpenChange={(open) => { if (!deleting) { setDeleteOpen(open); if (!open) setDeleteError('') } }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete your account?</DialogTitle>
            <DialogDescription>
              {user?.email ? `“${user.email}” and the ${user.workspaceName} workspace will be removed.` : 'Your account and workspace will be removed.'} Enter your password to confirm.
            </DialogDescription>
          </DialogHeader>
          <form
            className="flex flex-col gap-4"
            onSubmit={async (event) => {
              event.preventDefault()
              if (!deletePassword) {
                setDeleteError('Enter your password.')
                return
              }
              setDeleting(true)
              setDeleteError('')
              try {
                await api.auth.deleteAccount(deletePassword)
                clearSession()
                toast.success('Account deleted')
                router.replace('/login')
              } catch (err) {
                setDeleteError(err instanceof Error ? err.message : 'Could not delete the account')
              } finally {
                setDeleting(false)
              }
            }}
          >
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="delete-password">Password</Label>
              <Input
                id="delete-password"
                type="password"
                autoComplete="current-password"
                autoFocus
                value={deletePassword}
                aria-invalid={!!deleteError || undefined}
                aria-describedby={deleteError ? 'delete-password-error' : undefined}
                onChange={(event) => {
                  setDeletePassword(event.target.value)
                  if (deleteError) setDeleteError('')
                }}
              />
              {deleteError ? <p id="delete-password-error" className="text-xs text-destructive">{deleteError}</p> : null}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" disabled={deleting} onClick={() => setDeleteOpen(false)}>Cancel</Button>
              <Button type="submit" variant="destructive" disabled={deleting}>{deleting ? 'Deleting…' : 'Delete account'}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
