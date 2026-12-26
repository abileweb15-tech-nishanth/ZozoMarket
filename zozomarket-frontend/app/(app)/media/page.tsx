'use client'

import { useEffect, useState } from 'react'
import { Download, FileImage, FileVideo, Loader2, Maximize2, Pencil, Search, Trash2, Upload, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Skeleton } from '@/components/ui/skeleton'
import {
  PageHeader,
  Panel,
  SearchInput,
  EmptyState,
  ConfirmDialog,
  FilterBar,
  Segmented,
  NativeSelect,
  ShowMoreButton,
  CardGridSkeleton,
  TableSkeleton,
  TableWrap,
  th,
  td,
  thRight,
  tdRight,
} from '@/components/app/shared'
import { api, type MediaAsset } from '@/lib/api'
import { useDebouncedValue, usePagedList } from '@/lib/use-paged-list'
import { cn } from '@/lib/utils'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'

type View = 'Grid' | 'List'

export default function MediaLibraryPage() {
  const [uploadingFiles, setUploadingFiles] = useState<{ id: string; name: string }[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [loadedImages, setLoadedImages] = useState<Record<string, boolean>>({})
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState('All types')
  const [view, setView] = useState<View>('Grid')
  const [deleteTarget, setDeleteTarget] = useState<string | null>(null)
  const [renameTarget, setRenameTarget] = useState<MediaAsset | null>(null)
  const [renameName, setRenameName] = useState('')
  const [preview, setPreview] = useState<MediaAsset | null>(null)

  const dq = useDebouncedValue(search, 300)
  const { rows: assets, setRows: setAssets, total, loading, loadingMore, error, loadMore } = usePagedList<MediaAsset>(
    (page) =>
      api.media.listPage({
        page,
        q: dq || undefined,
        type: typeFilter === 'All types' ? undefined : typeFilter,
      }),
    [dq, typeFilter],
  )

  useEffect(() => {
    if (error) toast.error(error)
  }, [error])

  // Full-screen preview: close on Escape and lock page scrolling while open.
  useEffect(() => {
    if (!preview) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setPreview(null)
    }
    document.addEventListener('keydown', onKeyDown)
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKeyDown)
      document.body.style.overflow = previousOverflow
    }
  }, [preview])

  const filtered = assets

  const handleUpload = async (fileList: FileList | File[] | undefined) => {
    const files = fileList ? Array.from(fileList) : []
    if (files.length === 0) return

    for (const file of files) {
      const tempId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
      setUploadingFiles((prev) => [{ id: tempId, name: file.name }, ...prev])
      try {
        const created = await api.media.upload(file)
        setAssets((prev) => [created, ...prev])
        toast.success(`Uploaded ${file.name}`)
      } catch (err) {
        toast.error(err instanceof Error ? err.message : `Upload failed for ${file.name}`)
      } finally {
        setUploadingFiles((prev) => prev.filter((item) => item.id !== tempId))
      }
    }
  }

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault()
    e.stopPropagation()
    setIsDragging(false)
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleUpload(e.dataTransfer.files)
    }
  }

  const handleDelete = (id: string) => {
    api.media.delete(id).then(() => {
      setAssets((prev) => prev.filter((a) => a.id !== id))
      setDeleteTarget(null)
      toast.success('Asset deleted')
    }).catch((err: Error) => toast.error(err.message))
  }

  const handleRename = () => {
    if (!renameTarget || !renameName.trim()) return
    api.media.rename(renameTarget.id, renameName.trim()).then((updated) => {
      setAssets((prev) => prev.map((a) => (a.id === updated.id ? updated : a)))
      setRenameTarget(null)
      toast.success('Asset renamed')
    })
  }

  const TypeIcon = ({ type }: { type: string }) =>
    type === 'Video' ? (
      <FileVideo className="size-4 text-chart-2" />
    ) : (
      <FileImage className="size-4 text-chart-1" />
    )

  return (
    <div>
      <PageHeader
        title="Media Library"
        description="Manage images, videos and assets for your campaigns."
        actions={
          <Button nativeButton={false} render={<label />} className="cursor-pointer">
            {uploadingFiles.length > 0 ? <Loader2 className="animate-spin" /> : <Upload />}
            {uploadingFiles.length > 0 ? `Uploading (${uploadingFiles.length})…` : 'Upload file'}
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,application/pdf"
              className="sr-only"
              onChange={(e) => { void handleUpload(e.target.files ?? undefined); e.target.value = '' }}
            />
          </Button>
        }
      />

      {/* Drag & drop upload zone */}
      <div
        onDragOver={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setIsDragging(true)
        }}
        onDragLeave={(e) => {
          e.preventDefault()
          e.stopPropagation()
          setIsDragging(false)
        }}
        onDrop={handleDrop}
        className={cn(
          'mb-6 flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-6 py-6 text-center transition-colors',
          isDragging
            ? 'border-primary bg-primary/5'
            : 'border-border bg-card hover:border-muted-foreground/40',
        )}
      >
        <div className="flex size-10 items-center justify-center rounded-full bg-muted text-muted-foreground">
          {uploadingFiles.length > 0 ? (
            <Loader2 className="size-5 animate-spin text-primary" />
          ) : (
            <Upload className="size-5" />
          )}
        </div>
        <div className="text-sm font-medium">
          {isDragging ? 'Drop files here to upload' : 'Drag and drop images or videos here'}
        </div>
        <p className="text-xs text-muted-foreground">
          PNG, JPG, GIF, WebP, MP4, WebM, or PDF ·{' '}
          <label className="cursor-pointer font-medium text-primary hover:underline">
            browse files
            <input
              type="file"
              multiple
              accept="image/png,image/jpeg,image/gif,image/webp,video/mp4,video/webm,application/pdf"
              className="sr-only"
              onChange={(e) => { void handleUpload(e.target.files ?? undefined); e.target.value = '' }}
            />
          </label>
        </p>
      </div>

      <FilterBar>
        <SearchInput value={search} onChange={setSearch} placeholder="Search assets…" />
        <NativeSelect label="Type" value={typeFilter} onChange={setTypeFilter} options={['All types', 'Image', 'Video']} />
        <div className="ml-auto">
          <Segmented label="View" value={view} onChange={setView} options={['Grid', 'List'] as const} />
        </div>
      </FilterBar>

      {loading ? (
        view === 'Grid' ? (
          <CardGridSkeleton count={8} />
        ) : (
          <TableSkeleton columns={4} rows={5} />
        )
      ) : filtered.length === 0 && uploadingFiles.length === 0 ? (
        <Panel>
          <EmptyState
            icon={Search}
            title="No assets found"
            description="Upload files, drag and drop above, or adjust your search."
          />
        </Panel>
      ) : view === 'Grid' ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {uploadingFiles.map((item) => (
            <div
              key={item.id}
              className="overflow-hidden rounded-xl border border-border bg-card"
            >
              <div className="relative flex aspect-square flex-col items-center justify-center gap-2 bg-muted p-4 text-center">
                <Loader2 className="size-6 animate-spin text-primary" />
                <span className="text-xs font-medium text-muted-foreground">Uploading…</span>
              </div>
              <div className="space-y-1.5 px-3 py-2.5">
                <p className="truncate text-sm font-medium">{item.name}</p>
                <Skeleton className="h-3 w-1/2" />
              </div>
            </div>
          ))}
          {filtered.map((asset) => (
            <div
              key={asset.id}
              className="group relative overflow-hidden rounded-xl border border-border bg-card transition-shadow hover:shadow-md"
            >
              <div className="relative flex aspect-square items-center justify-center bg-muted">
                {!loadedImages[asset.id] && (
                  <Skeleton className="absolute inset-0 rounded-none" />
                )}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={asset.src}
                  alt={asset.name}
                  className={cn(
                    'h-full w-full object-cover transition-opacity duration-200',
                    loadedImages[asset.id] ? 'opacity-100' : 'opacity-0',
                  )}
                  onLoad={() => setLoadedImages((prev) => ({ ...prev, [asset.id]: true }))}
                  onError={(e) => {
                    setLoadedImages((prev) => ({ ...prev, [asset.id]: true }))
                    ;(e.target as HTMLImageElement).src = ''
                    ;(e.target as HTMLImageElement).style.display = 'none'
                  }}
                />
                {asset.type === 'Image' && (
                  <>
                    <button
                      type="button"
                      onClick={() => setPreview(asset)}
                      aria-label={`View ${asset.name} full screen`}
                      className="absolute inset-0 cursor-zoom-in focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
                    />
                    <div className="pointer-events-none absolute top-2 right-2 z-10 rounded-md border border-border/80 bg-background/90 p-1.5 text-muted-foreground opacity-0 shadow-sm backdrop-blur-xs transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                      <Maximize2 className="size-3.5" />
                    </div>
                  </>
                )}
                <div className="absolute inset-x-2 bottom-2 z-10 flex justify-center opacity-0 transition-opacity duration-150 group-hover:opacity-100 group-focus-within:opacity-100">
                  <div className="flex items-center gap-1 rounded-lg border border-border/80 bg-background/90 p-1 shadow-sm backdrop-blur-xs">
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        setRenameTarget(asset)
                        setRenameName(asset.name)
                      }}
                      aria-label={`Rename ${asset.name}`}
                      title="Rename"
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      onClick={() => {
                        void (async () => {
                          try {
                            const res = await fetch(asset.src)
                            if (!res.ok) throw new Error('Download failed')
                            const blob = await res.blob()
                            const blobUrl = URL.createObjectURL(blob)
                            const a = document.createElement('a')
                            a.href = blobUrl
                            a.download = asset.name
                            document.body.appendChild(a)
                            a.click()
                            a.remove()
                            URL.revokeObjectURL(blobUrl)
                            toast.success(`Downloaded ${asset.name}`)
                          } catch {
                            const a = document.createElement('a')
                            a.href = asset.src
                            a.download = asset.name
                            a.target = '_blank'
                            a.rel = 'noopener noreferrer'
                            document.body.appendChild(a)
                            a.click()
                            a.remove()
                            toast.success(`Download started for ${asset.name}`)
                          }
                        })()
                      }}
                      aria-label={`Download ${asset.name}`}
                      title="Download"
                    >
                      <Download className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon-sm"
                      className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                      onClick={() => setDeleteTarget(asset.id)}
                      aria-label={`Delete ${asset.name}`}
                      title="Delete"
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </div>
                </div>
              <div className="px-3 py-2.5">
                <p className="truncate text-sm font-medium">{asset.name}</p>
                <p className="flex items-center gap-1 text-xs text-muted-foreground">
                  <TypeIcon type={asset.type} />
                  {asset.type} · {asset.size}
                </p>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <TableWrap>
          <table className="w-full">
            <thead className="border-b border-border bg-muted/60">
              <tr>
                <th scope="col" className={th}>Name</th>
                <th scope="col" className={th}>Type</th>
                <th scope="col" className={th}>Size</th>
                <th scope="col" className={thRight}>Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((asset) => (
                <tr key={asset.id} className="transition-colors hover:bg-muted/40">
                  <td className={`${td} font-medium`}>
                    <span className="flex items-center gap-2">
                      <TypeIcon type={asset.type} />
                      {asset.type === 'Image' ? (
                        <button
                          type="button"
                          onClick={() => setPreview(asset)}
                          className="cursor-zoom-in truncate text-left hover:text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:rounded-sm"
                          aria-label={`View ${asset.name} full screen`}
                        >
                          {asset.name}
                        </button>
                      ) : (
                        asset.name
                      )}
                    </span>
                  </td>
                  <td className={`${td} text-muted-foreground`}>{asset.type}</td>
                  <td className={`${td} text-muted-foreground tabular-nums`}>{asset.size}</td>
                  <td className={tdRight}>
                    <div className="inline-flex gap-1">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="size-8"
                        onClick={() => {
                          setRenameTarget(asset)
                          setRenameName(asset.name)
                        }}
                      >
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setDeleteTarget(asset.id)}
                      >
                        <Trash2 className="size-3.5" /> Delete
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </TableWrap>
      )}
      <ShowMoreButton shown={assets.length} total={total} loading={loadingMore} onClick={() => void loadMore()} />

      {/* Full-screen image preview */}
      {preview && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${preview.name}`}
          onClick={() => setPreview(null)}
          className="fixed inset-0 z-50 flex flex-col bg-black/95 text-white backdrop-blur-sm animate-in fade-in-0 duration-150"
        >
          <div
            className="flex items-center justify-between gap-3 border-b border-white/10 bg-black/40 px-4 py-3 sm:px-6"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="truncate text-sm font-medium text-white/85">{preview.name}</p>
            <Button
              variant="ghost"
              size="icon"
              autoFocus
              onClick={() => setPreview(null)}
              aria-label="Close full-screen preview"
              title="Close (Esc)"
              className="shrink-0 text-white/85 hover:bg-white/10 hover:text-white focus-visible:border-white/40 focus-visible:ring-white/30"
            >
              <X className="size-4" />
            </Button>
          </div>

          <div className="flex flex-1 items-center justify-center overflow-hidden p-4 pb-6 sm:p-8">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={preview.src}
              alt={preview.name}
              onClick={(e) => e.stopPropagation()}
              className="max-h-[calc(100dvh-8rem)] max-w-[92vw] rounded-lg border border-white/10 bg-background object-contain shadow-2xl select-none"
            />
          </div>
        </div>
      )}

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => { if (!open) setDeleteTarget(null) }}
        title="Delete asset"
        description="This asset will be removed permanently. Continue?"
        onConfirm={() => deleteTarget && handleDelete(deleteTarget)}
      />

      {/* Rename dialog */}
      <Dialog open={!!renameTarget} onOpenChange={() => setRenameTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Rename asset</DialogTitle>
            <DialogDescription>Enter a new name for this file.</DialogDescription>
          </DialogHeader>
          <Input value={renameName} onChange={(e) => setRenameName(e.target.value)} />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRenameTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleRename}>Save</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
