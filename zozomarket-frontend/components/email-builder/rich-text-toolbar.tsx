'use client'

import { useState } from 'react'
import { Bold, Italic, Link2, Underline } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { MergeTagButton } from '@/components/app/merge-tag-button'

type RichTextToolbarProps = {
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  value: string
  disabled?: boolean
  onChange: (nextValue: string) => void
  onInsertMergeTag?: (tag: string) => void
}

function wrapSelection(
  el: HTMLTextAreaElement | null,
  current: string,
  before: string,
  after: string,
): string {
  if (!el) return `${current}${before}${after}`
  const start = el.selectionStart ?? current.length
  const end = el.selectionEnd ?? current.length
  const selected = current.slice(start, end)
  return current.slice(0, start) + before + (selected || 'text') + after + current.slice(end)
}

export function RichTextToolbar({
  textareaRef,
  value,
  disabled,
  onChange,
  onInsertMergeTag,
}: RichTextToolbarProps) {
  const [linkOpen, setLinkOpen] = useState(false)
  const [linkUrl, setLinkUrl] = useState('https://')
  const [linkLabel, setLinkLabel] = useState('')
  const [newTab, setNewTab] = useState(true)

  const openLinkForm = () => {
    const el = textareaRef.current
    const start = el?.selectionStart ?? 0
    const end = el?.selectionEnd ?? 0
    setLinkLabel(value.slice(start, end))
    setLinkUrl('https://')
    setLinkOpen((prev) => !prev)
  }

  const applyLink = () => {
    const cleanUrl = linkUrl.trim() || 'https://example.com'
    const label = linkLabel.trim() || cleanUrl
    const targetAttr = newTab ? ' target="_blank"' : ''
    const snippet = `<a href="${cleanUrl}"${targetAttr}>${label}</a>`
    const el = textareaRef.current
    if (!el) {
      onChange(`${value}${snippet}`)
    } else {
      const start = el.selectionStart ?? value.length
      const end = el.selectionEnd ?? value.length
      onChange(value.slice(0, start) + snippet + value.slice(end))
    }
    setLinkOpen(false)
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex flex-wrap items-center gap-1 rounded-md border border-border bg-muted/40 p-1">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title="Bold"
          aria-label="Bold"
          disabled={disabled}
          onClick={() => onChange(wrapSelection(textareaRef.current, value, '<strong>', '</strong>'))}
        >
          <Bold className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title="Italic"
          aria-label="Italic"
          disabled={disabled}
          onClick={() => onChange(wrapSelection(textareaRef.current, value, '<em>', '</em>'))}
        >
          <Italic className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          title="Underline"
          aria-label="Underline"
          disabled={disabled}
          onClick={() => onChange(wrapSelection(textareaRef.current, value, '<u>', '</u>'))}
        >
          <Underline className="size-3.5" />
        </Button>
        <Button
          type="button"
          variant={linkOpen ? 'secondary' : 'ghost'}
          size="icon-sm"
          title="Insert link"
          aria-label="Insert link"
          disabled={disabled}
          onClick={openLinkForm}
        >
          <Link2 className="size-3.5" />
        </Button>
        <div className="ml-auto">
          <MergeTagButton
            disabled={disabled}
            onInsert={(tag) => {
              if (onInsertMergeTag) {
                onInsertMergeTag(tag)
              } else {
                const el = textareaRef.current
                if (!el) onChange(value + tag)
                else {
                  const start = el.selectionStart ?? value.length
                  const end = el.selectionEnd ?? value.length
                  onChange(value.slice(0, start) + tag + value.slice(end))
                }
              }
            }}
          />
        </div>
      </div>

      {linkOpen && (
        <div className="flex flex-col gap-2 rounded-md border border-border bg-card p-2.5 shadow-xs">
          <Input
            placeholder="URL (https://... or {{unsubscribe_url}})"
            value={linkUrl}
            onChange={(e) => setLinkUrl(e.target.value)}
            className="h-8 text-xs"
          />
          <Input
            placeholder="Link text"
            value={linkLabel}
            onChange={(e) => setLinkLabel(e.target.value)}
            className="h-8 text-xs"
          />
          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <input
                type="checkbox"
                checked={newTab}
                onChange={(e) => setNewTab(e.target.checked)}
              />
              New tab
            </label>
            <div className="flex gap-1.5">
              <Button type="button" size="xs" variant="ghost" onClick={() => setLinkOpen(false)}>
                Cancel
              </Button>
              <Button type="button" size="xs" onClick={applyLink}>
                Insert
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
