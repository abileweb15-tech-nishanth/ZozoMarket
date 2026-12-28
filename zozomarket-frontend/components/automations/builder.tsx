'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { AlertTriangle, ArrowLeft, CheckCircle2, CloudDownload, FastForward, Play, Plus, Radio, RefreshCw, Sparkles, Trash2 } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuGroup, DropdownMenuItem, DropdownMenuLabel,
  DropdownMenuSeparator, DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { ConfirmDialog, Segmented, StatusBadge } from '@/components/app/shared'
import { SegmentSelect } from '@/components/app/segment-select'
import { TagSelect } from '@/components/app/tag-select'
import { api, type ExecutionFlow, type FlowNode, type LeadForm, type NodeExecutionState, type Segment, type Template, type WorkspaceSettings, type WorkspaceTag } from '@/lib/api'
import {
  buildTree, countBranch, defaultStep, deleteUnreachable, ensureTrigger, hasChild, layout, placeAfter,
  removeStep, withEdges, type Graph, type Handle, type StepKind, type TreeNode,
} from '@/lib/automation-tree'
import { cn } from '@/lib/utils'
import { EmailStepSettings } from './email-step'
import { CONDITION_OPTIONS, PICKER, STEP_META, TRIGGERS, summary } from './steps'

type Problems = { byNode: Record<string, string[]>; general: string[] }
const noProblems: Problems = { byNode: {}, general: [] }

export default function AutomationBuilder({ id }: { id: string }) {
  const router = useRouter()
  const [name, setName] = useState('Automation')
  const [status, setStatus] = useState('Draft')
  const [triggerType, setTriggerType] = useState('contact_subscribed')
  const [triggerConfig, setTriggerConfig] = useState<Record<string, string>>({})
  const [graph, setGraph] = useState<Graph>({ nodes: [], edges: [] })
  const [selected, setSelected] = useState<string | null>(null)
  const [moving, setMoving] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<FlowNode | null>(null)
  const [templates, setTemplates] = useState<Template[]>([])
  const [forms, setForms] = useState<LeadForm[]>([])
  const [tags, setTags] = useState<WorkspaceTag[]>([])
  const [segments, setSegments] = useState<Segment[]>([])
  const [workspace, setWorkspace] = useState<WorkspaceSettings | null>(null)
  const [problems, setProblems] = useState<Problems>(noProblems)
  // A brand-new draft is expected to be incomplete, so problems stay hidden until the first save.
  const [showProblems, setShowProblems] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(false)
  const [flow, setFlow] = useState<ExecutionFlow | null>(null)
  const [recentlyPlacedId, setRecentlyPlacedId] = useState<string | null>(null)
  const [removingId, setRemovingId] = useState<string | null>(null)
  const placedTimerRef = useRef<number | null>(null)
  const removeTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (placedTimerRef.current) window.clearTimeout(placedTimerRef.current)
      if (removeTimerRef.current) window.clearTimeout(removeTimerRef.current)
    }
  }, [])

  const triggerPlacedAnimation = (nodeId: string) => {
    if (placedTimerRef.current) window.clearTimeout(placedTimerRef.current)
    setRecentlyPlacedId(nodeId)
    window.requestAnimationFrame(() => {
      const el = document.querySelector(`[data-step="${nodeId}"]`)
      if (el instanceof HTMLElement) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' })
      }
    })
    placedTimerRef.current = window.setTimeout(() => {
      setRecentlyPlacedId((cur) => (cur === nodeId ? null : cur))
    }, 750)
  }

  const refreshFlow = useCallback(async () => {
    try {
      const res = await api.automations.executionFlow(id)
      setFlow(res)
    } catch {
      // ignore
    }
  }, [id])

  useEffect(() => {
    let active = true
    Promise.all([
      api.automations.get(id),
      api.templates.list(),
      api.forms.list(),
      api.workspace.get(),
      api.tags.list().catch(() => [] as WorkspaceTag[]),
      api.segments.list().catch(() => [] as Segment[]),
    ])
      .then(([automation, templateRows, formRows, workspaceRow, tagRows, segmentRows]) => {
        if (!active) return
        const rawType = automation.triggerType || 'contact_subscribed'
        const type = TRIGGERS.some((item) => item.type === rawType) ? rawType : 'contact_subscribed'
        const label = TRIGGERS.find((item) => item.type === type)?.label ?? 'Trigger'
        setName(automation.name)
        setStatus(automation.status)
        setTriggerType(type)
        setTriggerConfig(Object.fromEntries(Object.entries(automation.triggerConfig ?? {}).map(([key, value]) => [key, String(value ?? '')])))
        setGraph(ensureTrigger(withEdges({ nodes: automation.nodes ?? [], edges: automation.edges ?? [] }), label))
        setTemplates(templateRows)
        setForms(formRows)
        setTags(tagRows)
        setSegments(segmentRows)
        setWorkspace(workspaceRow)
        setReady(true)
        setShowProblems(!isUntouchedDraft(automation.status, automation.nodes ?? []))
        void refreshFlow()
        return api.automations.validate(id)
      })
      .then((check) => { if (active && check) setProblems(toProblems(check.problems)) })
      .catch((err: Error) => toast.error(err.message))
    return () => { active = false }
  }, [id])

  useEffect(() => {
    if (!dirty) return
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault() }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  useEffect(() => {
    void refreshFlow()
    const timer = setInterval(() => {
      void refreshFlow()
    }, 4000)
    return () => clearInterval(timer)
  }, [refreshFlow])

  const change = useCallback((next: Graph | ((current: Graph) => Graph)) => {
    setGraph(next)
    setDirty(true)
  }, [])

  const { root, unreachable } = useMemo(() => buildTree(graph), [graph])
  const selectedNode = graph.nodes.find((node) => node.id === selected) ?? null
  const ctx = { triggerType, triggerConfig, templates, forms, segments }

  const patchNode = (nodeId: string, patch: Partial<FlowNode>) => {
    change((current) => ({ ...current, nodes: current.nodes.map((node) => node.id === nodeId ? { ...node, ...patch } : node) }))
    const target = graph.nodes.find((node) => node.id === nodeId)
    if (target && (problems.byNode[nodeId]?.length ?? 0) > 0) {
      const cfg = (patch.config ?? target.config ?? {}) as Record<string, unknown>
      const nextLabel = patch.label !== undefined ? patch.label : target.label
      let resolved = false
      if (target.kind === 'Email') {
        resolved = Boolean(cfg.templateId || (String(cfg.subject || '').trim() && String(cfg.html || cfg.body || '').trim()))
      } else if (target.kind === 'Delay') {
        resolved = cfg.mode === 'until'
          ? Boolean(cfg.until && !Number.isNaN(new Date(String(cfg.until)).getTime()))
          : Number(cfg.amount) > 0 && ['minutes', 'hours', 'days'].includes(String(cfg.unit || ''))
      } else if (target.kind === 'Add tag' || target.kind === 'Remove tag') {
        resolved = Boolean(String(cfg.tag || '').trim())
      } else if (target.kind === 'Condition') {
        const ctype = String(cfg.type || 'opened_previous')
        if (ctype === 'has_tag' || ctype === 'not_has_tag') {
          resolved = Boolean(String(cfg.tag || '').trim())
        } else if (ctype === 'in_segment' || ctype === 'not_in_segment') {
          resolved = Boolean(String(cfg.segmentId || '').trim())
        } else if (ctype === 'field_equals' || ctype === 'field_contains') {
          resolved = Boolean(String(cfg.field || '').trim())
        } else {
          resolved = true
        }
      } else if (target.kind === 'Update field') {
        resolved = Boolean(String(cfg.field || '').trim())
      } else if (target.kind === 'Goal') {
        resolved = Boolean(String(nextLabel || '').trim())
      }
      if (resolved) {
        setProblems((current) => {
          const nextByNode = { ...current.byNode }
          delete nextByNode[nodeId]
          return { ...current, byNode: nextByNode }
        })
      }
    }
  }

  const addStep = (parentId: string, handle: Handle, kind: StepKind) => {
    const step = defaultStep(kind)
    change((current) => placeAfter(current, parentId, handle, step))
    setSelected(step.id)
    triggerPlacedAnimation(step.id)
  }

  const moveHere = (parentId: string, handle: Handle) => {
    const node = graph.nodes.find((item) => item.id === moving)
    if (!node) return
    change((current) => placeAfter(current, parentId, handle, node))
    setMoving(null)
    triggerPlacedAnimation(node.id)
  }

  const removeWithAnimation = (nodeId: string) => {
    if (removeTimerRef.current) window.clearTimeout(removeTimerRef.current)
    setRemovingId(nodeId)
    setSelected(null)
    removeTimerRef.current = window.setTimeout(() => {
      change((current) => removeStep(current, nodeId))
      setRemovingId((cur) => (cur === nodeId ? null : cur))
    }, 180)
  }

  const deleteStep = (node: FlowNode) => {
    if (node.kind === 'Condition' && countBranch(graph, node.id) > 3) {
      setConfirmDelete(node)
      return
    }
    removeWithAnimation(node.id)
  }

  const save = async (): Promise<boolean> => {
    setBusy(true)
    try {
      const laidOut = layout(graph)
      const trigger = TRIGGERS.find((item) => item.type === triggerType)
      const saved = await api.automations.update(id, {
        name: name.trim() || 'Automation',
        trigger: trigger?.label ?? 'Trigger',
        triggerType,
        triggerConfig,
        nodes: laidOut.nodes,
        edges: laidOut.edges,
      })
      setStatus(saved.status)
      setGraph(laidOut)
      setDirty(false)
      const check = await api.automations.validate(id)
      setProblems(toProblems(check.problems))
      setShowProblems(true)
      return true
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not save')
      return false
    } finally {
      setBusy(false)
    }
  }

  const saveDraft = async () => {
    if (await save()) toast.success(status === 'Active' ? 'Saved. New contacts get this version.' : 'Draft saved')
  }

  const skipDelay = async () => {
    try {
      setBusy(true)
      const res = await api.automations.advanceDelay(id)
      toast.success(`Advanced ${res.advanced} waiting step${res.advanced === 1 ? '' : 's'}`)
      await refreshFlow()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not advance delay')
    } finally {
      setBusy(false)
    }
  }

  const simulateOpen = async () => {
    try {
      setBusy(true)
      await api.automations.simulateEvent(id, 'open')
      toast.success('Test open event recorded. Condition check will evaluate to Yes.')
      await refreshFlow()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not simulate open')
    } finally {
      setBusy(false)
    }
  }

  const syncSes = async () => {
    try {
      setBusy(true)
      try {
        await api.automations.pollSqs(id)
      } catch {
        // Fallback gracefully to direct SES sync
      }
      const res = await api.automations.syncSes(id)
      if (res.openedCount > 0) {
        toast.success(`AWS SES detected ${res.openedCount} opened email(s)!`)
      } else {
        toast.info('Checked AWS SQS & SES. No new open events recorded yet.')
      }
      await refreshFlow()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not sync from AWS SES')
    } finally {
      setBusy(false)
    }
  }

  const reRunAutomation = async () => {
    try {
      setBusy(true)
      const res = await api.automations.enrollSubscribers(id, true)
      toast.success(`Restarted automation for ${res.enrolled} subscriber${res.enrolled === 1 ? '' : 's'}!`)
      await refreshFlow()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not re-run automation')
    } finally {
      setBusy(false)
    }
  }

  const activate = async () => {
    if (!(await save())) return
    const check = await api.automations.validate(id).catch((err: Error) => { toast.error(err.message); return null })
    if (!check) return
    if (!check.ok) {
      setProblems(toProblems(check.problems))
      setShowProblems(true)
      toast.error(`Fix ${check.problems.length} problem${check.problems.length === 1 ? '' : 's'} before activating`)
      return
    }
    try {
      setStatus((await api.automations.activate(id)).status)
      toast.success('Automation is live and subscribers enrolled')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not activate')
    }
  }

  const pause = async () => {
    try {
      setStatus((await api.automations.pause(id)).status)
      toast.success('Automation paused. Waiting contacts stay where they are.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not pause')
    }
  }

  const leave = (href: string) => {
    if (dirty && !window.confirm('You have unsaved changes. Leave without saving?')) return
    router.push(href)
  }

  if (!ready) return <p className="p-6 text-sm text-muted-foreground">Loading automation…</p>

  const visibleProblems = showProblems ? problems : noProblems
  const problemCount = Object.values(visibleProblems.byNode).reduce((sum, list) => sum + list.length, 0) + visibleProblems.general.length

  return (
    <div className="-mx-4 -my-6 flex min-h-[calc(100dvh-4rem)] flex-col md:-mx-8 md:-my-8">
      <div className="sticky top-16 z-20 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <Button variant="ghost" size="icon" aria-label="Back to automations" onClick={() => leave('/email/automations')}><ArrowLeft /></Button>
        <Input aria-label="Automation name" value={name} onChange={(event) => { setName(event.target.value); setDirty(true) }} className="h-9 max-w-xs font-medium" />
        <StatusBadge status={status} />
        {dirty && <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><span className="size-2 rounded-full bg-amber-500" aria-hidden /> Unsaved changes</span>}
        <div className="ml-auto flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => leave(`/email/automations/${id}/activity`)}>Activity</Button>
          {status === 'Active' && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={async () => {
                try {
                  setBusy(true)
                  const res = await api.automations.enrollSubscribers(id)
                  toast.success(`Enrolled ${res.enrolled} subscriber${res.enrolled === 1 ? '' : 's'}`)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Could not enroll subscribers')
                } finally {
                  setBusy(false)
                }
              }}
            >
              Enroll subscribers
            </Button>
          )}
          <Button variant="outline" disabled={busy} onClick={() => { void saveDraft() }}>{status === 'Active' ? 'Save changes' : 'Save draft'}</Button>
          {status === 'Active'
            ? <Button variant="outline" onClick={() => { void pause() }}>Pause</Button>
            : <Button disabled={busy} onClick={() => { void activate() }}>Activate</Button>}
        </div>
      </div>

      {(status === 'Active' || (flow && (flow.activeCount > 0 || flow.completedCount > 0 || flow.enrolledCount > 0))) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-card px-4 py-2 text-xs text-foreground">
          <div className="flex flex-wrap items-center gap-2.5">
            <span className={cn('size-2 rounded-full', status === 'Active' ? 'bg-success' : 'bg-warning')} />
            <span className="font-medium">{status === 'Active' ? 'This automation is live.' : `Automation is ${status.toLowerCase()}.`}</span>
            {flow?.latestMessage && (
              <span className={cn(
                'inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium',
                flow.latestMessage.isOpened
                  ? 'border-success/30 bg-success/10 text-success'
                  : 'border-warning/30 bg-warning/10 text-warning'
              )}>
                {flow.latestMessage.isOpened ? (
                  <>
                    <CheckCircle2 className="size-3" />
                    <span>Human Open Confirmed ({flow.latestMessage.openCount || 1} opens)</span>
                  </>
                ) : flow.latestMessage.isBotSuspected ? (
                  <>
                    <AlertTriangle className="size-3" />
                    <span>Bot Scan Filtered (&lt; 5s) &middot; Waiting for Human</span>
                  </>
                ) : (
                  <>
                    <Radio className="size-3" />
                    <span>SES: Waiting for open ({flow.latestMessage.toEmail})</span>
                  </>
                )}
              </span>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => void refreshFlow()}>
              <RefreshCw className="size-3" /> Refresh flow
            </Button>
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => void syncSes()}>
              <CloudDownload className="size-3" /> Sync AWS SES
            </Button>
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => void simulateOpen()}>
              <Sparkles className="size-3" /> Simulate email open
            </Button>
            {flow && Object.values(flow.nodeStates).some((s) => s.isCurrent) && (
              <Button size="sm" variant="default" className="h-8 gap-1.5 text-xs" onClick={() => void skipDelay()}>
                <FastForward className="size-3" /> Skip delay &amp; advance
              </Button>
            )}
            <Button size="sm" variant="outline" className="h-8 gap-1.5 text-xs" onClick={() => void reRunAutomation()}>
              <Play className="size-3" /> Re-run flow
            </Button>
          </div>
        </div>
      )}
      {problemCount > 0 && (
        <div className="border-b border-destructive/20 bg-destructive/10 px-4 py-2 text-sm text-destructive">
          <p className="flex items-center gap-1.5 font-medium"><AlertTriangle className="size-4" aria-hidden /> {problemCount} thing{problemCount === 1 ? '' : 's'} to fix before this can go live</p>
          {visibleProblems.general.map((message) => <p key={message} className="ml-5 text-xs">{message}</p>)}
        </div>
      )}
      {moving && (
        <p className="flex items-center gap-3 border-b border-warning/30 bg-warning/10 px-4 py-2 text-sm text-warning">
          Click a + to place this step.
          <Button size="sm" variant="outline" onClick={() => setMoving(null)}>Cancel</Button>
        </p>
      )}

      <div className="flex-1 overflow-auto bg-muted/40 px-4 py-8" style={{ backgroundImage: 'radial-gradient(circle, var(--border) 1px, transparent 1px)', backgroundSize: '20px 20px' }}>
        {unreachable.length > 0 && (
          <div className="mx-auto mb-8 max-w-xl rounded-xl border border-dashed border-amber-400 bg-background p-4">
            <p className="text-sm font-medium">Unconnected steps</p>
            <p className="mb-3 text-xs text-muted-foreground">These steps are not on any path from the trigger, so nobody reaches them. Move each one onto the flow or delete it.</p>
            <ul className="flex flex-col gap-2">
              {unreachable.map((node) => (
                <li key={node.id} className="flex items-center gap-2 text-sm">
                  <span className="flex-1 truncate">{STEP_META[node.kind]?.title ?? node.kind}: {summary(node, ctx)}</span>
                  <Button size="sm" variant="outline" onClick={() => setMoving(node.id)}>Move onto the flow</Button>
                  <Button size="sm" variant="ghost" aria-label={`Delete ${node.label}`} onClick={() => change((current) => deleteUnreachable(current, node.id))}><Trash2 /></Button>
                </li>
              ))}
            </ul>
          </div>
        )}
        <div className="flex min-w-max justify-center">
          {root && (
            <Branch
              tree={root}
              ctx={ctx}
              selected={selected}
              problems={visibleProblems.byNode}
              graph={graph}
              moving={moving}
              flow={flow}
              recentlyPlacedId={recentlyPlacedId}
              removingId={removingId}
              onSelect={setSelected}
              onAdd={addStep}
              onMove={moveHere}
            />
          )}
        </div>
      </div>

      <Sheet open={!!selectedNode} onOpenChange={(open) => { if (!open) setSelected(null) }}>
        <SheetContent className="w-full overflow-y-auto sm:max-w-md">
          {selectedNode && (
            <>
              <SheetHeader className="border-b border-border">
                <SheetTitle>{STEP_META[selectedNode.kind]?.title ?? selectedNode.kind}</SheetTitle>
                <SheetDescription>{STEP_META[selectedNode.kind]?.hint}</SheetDescription>
              </SheetHeader>
              <div className="flex flex-col gap-4 px-4 pb-6">
                {(visibleProblems.byNode[selectedNode.id] ?? []).map((message) => (
                  <p key={message} className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-sm text-amber-800 dark:text-amber-300">{message}</p>
                ))}
                {selectedNode.kind !== 'Trigger' && selectedNode.kind !== 'End' && (
                  <Field label="Step name">
                    <Input value={selectedNode.label} onChange={(event) => patchNode(selectedNode.id, { label: event.target.value })} />
                  </Field>
                )}
                <StepSettings
                  automationId={id}
                  node={selectedNode}
                  triggerType={triggerType}
                  triggerConfig={triggerConfig}
                  templates={templates}
                  forms={forms}
                  tags={tags}
                  segments={segments}
                  workspace={workspace}
                  onTagsChanged={setTags}
                  onTriggerType={(value) => {
                    setTriggerType(value)
                    setTriggerConfig({})
                    patchNode(selectedNode.id, { label: TRIGGERS.find((item) => item.type === value)?.label ?? 'Trigger' })
                  }}
                  onTriggerConfig={(value) => { setTriggerConfig(value); setDirty(true) }}
                  onConfig={(config) => patchNode(selectedNode.id, { config })}
                  onTemplateCreated={(template) => setTemplates((current) => [template, ...current])}
                  saveDraft={save}
                />
                {selectedNode.kind !== 'Trigger' && (
                  <Button variant="outline" className="mt-2 text-destructive" onClick={() => deleteStep(selectedNode)}>
                    <Trash2 /> {selectedNode.kind === 'Condition' ? 'Delete this condition and both branches' : 'Delete step'}
                  </Button>
                )}
              </div>
            </>
          )}
        </SheetContent>
      </Sheet>

      <ConfirmDialog
        open={!!confirmDelete}
        onOpenChange={(open) => { if (!open) setConfirmDelete(null) }}
        title="Delete this condition?"
        description="The Yes and No branches and every step in them will be removed."
        onConfirm={async () => {
          if (!confirmDelete) return
          removeWithAnimation(confirmDelete.id)
        }}
      />
    </div>
  )
}

function isUntouchedDraft(status: string, nodes: FlowNode[]) {
  if (status !== 'Draft') return false
  return nodes
    .filter((node) => node.kind === 'Email')
    .every((node) => {
      const config = (node.config ?? {}) as Record<string, unknown>
      return !config.templateId && !config.html && !config.body
    })
}

function toProblems(list: { nodeId: string | null; message: string }[]): Problems {
  const byNode: Record<string, string[]> = {}
  const general: string[] = []
  list.forEach((problem) => {
    if (problem.nodeId) (byNode[problem.nodeId] ??= []).push(problem.message)
    else general.push(problem.message)
  })
  return { byNode, general }
}

type Ctx = Parameters<typeof summary>[1]

function Branch({ tree, ctx, selected, problems, graph, moving, flow, recentlyPlacedId, removingId, onSelect, onAdd, onMove }: {
  tree: TreeNode
  ctx: Ctx
  selected: string | null
  problems: Record<string, string[]>
  graph: Graph
  moving: string | null
  flow: ExecutionFlow | null
  recentlyPlacedId: string | null
  removingId: string | null
  onSelect: (id: string) => void
  onAdd: (parentId: string, handle: Handle, kind: StepKind) => void
  onMove: (parentId: string, handle: Handle) => void
}) {
  const node = tree.node
  const shared = { ctx, selected, problems, graph, moving, flow, recentlyPlacedId, removingId, onSelect, onAdd, onMove }
  const isRecentlyPlaced = recentlyPlacedId === node.id
  const isRemoving = removingId === node.id
  const plus = (handle: Handle) => (
    <AddButton
      canEnd={!hasChild(graph, node.id, handle)}
      moving={!!moving}
      onAdd={(kind) => onAdd(node.id, handle, kind)}
      onMove={() => onMove(node.id, handle)}
    />
  )

  return (
    <div className={cn('flex flex-col items-center', isRecentlyPlaced && 'animate-automation-slot-expand')}>
      <StepCard
        node={node}
        text={summary(node, ctx)}
        active={selected === node.id}
        problems={problems[node.id]}
        flowState={flow?.nodeStates[node.id]}
        isRecentlyPlaced={isRecentlyPlaced}
        isRemoving={isRemoving}
        onClick={() => onSelect(node.id)}
      />
      {node.kind === 'Condition' ? (
        <>
          <Line active={flow?.nodeStates[node.id]?.isCompleted} animate={isRecentlyPlaced} />
          <div className="relative flex gap-10">
            <div aria-hidden className="absolute top-0 right-[25%] left-[25%] h-px bg-border" />
            {(['true', 'false'] as const).map((handle) => {
              const child = handle === 'true' ? tree.yes : tree.no
              const conditionState = flow?.nodeStates[node.id]
              const outcome = conditionState?.conditionOutcome
              const isTaken = outcome === handle
              const isNotTaken = outcome && outcome !== handle
              return (
                <div key={handle} className={cn('flex min-w-72 flex-col items-center transition-opacity', isNotTaken && 'opacity-35')}>
                  <Line active={isTaken} animate={isRecentlyPlaced} />
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-xs font-semibold transition',
                      handle === 'true'
                        ? isTaken
                          ? 'bg-emerald-500 text-white shadow-md ring-2 ring-emerald-400'
                          : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                        : isTaken
                        ? 'bg-rose-500 text-white shadow-md ring-2 ring-rose-400'
                        : 'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300',
                    )}
                  >
                    {handle === 'true' ? 'Yes' : 'No'}
                    {typeof conditionState?.trueCount === 'number' && (conditionState.trueCount + conditionState.falseCount) > 0 && (
                      <span className="ml-1 text-[10px] opacity-80">
                        ({handle === 'true' ? conditionState.trueCount : conditionState.falseCount})
                      </span>
                    )}
                    {isTaken && ' ✓'}
                  </span>
                  <Line active={isTaken} animate={isRecentlyPlaced} />
                  {plus(handle)}
                  {child && (<><Line active={isTaken} animate={recentlyPlacedId === child.node.id} /><Branch tree={child} {...shared} /></>)}
                </div>
              )
            })}
          </div>
        </>
      ) : node.kind !== 'End' ? (
        <>
          <Line active={flow?.nodeStates[node.id]?.isCompleted || flow?.nodeStates[node.id]?.isCurrent} animate={isRecentlyPlaced} />
          {plus(null)}
          {tree.next && (<><Line active={flow?.nodeStates[node.id]?.isCompleted} animate={recentlyPlacedId === tree.next.node.id} /><Branch tree={tree.next} {...shared} /></>)}
        </>
      ) : null}
    </div>
  )
}

function Line({ active, animate }: { active?: boolean; animate?: boolean }) {
  return (
    <div
      aria-hidden
      className={cn(
        'h-6 w-px transition-colors',
        active ? 'bg-emerald-500 dark:bg-emerald-400' : 'bg-border',
        animate && 'animate-automation-line-grow',
      )}
    />
  )
}

function StepCard({
  node,
  text,
  active,
  problems,
  flowState,
  isRecentlyPlaced,
  isRemoving,
  onClick,
}: {
  node: FlowNode
  text: string
  active: boolean
  problems?: string[]
  flowState?: NodeExecutionState
  isRecentlyPlaced?: boolean
  isRemoving?: boolean
  onClick: () => void
}) {
  const meta = STEP_META[node.kind] ?? STEP_META.End
  const Icon = meta.icon
  const title = node.kind === 'Trigger' || node.kind === 'End' ? meta.title : node.label || meta.title
  const isCurrent = flowState?.isCurrent
  const isCompleted = flowState?.isCompleted && !isCurrent

  return (
    <button
      type="button"
      onClick={onClick}
      data-step={node.id}
      className={cn(
        'relative flex w-72 items-start gap-3 rounded-xl border bg-card p-3.5 text-left shadow-xs transition-all duration-200 ease-out hover:-translate-y-0.5 hover:shadow-sm focus-visible:outline-2 focus-visible:outline-ring',
        isCurrent
          ? 'border-primary ring-2 ring-primary/25'
          : active
          ? 'border-primary ring-2 ring-primary/20'
          : isCompleted
          ? 'border-success/50'
          : 'border-border hover:border-foreground/30',
        problems?.length && 'border-destructive',
        isRecentlyPlaced && 'animate-automation-step-enter',
        isRemoving && 'animate-automation-step-exit pointer-events-none',
      )}
    >
      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-lg', meta.tone)}>
        <Icon className="size-4" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center justify-between gap-2 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">
          <span>{meta.title}</span>
          {isCurrent && (
            <span className="inline-flex items-center gap-1 rounded-md bg-primary/15 px-1.5 py-0.5 text-[10px] font-semibold text-primary normal-case">
              <span className="size-1.5 rounded-full bg-primary" /> Active
            </span>
          )}
          {isCompleted && (
            <span className="inline-flex items-center gap-1 rounded-md bg-success/10 px-1.5 py-0.5 text-[10px] font-semibold text-success normal-case">
              <CheckCircle2 className="size-3" /> Done{flowState.completedCount > 1 ? ` (${flowState.completedCount})` : ''}
            </span>
          )}
        </span>
        <span className="mt-0.5 block truncate text-sm font-medium text-foreground">{title}</span>
        <span className="block truncate text-xs text-muted-foreground">{text}</span>
        {flowState?.conditionOutcome && (
          <span className={cn('mt-1 block text-[11px] font-semibold', flowState.conditionOutcome === 'true' ? 'text-success' : 'text-destructive')}>
            Outcome: {flowState.conditionOutcome === 'true' ? 'Yes' : 'No'}
          </span>
        )}
        {isCurrent && flowState?.nextRunAt && (
          <span className="mt-1 block text-[11px] font-medium text-warning">
            Waiting until {new Date(flowState.nextRunAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </span>
        )}
      </span>
      {!!problems?.length && (
        <span
          className="absolute -top-2 -right-2 flex size-5 items-center justify-center rounded-full bg-destructive text-[11px] font-bold text-white shadow-xs"
          title={problems.join(' ')}
        >
          {problems.length}
        </span>
      )}
    </button>
  )
}

function AddButton({ canEnd, moving, onAdd, onMove }: { canEnd: boolean; moving: boolean; onAdd: (kind: StepKind) => void; onMove: () => void }) {
  if (moving) {
    return (
      <button type="button" onClick={onMove} className="flex h-8 items-center gap-1 rounded-full border-2 border-dashed border-primary bg-background px-3 text-xs font-medium text-primary">
        <Plus className="size-3.5" aria-hidden /> Move here
      </button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={<button type="button" aria-label="Add a step" className="flex size-8 items-center justify-center rounded-full border border-border bg-background text-muted-foreground shadow-sm transition-all duration-200 ease-out hover:scale-110 hover:border-primary hover:bg-primary/10 hover:text-primary active:scale-95 focus-visible:outline-2 focus-visible:outline-ring" />}
      >
        <Plus className="size-4" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="center" className="w-64">
        {PICKER.map((section, index) => (
          <div key={section.group}>
            {index > 0 && <DropdownMenuSeparator />}
            <DropdownMenuGroup>
              <DropdownMenuLabel>{section.group}</DropdownMenuLabel>
              {section.kinds.map((kind) => {
                const meta = STEP_META[kind]
                const Icon = meta.icon
                const blocked = kind === 'End' && !canEnd
                return (
                  <DropdownMenuItem key={kind} disabled={blocked} onClick={() => onAdd(kind)}>
                    <Icon aria-hidden />
                    <span className="flex flex-col">
                      <span>{meta.title}</span>
                      <span className="text-xs text-muted-foreground">{blocked ? 'Only at the end of a path' : meta.hint}</span>
                    </span>
                  </DropdownMenuItem>
                )
              })}
            </DropdownMenuGroup>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return <label className="flex flex-col gap-1.5 text-sm font-medium">{label}{children}</label>
}

const selectClass = 'h-9 rounded-lg border border-input bg-background px-3 text-sm'
const DELAY_MODES = ['For a duration', 'Until a date & time'] as const

/** ISO (UTC) -> value for <input type="datetime-local"> in the browser's local time. */
function toLocalInput(iso: string) {
  if (!iso) return ''
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function StepSettings({ automationId, node, triggerType, triggerConfig, templates, forms, tags, segments, workspace, onTagsChanged, onTriggerType, onTriggerConfig, onConfig, onTemplateCreated, saveDraft }: {
  automationId: string
  node: FlowNode
  triggerType: string
  triggerConfig: Record<string, string>
  templates: Template[]
  forms: LeadForm[]
  tags: WorkspaceTag[]
  segments: Segment[]
  workspace: WorkspaceSettings | null
  onTagsChanged: (next: WorkspaceTag[]) => void
  onTriggerType: (value: string) => void
  onTriggerConfig: (value: Record<string, string>) => void
  onConfig: (config: Record<string, unknown>) => void
  onTemplateCreated: (template: Template) => void
  saveDraft: () => Promise<boolean>
}) {
  const config = node.config as Record<string, string | number | undefined>
  const set = (key: string, value: string | number) => onConfig({ ...node.config, [key]: value })

  switch (node.kind) {
    case 'Trigger':
      return (
        <>
          <Field label="Start when">
            <select className={selectClass} value={triggerType} onChange={(event) => onTriggerType(event.target.value)}>
              {TRIGGERS.map((item) => <option key={item.type} value={item.type}>{item.label}</option>)}
            </select>
          </Field>
          {(triggerType === 'tag_added' || triggerType === 'tag_removed') && (
            <Field label="Tag">
              <TagSelect
                tags={tags}
                onTagsChanged={onTagsChanged}
                value={triggerConfig.tag ?? ''}
                emptyLabel="Any tag"
                placeholder="Any tag"
                onChange={(tag) => onTriggerConfig({ ...triggerConfig, tag })}
              />
            </Field>
          )}
          {triggerType === 'list_added' && (
            <Field label="List / Segment">
              <SegmentSelect
                segments={segments}
                value={triggerConfig.segmentId ?? ''}
                emptyLabel="Any list / segment"
                placeholder="Any list / segment"
                onChange={(segmentId) => onTriggerConfig({ ...triggerConfig, segmentId })}
              />
            </Field>
          )}
          {triggerType === 'link_clicked' && (
            <Field label="URL contains (optional)">
              <Input
                value={triggerConfig.urlContains ?? ''}
                placeholder="Leave blank for any link, or e.g. /pricing"
                onChange={(event) => onTriggerConfig({ ...triggerConfig, urlContains: event.target.value })}
              />
            </Field>
          )}
          {triggerType === 'form_submitted' && (
            <Field label="Form">
              <select className={selectClass} value={triggerConfig.formId ?? ''} onChange={(event) => onTriggerConfig({ ...triggerConfig, formId: event.target.value })}>
                <option value="">Any form</option>
                {forms.map((form) => <option key={form.id} value={form.id}>{form.name}</option>)}
              </select>
            </Field>
          )}
          <p className="text-xs text-muted-foreground">Each matching contact enters this automation once.</p>
        </>
      )
    case 'Email':
      return (
        <EmailStepSettings
          automationId={automationId}
          node={node}
          templates={templates}
          workspace={workspace}
          onConfig={onConfig}
          onTemplateCreated={onTemplateCreated}
          saveDraft={saveDraft}
        />
      )
    case 'Delay': {
      const untilMode = config.mode === 'until'
      const untilIso = typeof config.until === 'string' ? config.until : ''
      const untilDate = untilIso ? new Date(untilIso) : null
      const untilPast = !!untilDate && !Number.isNaN(untilDate.getTime()) && untilDate.getTime() < Date.now()
      return (
        <div className="flex flex-col gap-3">
          <Segmented
            label="Wait type"
            value={untilMode ? 'Until a date & time' : 'For a duration'}
            options={DELAY_MODES}
            onChange={(value) => onConfig(value === 'Until a date & time'
              ? { ...node.config, mode: 'until', until: untilIso }
              : { ...node.config, mode: 'duration', amount: Number(config.amount ?? 1) || 1, unit: String(config.unit ?? 'days') })}
          />
          {untilMode ? (
            <Field label="Wait until">
              <Input
                type="datetime-local"
                value={toLocalInput(untilIso)}
                onChange={(event) => set('until', event.target.value ? new Date(event.target.value).toISOString() : '')}
              />
              <p className="text-xs text-muted-foreground">
                Uses your local time ({Intl.DateTimeFormat().resolvedOptions().timeZone}). Contacts who reach this step after this time continue right away.
              </p>
              {untilPast && <p className="text-xs text-amber-600">This date has already passed.</p>}
            </Field>
          ) : (
            <div className="grid grid-cols-2 gap-3">
              <Field label="Wait for">
                <Input type="number" min={1} value={Number(config.amount ?? 1)} onChange={(event) => set('amount', Math.max(0, Number(event.target.value)))} />
              </Field>
              <Field label="Unit">
                <select className={selectClass} value={String(config.unit ?? 'days')} onChange={(event) => set('unit', event.target.value)}>
                  <option value="minutes">Minutes</option>
                  <option value="hours">Hours</option>
                  <option value="days">Days</option>
                </select>
              </Field>
            </div>
          )}
        </div>
      )
    }
    case 'Condition': {
      const stdCondFields = ['name', 'email', 'source', 'status']
      const condField = config.field === undefined ? 'name' : String(config.field)
      const isCustomCondField =
        config.fieldMode === 'custom' || (condField !== '' && !stdCondFields.includes(condField))
      return (
        <>
          <Field label="Check whether the contact">
            <select
              className={selectClass}
              value={String(config.type ?? 'opened_previous')}
              onChange={(event) => {
                const nextType = event.target.value
                if (nextType === 'field_equals' || nextType === 'field_contains') {
                  onConfig({
                    ...node.config,
                    type: nextType,
                    field: String(config.field || 'name'),
                  })
                } else {
                  set('type', nextType)
                }
              }}
            >
              {CONDITION_OPTIONS.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
            </select>
          </Field>
          {(config.type === 'has_tag' || config.type === 'not_has_tag') && (
            <Field label="Tag">
              <TagSelect
                tags={tags}
                onTagsChanged={onTagsChanged}
                value={String(config.tag ?? '')}
                placeholder="Choose or create a tag…"
                onChange={(tag) => set('tag', tag)}
              />
            </Field>
          )}
          {(config.type === 'in_segment' || config.type === 'not_in_segment') && (
            <Field label="List / Segment">
              <SegmentSelect
                segments={segments}
                value={String(config.segmentId ?? '')}
                placeholder="Choose a list / segment…"
                onChange={(segmentId) => set('segmentId', segmentId)}
              />
            </Field>
          )}
          {(config.type === 'field_equals' || config.type === 'field_contains') && (
            <div className="space-y-3">
              <Field label="Contact field">
                <select
                  className={selectClass}
                  value={isCustomCondField ? '_custom' : (condField || 'name')}
                  onChange={(event) => {
                    const next = event.target.value
                    if (next === '_custom') {
                      onConfig({
                        ...node.config,
                        fieldMode: 'custom',
                        field: stdCondFields.includes(condField) ? '' : condField,
                      })
                    } else {
                      onConfig({
                        ...node.config,
                        fieldMode: 'standard',
                        field: next,
                      })
                    }
                  }}
                >
                  <option value="name">Name</option>
                  <option value="email">Email</option>
                  <option value="source">Source</option>
                  <option value="status">Status</option>
                  <option value="_custom">Custom attribute…</option>
                </select>
              </Field>
              {isCustomCondField && (
                <Field label="Custom attribute key">
                  <Input
                    value={condField}
                    placeholder="e.g. company, plan, city"
                    onChange={(event) =>
                      onConfig({
                        ...node.config,
                        fieldMode: 'custom',
                        field: event.target.value,
                      })
                    }
                  />
                </Field>
              )}
              <Field label="Expected value">
                <Input
                  value={String(config.value ?? '')}
                  placeholder="Value to match (case-insensitive)"
                  onChange={(event) =>
                    onConfig({
                      ...node.config,
                      field: isCustomCondField ? condField : (condField || 'name'),
                      value: event.target.value,
                    })
                  }
                />
              </Field>
            </div>
          )}
          <p className="text-xs text-muted-foreground">“Previous email” is the last email this contact got from this automation. Yes and No each continue on their own path.</p>
        </>
      )
    }
    case 'Add tag':
    case 'Remove tag':
      return (
        <Field label="Tag">
          <TagSelect
            tags={tags}
            onTagsChanged={onTagsChanged}
            value={String(config.tag ?? '')}
            placeholder="Search or create tag…"
            onChange={(tag) => set('tag', tag)}
          />
        </Field>
      )
    case 'Update field': {
      const stdFields = ['name', 'source', 'status']
      const currentField = config.field === undefined ? 'name' : String(config.field)
      const isCustomField =
        config.fieldMode === 'custom' || (currentField !== '' && !stdFields.includes(currentField))
      const effectiveField = isCustomField ? currentField : (currentField || 'name')
      return (
        <div className="space-y-3">
          <Field label="Contact field">
            <select
              className={selectClass}
              value={isCustomField ? '_custom' : effectiveField}
              onChange={(event) => {
                const next = event.target.value
                if (next === '_custom') {
                  onConfig({
                    ...node.config,
                    fieldMode: 'custom',
                    field: stdFields.includes(currentField) ? '' : currentField,
                  })
                } else if (next === 'status') {
                  const curVal = String(config.value ?? '')
                  onConfig({
                    ...node.config,
                    fieldMode: 'standard',
                    field: 'status',
                    value: ['Subscribed', 'Pending', 'Unsubscribed'].includes(curVal)
                      ? curVal
                      : 'Subscribed',
                  })
                } else {
                  onConfig({
                    ...node.config,
                    fieldMode: 'standard',
                    field: next,
                  })
                }
              }}
            >
              <option value="name">Name</option>
              <option value="source">Source</option>
              <option value="status">Subscription Status</option>
              <option value="_custom">Custom attribute…</option>
            </select>
          </Field>
          {isCustomField && (
            <Field label="Custom attribute key">
              <Input
                value={currentField}
                placeholder="e.g. plan, lifecycle_stage, city"
                onChange={(event) =>
                  onConfig({
                    ...node.config,
                    fieldMode: 'custom',
                    field: event.target.value,
                  })
                }
              />
            </Field>
          )}
          <Field label="New value">
            {!isCustomField && effectiveField === 'status' ? (
              <select
                className={selectClass}
                value={
                  ['Subscribed', 'Pending', 'Unsubscribed'].includes(String(config.value ?? ''))
                    ? String(config.value)
                    : 'Subscribed'
                }
                onChange={(event) =>
                  onConfig({
                    ...node.config,
                    fieldMode: 'standard',
                    field: 'status',
                    value: event.target.value,
                  })
                }
              >
                <option value="Subscribed">Subscribed</option>
                <option value="Pending">Pending</option>
                <option value="Unsubscribed">Unsubscribed</option>
              </select>
            ) : (
              <Input
                value={String(config.value ?? '')}
                placeholder="e.g. Qualified"
                onChange={(event) =>
                  onConfig({
                    ...node.config,
                    field: effectiveField,
                    value: event.target.value,
                  })
                }
              />
            )}
          </Field>
          <p className="text-xs text-muted-foreground">
            Updates the contact profile as soon as they reach this step. Custom attributes can be used in emails (e.g. <code>{'{{plan}}'}</code>) and checked in If/else conditions.
          </p>
        </div>
      )
    }
    case 'Goal':
      return (
        <div className="space-y-3">
          <Field label="Tag contact on goal (optional)">
            <TagSelect
              tags={tags}
              onTagsChanged={onTagsChanged}
              value={String(config.tag ?? '')}
              emptyLabel="No tag"
              placeholder="Optional milestone tag…"
              onChange={(tag) => set('tag', tag)}
            />
          </Field>
          <Field label="After goal is reached">
            <select
              className={selectClass}
              value={String(config.afterGoal ?? 'continue')}
              onChange={(event) => set('afterGoal', event.target.value)}
            >
              <option value="continue">Continue to next step</option>
              <option value="exit">Complete &amp; exit automation</option>
            </select>
          </Field>
          <p className="text-xs text-muted-foreground">
            Records this milestone in Activity &amp; Reports (Goals Reached) and saves <code>last_goal</code> on the contact profile when reached.
          </p>
        </div>
      )
    default:
      return <p className="text-sm text-muted-foreground">Contacts who reach this step leave the automation.</p>
  }
}
