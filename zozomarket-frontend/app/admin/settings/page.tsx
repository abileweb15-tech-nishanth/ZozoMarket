'use client'

import { useEffect, useState } from 'react'
import { Eye, Save } from 'lucide-react'
import { PageHeader, Panel } from '@/components/app/shared'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { api, type AdminAuditLog, type AdminPlatformSettings } from '@/lib/api'

export default function AdminSettingsPage() {
  const [settings, setSettings] = useState<AdminPlatformSettings | null>(null)
  const [logs, setLogs] = useState<AdminAuditLog[]>([])
  const [selectedLog, setSelectedLog] = useState<AdminAuditLog | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [savedMsg, setSavedMsg] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    setLoading(true)
    setError(null)
    try {
      const [cfg, audit] = await Promise.all([
        api.admin.settings(),
        api.admin.auditLogs({ pageSize: 30 }),
      ])
      setSettings(cfg)
      setLogs(audit.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load settings')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load()
  }, [])

  const handleSave = async () => {
    if (!settings) return
    setSaving(true)
    setSavedMsg(null)
    setError(null)
    try {
      const updated = await api.admin.updateSettings(settings)
      setSettings(updated)
      setSavedMsg('Platform settings saved.')
      const audit = await api.admin.auditLogs({ pageSize: 30 })
      setLogs(audit.data)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save settings')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Platform Settings & Audit Logs"
        description="Configure global registration, maintenance mode, announcements, and inspect admin actions."
      />

      {error && (
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}
      {savedMsg && (
        <div className="rounded-lg border border-primary/40 bg-primary/10 px-4 py-3 text-sm text-primary">
          {savedMsg}
        </div>
      )}

      <Panel
        title="Global Controls"
        description="Changes take effect immediately across the platform"
        actions={
          <Button size="sm" disabled={saving || !settings} onClick={() => void handleSave()} className="gap-1.5">
            <Save className="size-3.5" />
            Save Settings
          </Button>
        }
      >
        {settings ? (
          <div className="grid gap-5 sm:grid-cols-2">
            <label className="flex items-center justify-between rounded-lg border border-border p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-medium">Allow Public Signups</div>
                <div className="text-xs text-muted-foreground">
                  When disabled, both Sign In (/login) and Create Account (/signup) are blocked for regular users. Super Admin login at /admin/login remains active.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.signupEnabled}
                onChange={(e) => setSettings({ ...settings, signupEnabled: e.target.checked })}
                className="size-4 accent-primary"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-border p-3.5 cursor-pointer">
              <div>
                <div className="text-sm font-medium">Maintenance Mode</div>
                <div className="text-xs text-muted-foreground">
                  Pause access for regular users and display a maintenance screen. Super Admin access remains active.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.maintenanceMode}
                onChange={(e) => setSettings({ ...settings, maintenanceMode: e.target.checked })}
                className="size-4 accent-primary"
              />
            </label>

            <div className="space-y-1.5 sm:col-span-2">
              <Label htmlFor="announcement">Platform Announcement</Label>
              <Input
                id="announcement"
                value={settings.announcement ?? ''}
                onChange={(e) => setSettings({ ...settings, announcement: e.target.value })}
                placeholder="Optional notice shown in the top bar across user workspaces…"
              />
              <p className="text-xs text-muted-foreground">
                When set, this message appears in a compact top strip across all user workspaces (leave blank to hide).
              </p>
            </div>
          </div>
        ) : (
          <div className="py-6 text-sm text-muted-foreground">Loading settings…</div>
        )}
      </Panel>

      <Panel title="Admin Audit Logs" description="Click any entry to view full administrative action details">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="pb-2.5 pr-4 font-medium">Action</th>
                <th className="pb-2.5 pr-4 font-medium">Admin</th>
                <th className="pb-2.5 pr-4 font-medium">Target</th>
                <th className="pb-2.5 pr-4 font-medium">Details</th>
                <th className="pb-2.5 pr-4 text-right font-medium">Time</th>
                <th className="pb-2.5 text-right font-medium">View</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              {logs.map((log) => (
                <tr
                  key={log.id}
                  onClick={() => setSelectedLog(log)}
                  className="cursor-pointer transition-colors hover:bg-muted/40"
                >
                  <td className="py-3 pr-4">
                    <Badge variant="secondary">{log.action}</Badge>
                  </td>
                  <td className="py-3 pr-4 text-xs">{log.adminEmail || '—'}</td>
                  <td className="py-3 pr-4 text-xs">
                    {log.targetType} {log.targetId ? `(${log.targetId.slice(0, 8)}…)` : ''}
                  </td>
                  <td className="py-3 pr-4 font-mono text-xs text-muted-foreground max-w-xs truncate">
                    {JSON.stringify(log.details)}
                  </td>
                  <td className="py-3 pr-4 text-right text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(log.createdAt).toLocaleString()}
                  </td>
                  <td className="py-3 text-right">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedLog(log)
                      }}
                      className="gap-1"
                    >
                      <Eye className="size-3.5" />
                      View
                    </Button>
                  </td>
                </tr>
              ))}
              {!loading && logs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-muted-foreground">
                    No audit log entries yet.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>

      <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
        <DialogContent className="sm:max-w-xl p-6 overflow-hidden">
          <DialogHeader className="min-w-0 pr-8">
            <DialogTitle className="flex flex-wrap items-center gap-2">
              <span>Audit Log Details</span>
              {selectedLog && <Badge variant="secondary">{selectedLog.action}</Badge>}
            </DialogTitle>
            <DialogDescription>
              {selectedLog ? new Date(selectedLog.createdAt).toLocaleString() : ''}
            </DialogDescription>
          </DialogHeader>
          {selectedLog && (
            <div className="min-w-0 space-y-4 text-sm">
              <div className="grid grid-cols-1 gap-3 rounded-lg border border-border bg-muted/20 p-3.5 text-xs sm:grid-cols-2">
                <div className="min-w-0">
                  <p className="text-muted-foreground">Admin</p>
                  <p className="mt-0.5 font-medium text-foreground break-all">{selectedLog.adminEmail || '—'}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">IP Address</p>
                  <p className="mt-0.5 font-mono text-foreground break-all">{selectedLog.ipAddress || '—'}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Target Type</p>
                  <p className="mt-0.5 font-medium text-foreground break-all">{selectedLog.targetType || '—'}</p>
                </div>
                <div className="min-w-0">
                  <p className="text-muted-foreground">Target ID</p>
                  <p className="mt-0.5 font-mono text-foreground break-all">{selectedLog.targetId || '—'}</p>
                </div>
              </div>
              <div className="min-w-0 space-y-1.5">
                <p className="text-xs font-medium text-muted-foreground">Recorded Changes / Details</p>
                <pre className="max-h-64 w-full overflow-auto whitespace-pre-wrap break-words rounded-lg border border-border bg-muted/30 p-3.5 font-mono text-xs leading-relaxed text-foreground">
                  {JSON.stringify(selectedLog.details ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
