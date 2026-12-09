'use client'

import { useRef, useState } from 'react'
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Link2, Trash2, Unlink2, Upload } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Segmented } from '@/components/app/shared'
import { RichTextToolbar } from '@/components/email-builder/rich-text-toolbar'
import {
  SOCIAL_PLATFORMS,
  SOCIAL_PLATFORM_MAP,
  SocialBrandIcon,
} from '@/components/email-builder/social-icons'
import { api, type ColumnStyle, type EmailBlock, type MediaAsset, type SocialPlatform } from '@/lib/api'
import {
  defaultColumnStyle,
  EMAIL_FONT_OPTIONS,
  resolveEmailFontStack,
  withDynamicFontOption,
} from '@/lib/email-design'
import { cn } from '@/lib/utils'

const COLUMN_LAYOUTS: { value: NonNullable<EmailBlock['columnLayout']>; label: string }[] = [
  { value: '50-50', label: '50 / 50' },
  { value: '60-40', label: '60 / 40' },
  { value: '40-60', label: '40 / 60' },
  { value: '33-33-33', label: '3 Cols' },
  { value: '25-75', label: '25 / 75' },
  { value: '75-25', label: '75 / 25' },
]

function hexColor(value: string, fallback: string) {
  return /^#[0-9a-fA-F]{6}$/.test(value) ? value : fallback
}

function ColorField({
  label,
  value,
  fallback,
  disabled,
  onChange,
}: {
  label: string
  value: string
  fallback: string
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const hex = hexColor(value, fallback)
  return (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <input
        aria-label={label}
        type="color"
        value={hex}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
        className="h-8 w-12 cursor-pointer rounded-md border border-input bg-background p-1 disabled:cursor-not-allowed"
      />
    </label>
  )
}

function RangeField({
  label,
  min,
  max,
  value,
  suffix,
  disabled,
  onChange,
}: {
  label: string
  min: number
  max: number
  value: number
  suffix: string
  disabled?: boolean
  onChange: (value: number) => void
}) {
  return (
    <label className="flex flex-col gap-1.5 text-sm">
      <span className="flex items-center justify-between">
        <span>{label}</span>
        <span className="text-xs text-muted-foreground">
          {value}
          {suffix}
        </span>
      </span>
      <input
        aria-label={label}
        type="range"
        min={min}
        max={max}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        className="w-full accent-primary"
      />
    </label>
  )
}

type BlockInspectorProps = {
  selected: EmailBlock | null
  parentId: string | null
  readOnly: boolean
  library: MediaAsset[]
  textareaRef: React.RefObject<HTMLTextAreaElement | null>
  onSelectBlock: (id: string) => void
  onUpdate: (patch: Partial<EmailBlock>) => void
  onPaint: (patch: Partial<EmailBlock>) => void
  onShift: (dir: -1 | 1) => void
  onDuplicate: () => void
  onDelete: () => void
  onChangeColumnLayout: (layout: NonNullable<EmailBlock['columnLayout']>) => void
  onMediaUploaded?: (asset: MediaAsset) => void
}

export function BlockInspector({
  selected,
  parentId,
  readOnly,
  library,
  textareaRef,
  onSelectBlock,
  onUpdate,
  onPaint,
  onShift,
  onDuplicate,
  onDelete,
  onChangeColumnLayout,
  onMediaUploaded,
}: BlockInspectorProps) {
  const [inspectorTab, setInspectorTab] = useState<'content' | 'style'>('content')
  const [activeColIdx, setActiveColIdx] = useState(0)
  const [uploadingImage, setUploadingImage] = useState(false)
  const imageInputRef = useRef<HTMLInputElement | null>(null)

  const handleImageUpload = async (file: File | null | undefined) => {
    if (!file || readOnly || uploadingImage) return
    if (!file.type.startsWith('image/')) {
      toast.error('Please choose an image file')
      return
    }
    setUploadingImage(true)
    try {
      const created = await api.media.upload(file)
      if (!created?.src) throw new Error('Could not upload image')
      onMediaUploaded?.(created)
      onUpdate({ image: created.src })
      toast.success('Image uploaded')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not upload image')
    } finally {
      setUploadingImage(false)
      if (imageInputRef.current) imageInputRef.current.value = ''
    }
  }

  if (!selected) {
    return (
      <p className="text-sm text-muted-foreground">
        Select a block on the canvas to edit its settings, formatting, and layout.
      </p>
    )
  }

  const showRichText = ['heading', 'paragraph', 'footer'].includes(selected.type)
  const socialItems = selected.socialItems ?? []
  const productMeta = selected.productMeta
  const bannerMeta = selected.bannerMeta
  const colCount = selected.columns?.length ?? 2
  const safeColIdx = Math.min(activeColIdx, Math.max(colCount - 1, 0))
  const currentColStyle: ColumnStyle = {
    ...defaultColumnStyle(),
    ...(selected.columnStyles?.[safeColIdx] ?? {}),
  }
  const updateColumnStyle = (patch: Partial<ColumnStyle>, paint = false) => {
    const nextStyles: ColumnStyle[] = Array.from({ length: colCount }, (_, idx) => ({
      ...defaultColumnStyle(),
      ...(selected.columnStyles?.[idx] ?? {}),
    }))
    nextStyles[safeColIdx] = { ...nextStyles[safeColIdx], ...patch }
    if (paint) onPaint({ columnStyles: nextStyles })
    else onUpdate({ columnStyles: nextStyles })
  }
  const hasPerSidePadding =
    selected.paddingTop !== undefined ||
    selected.paddingRight !== undefined ||
    selected.paddingBottom !== undefined ||
    selected.paddingLeft !== undefined

  return (
    <div className="flex flex-col gap-4">
      {parentId && (
        <Button
          type="button"
          variant="ghost"
          size="xs"
          className="w-fit px-2 text-xs text-primary"
          onClick={() => onSelectBlock(parentId)}
        >
          <ArrowLeft className="size-3.5" /> Back to Columns container
        </Button>
      )}

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold capitalize">{selected.type} settings</h2>
        <div className="flex">
          <Button variant="ghost" size="icon-sm" aria-label="Move up" disabled={readOnly} onClick={() => onShift(-1)}>
            <ChevronUp />
          </Button>
          <Button variant="ghost" size="icon-sm" aria-label="Move down" disabled={readOnly} onClick={() => onShift(1)}>
            <ChevronDown />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Duplicate block"
            disabled={readOnly || selected.type === 'footer'}
            onClick={onDuplicate}
          >
            <Copy />
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label="Delete block"
            disabled={readOnly || selected.type === 'footer'}
            onClick={onDelete}
          >
            <Trash2 className="text-destructive" />
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-1 rounded-lg border border-border bg-muted/40 p-1">
        {(
          [
            { id: 'content', label: 'Content' },
            { id: 'style', label: 'Style' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setInspectorTab(tab.id)}
            className={cn(
              'rounded-md py-1.5 text-xs font-medium transition-colors',
              inspectorTab === tab.id
                ? 'bg-background text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {inspectorTab === 'content' && (
      <>

      {/* Text & Rich HTML blocks */}
      {showRichText && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="b-text">Text &amp; Formatting</Label>
          <RichTextToolbar
            textareaRef={textareaRef}
            value={selected.text}
            disabled={readOnly}
            onChange={(text) => onUpdate({ text })}
          />
          <Textarea
            ref={textareaRef}
            id="b-text"
            value={selected.text}
            disabled={readOnly}
            onChange={(event) => onUpdate({ text: event.target.value })}
            rows={4}
            className="text-sm"
          />
          <p className="text-[11px] text-muted-foreground">
            Supports safe inline HTML tags like <code>&lt;a href=&quot;...&quot;&gt;link&lt;/a&gt;</code>,{' '}
            <code>&lt;strong&gt;</code>, and merge tags.
          </p>
        </div>
      )}

      {/* Simple Label blocks (logo, button) */}
      {(selected.type === 'logo' || selected.type === 'button') && (
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="b-label">
            {selected.type === 'button' ? 'Button text' : 'Brand text / Alt text'}
          </Label>
          <Input
            id="b-label"
            value={selected.text}
            disabled={readOnly}
            onChange={(event) => onUpdate({ text: event.target.value })}
          />
        </div>
      )}

      {/* Footer Unsubscribe customization */}
      {selected.type === 'footer' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="b-unsub-label">Unsubscribe link label</Label>
            <Input
              id="b-unsub-label"
              value={selected.unsubscribeText ?? 'Unsubscribe'}
              disabled={readOnly}
              placeholder="Unsubscribe"
              onChange={(event) => onUpdate({ unsubscribeText: event.target.value })}
            />
          </div>
          <label className="flex items-center gap-2 text-xs font-medium">
            <input
              type="checkbox"
              checked={selected.showUnsubscribe !== false}
              disabled={readOnly}
              onChange={(event) => onUpdate({ showUnsubscribe: event.target.checked })}
            />
            Automatically include unsubscribe link if not placed inline
          </label>
        </div>
      )}

      {/* Button Action Type & Enhanced Styling */}
      {selected.type === 'button' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="b-action-type">Action Type</Label>
            <select
              id="b-action-type"
              disabled={readOnly}
              value={selected.actionType ?? 'url'}
              onChange={(e) =>
                onUpdate({ actionType: e.target.value as EmailBlock['actionType'] })
              }
              className="h-9 rounded-md border border-input bg-background px-2.5 text-sm"
            >
              <option value="url">Open Website (URL)</option>
              <option value="email">Send Email (mailto:)</option>
              <option value="phone">Call Phone Number (tel:)</option>
            </select>
          </div>

          {(selected.actionType ?? 'url') === 'url' && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="b-link">Button URL</Label>
                <Input
                  id="b-link"
                  value={selected.link ?? ''}
                  disabled={readOnly}
                  placeholder="https://example.com"
                  onChange={(e) => onUpdate({ link: e.target.value })}
                />
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={(selected.target ?? '_blank') === '_blank'}
                  disabled={readOnly}
                  onChange={(e) => onUpdate({ target: e.target.checked ? '_blank' : '_self' })}
                />
                Open link in new browser tab
              </label>
            </>
          )}

          {selected.actionType === 'email' && (
            <>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="b-mailto">Recipient email</Label>
                <Input
                  id="b-mailto"
                  type="email"
                  value={selected.mailtoEmail ?? ''}
                  disabled={readOnly}
                  placeholder="support@example.com"
                  onChange={(e) => onUpdate({ mailtoEmail: e.target.value })}
                />
              </div>
              <div className="flex flex-col gap-1.5">
                <Label htmlFor="b-mailto-subj">Default subject</Label>
                <Input
                  id="b-mailto-subj"
                  value={selected.mailtoSubject ?? ''}
                  disabled={readOnly}
                  onChange={(e) => onUpdate({ mailtoSubject: e.target.value })}
                />
              </div>
            </>
          )}

          {selected.actionType === 'phone' && (
            <div className="flex flex-col gap-1.5">
              <Label htmlFor="b-phone">Phone number</Label>
              <Input
                id="b-phone"
                value={selected.phoneNumber ?? ''}
                disabled={readOnly}
                placeholder="+1 555 123 4567"
                onChange={(e) => onUpdate({ phoneNumber: e.target.value })}
              />
            </div>
          )}
        </div>
      )}

      {/* Multi-Column Layout Controls */}
      {selected.type === 'columns' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Column Layout
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {COLUMN_LAYOUTS.map((opt) => (
              <button
                key={opt.value}
                type="button"
                disabled={readOnly}
                onClick={() => onChangeColumnLayout(opt.value)}
                className={cn(
                  'rounded-md border px-2 py-1.5 text-xs font-medium transition-colors',
                  (selected.columnLayout ?? '50-50') === opt.value
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background hover:bg-muted',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <RangeField
            label="Column gap"
            min={0}
            max={40}
            value={selected.columnGap ?? 16}
            suffix="px"
            disabled={readOnly}
            onChange={(columnGap) => onPaint({ columnGap })}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={selected.stackOnMobile !== false}
              disabled={readOnly}
              onChange={(e) => onUpdate({ stackOnMobile: e.target.checked })}
            />
            Stack columns vertically on mobile
          </label>
          <p className="text-[11px] text-muted-foreground">
            Click any block inside a column on the canvas, or use &ldquo;+ Add block&rdquo; inside a column slot.
          </p>
        </div>
      )}

      {/* Social Icons Editor */}
      {selected.type === 'social' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Social Links
            </span>
            <span className="text-[11px] text-muted-foreground">
              {socialItems.length} active
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {socialItems.map((item, idx) => {
              const meta = SOCIAL_PLATFORM_MAP[item.platform] ?? SOCIAL_PLATFORM_MAP.website
              return (
                <div
                  key={`${item.platform}-${idx}`}
                  className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-flex size-6 shrink-0 items-center justify-center rounded"
                      style={{ backgroundColor: meta.brandColor, color: meta.brandFg }}
                      title={meta.label}
                    >
                      <SocialBrandIcon platform={item.platform} size={13} />
                    </span>
                    <select
                      aria-label="Social platform"
                      disabled={readOnly}
                      value={item.platform}
                      onChange={(e) => {
                        const platform = e.target.value as SocialPlatform
                        const picked = SOCIAL_PLATFORM_MAP[platform]
                        const next = [...socialItems]
                        next[idx] = { ...item, platform, label: picked?.label ?? platform }
                        onUpdate({ socialItems: next })
                      }}
                      className="h-7 min-w-0 flex-1 rounded border border-input bg-background px-1.5 text-xs"
                    >
                      {SOCIAL_PLATFORMS.map((p) => (
                        <option key={p.platform} value={p.platform}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      disabled={readOnly || idx === 0}
                      onClick={() => {
                        const next = [...socialItems]
                        ;[next[idx - 1], next[idx]] = [next[idx], next[idx - 1]]
                        onUpdate({ socialItems: next })
                      }}
                      aria-label="Move social link up"
                    >
                      <ChevronUp className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      disabled={readOnly || idx === socialItems.length - 1}
                      onClick={() => {
                        const next = [...socialItems]
                        ;[next[idx], next[idx + 1]] = [next[idx + 1], next[idx]]
                        onUpdate({ socialItems: next })
                      }}
                      aria-label="Move social link down"
                    >
                      <ChevronDown className="size-3.5" />
                    </Button>
                    <Button
                      type="button"
                      size="icon-xs"
                      variant="ghost"
                      disabled={readOnly || socialItems.length <= 1}
                      onClick={() =>
                        onUpdate({ socialItems: socialItems.filter((_, i) => i !== idx) })
                      }
                      aria-label="Remove social link"
                    >
                      <Trash2 className="size-3.5 text-destructive" />
                    </Button>
                  </div>
                  <Input
                    placeholder={meta.placeholder}
                    value={item.url}
                    disabled={readOnly}
                    onChange={(e) => {
                      const next = [...socialItems]
                      next[idx] = { ...item, url: e.target.value }
                      onUpdate({ socialItems: next })
                    }}
                    className="h-8 text-xs"
                  />
                </div>
              )
            })}
          </div>

          <div className="flex flex-col gap-1.5 border-t border-border/60 pt-2.5">
            <span className="text-[11px] font-medium text-muted-foreground">
              More Options
            </span>
            <div className="grid grid-cols-6 gap-1.5">
              {SOCIAL_PLATFORMS.map((p) => {
                const isAdded = socialItems.some((item) => item.platform === p.platform)
                return (
                  <button
                    key={p.platform}
                    type="button"
                    disabled={readOnly}
                    title={`Add ${p.label}`}
                    aria-label={`Add ${p.label}`}
                    onClick={() =>
                      onUpdate({
                        socialItems: [
                          ...socialItems,
                          { platform: p.platform, url: '', label: p.label },
                        ],
                      })
                    }
                    className={cn(
                      'inline-flex aspect-square items-center justify-center rounded-md bg-zinc-900 text-white transition-transform hover:scale-105 hover:bg-zinc-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary disabled:opacity-50',
                      isAdded && 'ring-2 ring-primary ring-offset-1 ring-offset-background',
                    )}
                  >
                    <SocialBrandIcon platform={p.platform} size={15} />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Theme</Label>
              <select
                disabled={readOnly}
                value={selected.socialTheme ?? 'brand'}
                onChange={(e) =>
                  onUpdate({ socialTheme: e.target.value as EmailBlock['socialTheme'] })
                }
                className="h-8 rounded border border-input bg-background px-2 text-xs"
              >
                <option value="brand">Brand colors</option>
                <option value="dark">Dark</option>
                <option value="light">Light</option>
                <option value="white">White (dark bg)</option>
                <option value="outline">Outline</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label className="text-xs">Shape</Label>
              <select
                disabled={readOnly}
                value={selected.socialShape ?? 'circle'}
                onChange={(e) =>
                  onUpdate({ socialShape: e.target.value as EmailBlock['socialShape'] })
                }
                className="h-8 rounded border border-input bg-background px-2 text-xs"
              >
                <option value="circle">Circle</option>
                <option value="rounded">Rounded</option>
                <option value="square">Square</option>
                <option value="plain">Minimal</option>
              </select>
            </div>
          </div>
          <RangeField
            label="Icon size"
            min={18}
            max={48}
            value={selected.socialSize ?? 32}
            suffix="px"
            disabled={readOnly}
            onChange={(socialSize) => onPaint({ socialSize })}
          />
          <RangeField
            label="Icon spacing"
            min={4}
            max={28}
            value={selected.socialGap ?? 10}
            suffix="px"
            disabled={readOnly}
            onChange={(socialGap) => onPaint({ socialGap })}
          />
        </div>
      )}

      {/* Structured Product Card Controls */}
      {selected.type === 'product' && productMeta && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Product Details
          </span>
          <div className="flex flex-col gap-1">
            <Label className="text-xs">Layout</Label>
            <Segmented
              label="Product layout"
              value={productMeta.layout === 'vertical' ? 'Vertical' : 'Horizontal'}
              onChange={(v) =>
                onUpdate({
                  productMeta: {
                    ...productMeta,
                    layout: v === 'Vertical' ? 'vertical' : 'horizontal',
                  },
                })
              }
              options={['Horizontal', 'Vertical'] as const}
            />
          </div>
          <Input
            placeholder="Badge (e.g. BESTSELLER)"
            value={productMeta.badge ?? ''}
            disabled={readOnly}
            onChange={(e) => onUpdate({ productMeta: { ...productMeta, badge: e.target.value } })}
            className="h-8 text-xs"
          />
          <Input
            placeholder="Product title"
            value={productMeta.title}
            disabled={readOnly}
            onChange={(e) => onUpdate({ productMeta: { ...productMeta, title: e.target.value } })}
            className="h-8 text-xs"
          />
          <Textarea
            placeholder="Short product description"
            value={productMeta.description}
            disabled={readOnly}
            rows={2}
            onChange={(e) =>
              onUpdate({ productMeta: { ...productMeta, description: e.target.value } })
            }
            className="text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <Input
              placeholder="Price ($49.00)"
              value={productMeta.price}
              disabled={readOnly}
              onChange={(e) => onUpdate({ productMeta: { ...productMeta, price: e.target.value } })}
              className="h-8 text-xs"
            />
            <Input
              placeholder="Compare at ($69)"
              value={productMeta.compareAtPrice ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                onUpdate({ productMeta: { ...productMeta, compareAtPrice: e.target.value } })
              }
              className="h-8 text-xs"
            />
          </div>
          <Input
            placeholder="CTA Button Label"
            value={productMeta.ctaLabel}
            disabled={readOnly}
            onChange={(e) => onUpdate({ productMeta: { ...productMeta, ctaLabel: e.target.value } })}
            className="h-8 text-xs"
          />
          <Input
            placeholder="CTA Button URL"
            value={productMeta.ctaUrl}
            disabled={readOnly}
            onChange={(e) => onUpdate({ productMeta: { ...productMeta, ctaUrl: e.target.value } })}
            className="h-8 text-xs"
          />
          <ColorField
            label="Button color"
            value={productMeta.buttonColor ?? '#4f46e5'}
            fallback="#4f46e5"
            disabled={readOnly}
            onChange={(buttonColor) =>
              onPaint({ productMeta: { ...productMeta, buttonColor } })
            }
          />
        </div>
      )}

      {/* Structured Promo Banner Controls */}
      {selected.type === 'banner' && bannerMeta && (
        <div className="flex flex-col gap-2.5 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Promo Banner
          </span>
          <Input
            placeholder="Eyebrow (e.g. LIMITED TIME)"
            value={bannerMeta.eyebrow}
            disabled={readOnly}
            onChange={(e) => onUpdate({ bannerMeta: { ...bannerMeta, eyebrow: e.target.value } })}
            className="h-8 text-xs"
          />
          <Input
            placeholder="Headline"
            value={bannerMeta.headline}
            disabled={readOnly}
            onChange={(e) => onUpdate({ bannerMeta: { ...bannerMeta, headline: e.target.value } })}
            className="h-8 text-xs"
          />
          <Textarea
            placeholder="Subtext"
            value={bannerMeta.subtext}
            disabled={readOnly}
            rows={2}
            onChange={(e) => onUpdate({ bannerMeta: { ...bannerMeta, subtext: e.target.value } })}
            className="text-xs"
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={bannerMeta.showCoupon}
              disabled={readOnly}
              onChange={(e) =>
                onUpdate({ bannerMeta: { ...bannerMeta, showCoupon: e.target.checked } })
              }
            />
            Show coupon code pill
          </label>
          {bannerMeta.showCoupon && (
            <Input
              placeholder="Coupon code (WELCOME20)"
              value={bannerMeta.couponCode ?? ''}
              disabled={readOnly}
              onChange={(e) =>
                onUpdate({ bannerMeta: { ...bannerMeta, couponCode: e.target.value } })
              }
              className="h-8 font-mono text-xs"
            />
          )}
          <Input
            placeholder="CTA Button Label"
            value={bannerMeta.ctaLabel}
            disabled={readOnly}
            onChange={(e) => onUpdate({ bannerMeta: { ...bannerMeta, ctaLabel: e.target.value } })}
            className="h-8 text-xs"
          />
          <Input
            placeholder="CTA Button URL"
            value={bannerMeta.ctaUrl}
            disabled={readOnly}
            onChange={(e) => onUpdate({ bannerMeta: { ...bannerMeta, ctaUrl: e.target.value } })}
            className="h-8 text-xs"
          />
          <ColorField
            label="Banner color"
            value={bannerMeta.accentColor}
            fallback="#4f46e5"
            disabled={readOnly}
            onChange={(accentColor) =>
              onPaint({ bannerMeta: { ...bannerMeta, accentColor } })
            }
          />
          <ColorField
            label="CTA highlight color"
            value={bannerMeta.ctaColor}
            fallback="#ffffff"
            disabled={readOnly}
            onChange={(ctaColor) => onPaint({ bannerMeta: { ...bannerMeta, ctaColor } })}
          />
        </div>
      )}

      {/* Image Picker (image, product, logo) */}
      {(selected.type === 'image' || selected.type === 'product' || selected.type === 'logo') && (
        <div className="flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium">Image</span>
            <div className="flex items-center gap-2">
              {selected.image && (
                <button
                  type="button"
                  className="text-xs text-muted-foreground hover:text-destructive"
                  disabled={readOnly}
                  onClick={() => onUpdate({ image: '' })}
                >
                  Clear
                </button>
              )}
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={readOnly || uploadingImage}
                onClick={() => imageInputRef.current?.click()}
              >
                <Upload className="mr-1 size-3" />
                {uploadingImage ? 'Uploading…' : 'Upload image'}
              </Button>
            </div>
          </div>
          <input
            ref={imageInputRef}
            type="file"
            accept="image/*"
            aria-label="Upload image"
            className="hidden"
            disabled={readOnly || uploadingImage}
            onChange={(event) => {
              void handleImageUpload(event.target.files?.[0])
            }}
          />
          {library.length === 0 ? (
            <button
              type="button"
              disabled={readOnly || uploadingImage}
              onClick={() => imageInputRef.current?.click()}
              onDragOver={(e) => {
                if (readOnly) return
                e.preventDefault()
              }}
              onDrop={(e) => {
                if (readOnly) return
                e.preventDefault()
                void handleImageUpload(e.dataTransfer.files?.[0])
              }}
              className="flex flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-border bg-muted/30 px-3 py-5 text-center text-xs text-muted-foreground transition-colors hover:border-primary hover:text-foreground disabled:cursor-not-allowed"
            >
              <Upload className="size-4 text-muted-foreground" />
              <span>{uploadingImage ? 'Uploading image…' : 'Click or drop an image here to upload'}</span>
            </button>
          ) : (
            <div className="grid max-h-48 grid-cols-3 gap-2 overflow-y-auto pr-0.5">
              {library.map((asset) => (
                <button
                  key={asset.id}
                  type="button"
                  disabled={readOnly}
                  aria-label={`Use ${asset.name}`}
                  onClick={() => onUpdate({ image: asset.src })}
                  className={cn(
                    'overflow-hidden rounded-md border-2',
                    selected.image === asset.src ? 'border-primary' : 'border-transparent',
                  )}
                >
                  <img src={asset.src} alt="" className="aspect-square w-full object-cover" />
                </button>
              ))}
            </div>
          )}
          {selected.type === 'image' && (
            <div className="mt-2 flex flex-col gap-2">
              <div className="flex flex-col gap-1">
                <Label htmlFor="b-img-alt" className="text-xs">Alt text</Label>
                <Input
                  id="b-img-alt"
                  value={selected.text}
                  disabled={readOnly}
                  placeholder="Describe this image"
                  onChange={(e) => onUpdate({ text: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
              <div className="flex flex-col gap-1">
                <Label htmlFor="b-img-link" className="text-xs">Click URL (optional)</Label>
                <Input
                  id="b-img-link"
                  value={selected.link ?? ''}
                  disabled={readOnly}
                  placeholder="https://example.com"
                  onChange={(e) => onUpdate({ link: e.target.value })}
                  className="h-8 text-xs"
                />
              </div>
            </div>
          )}
        </div>
      )}

      {(selected.type === 'divider' || selected.type === 'spacer') && (
        <p className="text-xs text-muted-foreground">
          Switch to the <strong>Style</strong> tab to adjust {selected.type} appearance and spacing.
        </p>
      )}
      </>
      )}

      {inspectorTab === 'style' && (
      <div className="flex flex-col gap-4">
      {/* Alignment */}
      {selected.type !== 'spacer' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Alignment
          </span>
          <Segmented
            label="Alignment"
            value={selected.align}
            onChange={(value) => onUpdate({ align: value })}
            options={['left', 'center', 'right'] as const}
          />
        </div>
      )}

      {/* Typography */}
      {['heading', 'paragraph', 'footer', 'button', 'logo'].includes(selected.type) && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Typography
          </span>
          {selected.type === 'heading' && (
            <div className="flex flex-col gap-1">
              <Label htmlFor="b-heading-level" className="text-xs">Heading level</Label>
              <select
                id="b-heading-level"
                disabled={readOnly}
                value={selected.headingLevel ?? 'h2'}
                onChange={(e) =>
                  onUpdate({ headingLevel: e.target.value as EmailBlock['headingLevel'] })
                }
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="h1">H1 — Main Title</option>
                <option value="h2">H2 — Section Heading</option>
                <option value="h3">H3 — Subheading</option>
                <option value="h4">H4 — Small Heading</option>
              </select>
            </div>
          )}
          <div className="flex flex-col gap-1">
            <Label htmlFor="b-font" className="text-xs">Font family</Label>
            <select
              id="b-font"
              disabled={readOnly}
              value={resolveEmailFontStack(selected.font)}
              onChange={(e) => onUpdate({ font: e.target.value || undefined })}
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              {[
                { value: '', label: 'Inherit Global Font' },
                ...withDynamicFontOption(EMAIL_FONT_OPTIONS, selected.font),
              ].map((f) => (
                <option key={f.value || 'inherit'} value={f.value}>
                  {f.label}
                </option>
              ))}
            </select>
          </div>
          {(selected.type !== 'logo' || !selected.image) && (
            <RangeField
              label="Text size"
              min={10}
              max={64}
              value={selected.size}
              suffix="px"
              disabled={readOnly}
              onChange={(size) => onPaint({ size })}
            />
          )}
          <div className="grid grid-cols-2 gap-2">
            <div className="flex flex-col gap-1">
              <Label htmlFor="b-weight" className="text-xs">Weight</Label>
              <select
                id="b-weight"
                disabled={readOnly}
                value={selected.fontWeight ?? (selected.type === 'heading' || selected.type === 'button' ? '700' : '400')}
                onChange={(e) =>
                  onUpdate({ fontWeight: e.target.value as EmailBlock['fontWeight'] })
                }
                className="h-8 rounded-md border border-input bg-background px-2 text-xs"
              >
                <option value="400">Regular (400)</option>
                <option value="500">Medium (500)</option>
                <option value="600">Semibold (600)</option>
                <option value="700">Bold (700)</option>
              </select>
            </div>
            <div className="flex flex-col gap-1">
              <Label htmlFor="b-lh" className="text-xs">Line height</Label>
              <Input
                id="b-lh"
                type="number"
                step={0.1}
                min={1}
                max={2.5}
                disabled={readOnly}
                value={selected.lineHeight ?? (selected.type === 'heading' ? 1.25 : 1.5)}
                onChange={(e) => onUpdate({ lineHeight: Number(e.target.value) || 1.5 })}
                className="h-8 text-xs"
              />
            </div>
          </div>
          <RangeField
            label="Letter spacing"
            min={-1}
            max={6}
            value={selected.letterSpacing ?? 0}
            suffix="px"
            disabled={readOnly}
            onChange={(letterSpacing) => onPaint({ letterSpacing })}
          />
          <ColorField
            label="Text color"
            value={selected.color}
            fallback="#1f2937"
            disabled={readOnly}
            onChange={(color) => onPaint({ color })}
          />
        </div>
      )}

      {/* Divider Style */}
      {selected.type === 'divider' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Divider Line
          </span>
          <ColorField
            label="Line color"
            value={selected.color}
            fallback="#e5e7eb"
            disabled={readOnly}
            onChange={(color) => onPaint({ color })}
          />
          <div className="flex flex-col gap-1">
            <Label htmlFor="b-div-style" className="text-xs">Line style</Label>
            <select
              id="b-div-style"
              disabled={readOnly}
              value={selected.dividerStyle ?? 'solid'}
              onChange={(e) =>
                onUpdate({ dividerStyle: e.target.value as EmailBlock['dividerStyle'] })
              }
              className="h-8 rounded-md border border-input bg-background px-2 text-xs"
            >
              <option value="solid">Solid</option>
              <option value="dashed">Dashed</option>
              <option value="dotted">Dotted</option>
            </select>
          </div>
          <RangeField
            label="Thickness"
            min={1}
            max={10}
            value={selected.dividerThickness ?? 1}
            suffix="px"
            disabled={readOnly}
            onChange={(dividerThickness) => onPaint({ dividerThickness })}
          />
          <RangeField
            label="Line width"
            min={10}
            max={100}
            value={selected.dividerWidth ?? 100}
            suffix="%"
            disabled={readOnly}
            onChange={(dividerWidth) => onPaint({ dividerWidth })}
          />
        </div>
      )}

      {/* Button Styling */}
      {selected.type === 'button' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Button Style
          </span>
          <ColorField
            label="Button color"
            value={selected.bg}
            fallback="#4f46e5"
            disabled={readOnly}
            onChange={(bg) => onPaint({ bg })}
          />
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={Boolean(selected.fullWidth)}
              disabled={readOnly}
              onChange={(e) => onUpdate({ fullWidth: e.target.checked })}
            />
            Full-width button
          </label>
          <RangeField
            label="Corner radius"
            min={0}
            max={40}
            value={selected.borderRadius ?? 6}
            suffix="px"
            disabled={readOnly}
            onChange={(borderRadius) => onPaint({ borderRadius })}
          />
          <RangeField
            label="Horizontal padding"
            min={8}
            max={64}
            value={selected.paddingX ?? 24}
            suffix="px"
            disabled={readOnly}
            onChange={(paddingX) => onPaint({ paddingX })}
          />
          <RangeField
            label="Vertical padding"
            min={4}
            max={32}
            value={selected.paddingY ?? 12}
            suffix="px"
            disabled={readOnly}
            onChange={(paddingY) => onPaint({ paddingY })}
          />
          <RangeField
            label="Border width"
            min={0}
            max={6}
            value={selected.borderWidth ?? 0}
            suffix="px"
            disabled={readOnly}
            onChange={(borderWidth) => onPaint({ borderWidth })}
          />
          {(selected.borderWidth ?? 0) > 0 && (
            <ColorField
              label="Border color"
              value={selected.borderColor ?? selected.bg}
              fallback="#4f46e5"
              disabled={readOnly}
              onChange={(borderColor) => onPaint({ borderColor })}
            />
          )}
          <ColorField
            label="Hover background"
            value={selected.hoverBg ?? selected.bg}
            fallback="#4338ca"
            disabled={readOnly}
            onChange={(hoverBg) => onPaint({ hoverBg })}
          />
          <ColorField
            label="Hover text color"
            value={selected.hoverColor ?? selected.color}
            fallback="#ffffff"
            disabled={readOnly}
            onChange={(hoverColor) => onPaint({ hoverColor })}
          />
        </div>
      )}

      {/* Image Sizing & Radius */}
      {['image', 'logo', 'product'].includes(selected.type) && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Image Style
          </span>
          <RangeField
            label="Image width"
            min={selected.type === 'image' ? 80 : 40}
            max={selected.type === 'image' ? 600 : selected.type === 'logo' ? 320 : 260}
            value={
              selected.width ??
              (selected.type === 'image' ? 600 : selected.type === 'logo' ? 160 : 140)
            }
            suffix="px"
            disabled={readOnly}
            onChange={(width) => onPaint({ width })}
          />
          {selected.type === 'image' && (
            <RangeField
              label="Image corner radius"
              min={0}
              max={64}
              value={selected.imageRadius ?? 4}
              suffix="px"
              disabled={readOnly}
              onChange={(imageRadius) => onPaint({ imageRadius })}
            />
          )}
        </div>
      )}

      {/* Per-Column Styling (Columns container) */}
      {selected.type === 'columns' && (
        <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Individual Column Styles
          </span>
          <div className="flex gap-1">
            {Array.from({ length: colCount }, (_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setActiveColIdx(idx)}
                className={cn(
                  'flex-1 rounded-md border py-1 text-xs font-medium transition-colors',
                  safeColIdx === idx
                    ? 'border-primary bg-primary/10 text-primary'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
              >
                Col {idx + 1}
              </button>
            ))}
          </div>
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={Boolean(currentColStyle.bgTransparent)}
              disabled={readOnly}
              onChange={(e) => updateColumnStyle({ bgTransparent: e.target.checked })}
            />
            Transparent column background
          </label>
          {!currentColStyle.bgTransparent && (
            <ColorField
              label={`Col ${safeColIdx + 1} background`}
              value={currentColStyle.bg || '#ffffff'}
              fallback="#ffffff"
              disabled={readOnly}
              onChange={(bg) => updateColumnStyle({ bg }, true)}
            />
          )}
          <RangeField
            label={`Col ${safeColIdx + 1} padding`}
            min={0}
            max={48}
            value={currentColStyle.padding ?? 8}
            suffix="px"
            disabled={readOnly}
            onChange={(padding) => updateColumnStyle({ padding }, true)}
          />
          <div className="flex flex-col gap-1">
            <span className="text-xs font-medium">Vertical align</span>
            <Segmented
              label="Column vertical align"
              value={currentColStyle.verticalAlign ?? 'top'}
              onChange={(verticalAlign) => updateColumnStyle({ verticalAlign })}
              options={['top', 'middle', 'bottom'] as const}
            />
          </div>
          <RangeField
            label="Column border width"
            min={0}
            max={8}
            value={currentColStyle.borderWidth ?? 0}
            suffix="px"
            disabled={readOnly}
            onChange={(borderWidth) => updateColumnStyle({ borderWidth }, true)}
          />
          {(currentColStyle.borderWidth ?? 0) > 0 && (
            <>
              <div className="flex flex-col gap-1">
                <Label htmlFor="col-b-style" className="text-xs">Border style</Label>
                <select
                  id="col-b-style"
                  disabled={readOnly}
                  value={currentColStyle.borderStyle ?? 'solid'}
                  onChange={(e) =>
                    updateColumnStyle({
                      borderStyle: e.target.value as ColumnStyle['borderStyle'],
                    })
                  }
                  className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                >
                  <option value="solid">Solid</option>
                  <option value="dashed">Dashed</option>
                  <option value="dotted">Dotted</option>
                </select>
              </div>
              <ColorField
                label="Column border color"
                value={currentColStyle.borderColor ?? '#e5e7eb'}
                fallback="#e5e7eb"
                disabled={readOnly}
                onChange={(borderColor) => updateColumnStyle({ borderColor }, true)}
              />
            </>
          )}
          <RangeField
            label="Column corner radius"
            min={0}
            max={32}
            value={currentColStyle.borderRadius ?? 0}
            suffix="px"
            disabled={readOnly}
            onChange={(borderRadius) => updateColumnStyle({ borderRadius }, true)}
          />
        </div>
      )}

      {/* Container Background, Border & Spacing */}
      <div className="flex flex-col gap-3 rounded-lg border border-border bg-muted/20 p-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {selected.type === 'spacer' ? 'Height' : 'Container & Spacing'}
        </span>
        {selected.type !== 'spacer' && (
          <label className="flex items-center gap-2 text-xs">
            <input
              type="checkbox"
              checked={Boolean(selected.bgTransparent)}
              disabled={readOnly}
              onChange={(e) => onUpdate({ bgTransparent: e.target.checked })}
            />
            Transparent background
          </label>
        )}
        {selected.type !== 'spacer' &&
          selected.type !== 'button' &&
          selected.type !== 'banner' &&
          !selected.bgTransparent && (
            <ColorField
              label="Background"
              value={selected.bg}
              fallback="#ffffff"
              disabled={readOnly}
              onChange={(bg) => onPaint({ bg })}
            />
          )}

        {selected.type === 'spacer' ? (
          <RangeField
            label="Height"
            min={0}
            max={160}
            value={selected.padding}
            suffix="px"
            disabled={readOnly}
            onChange={(padding) => onPaint({ padding })}
          />
        ) : (
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium">Padding</span>
              <button
                type="button"
                disabled={readOnly}
                onClick={() => {
                  if (hasPerSidePadding) {
                    onUpdate({
                      paddingTop: undefined,
                      paddingRight: undefined,
                      paddingBottom: undefined,
                      paddingLeft: undefined,
                    })
                  } else {
                    onUpdate({
                      paddingTop: selected.padding,
                      paddingRight: selected.padding,
                      paddingBottom: selected.padding,
                      paddingLeft: selected.padding,
                    })
                  }
                }}
                className="inline-flex items-center gap-1 text-[11px] text-primary hover:underline"
              >
                {hasPerSidePadding ? (
                  <>
                    <Link2 className="size-3" /> Link all sides
                  </>
                ) : (
                  <>
                    <Unlink2 className="size-3" /> 4-side padding
                  </>
                )}
              </button>
            </div>
            {!hasPerSidePadding ? (
              <RangeField
                label="All sides"
                min={0}
                max={64}
                value={selected.padding}
                suffix="px"
                disabled={readOnly}
                onChange={(padding) => onPaint({ padding })}
              />
            ) : (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { key: 'paddingTop', label: 'Top' },
                    { key: 'paddingRight', label: 'Right' },
                    { key: 'paddingBottom', label: 'Bottom' },
                    { key: 'paddingLeft', label: 'Left' },
                  ] as const
                ).map((side) => (
                  <label key={side.key} className="flex flex-col gap-0.5 text-[11px] text-muted-foreground">
                    <span>{side.label} (px)</span>
                    <Input
                      type="number"
                      min={0}
                      max={120}
                      disabled={readOnly}
                      value={selected[side.key] ?? selected.padding}
                      onChange={(e) =>
                        onUpdate({ [side.key]: Math.max(0, Math.min(200, Number(e.target.value) || 0)) })
                      }
                      className="h-8 text-xs text-foreground"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        )}

        {selected.type !== 'spacer' && selected.type !== 'button' && (
          <>
            <RangeField
              label="Border width"
              min={0}
              max={12}
              value={selected.borderWidth ?? 0}
              suffix="px"
              disabled={readOnly}
              onChange={(borderWidth) => onPaint({ borderWidth })}
            />
            {(selected.borderWidth ?? 0) > 0 && (
              <>
                <div className="flex flex-col gap-1">
                  <Label htmlFor="b-border-style" className="text-xs">Border style</Label>
                  <select
                    id="b-border-style"
                    disabled={readOnly}
                    value={selected.borderStyle ?? 'solid'}
                    onChange={(e) =>
                      onUpdate({ borderStyle: e.target.value as EmailBlock['borderStyle'] })
                    }
                    className="h-8 rounded-md border border-input bg-background px-2 text-xs"
                  >
                    <option value="solid">Solid</option>
                    <option value="dashed">Dashed</option>
                    <option value="dotted">Dotted</option>
                  </select>
                </div>
                <ColorField
                  label="Border color"
                  value={selected.borderColor ?? '#e5e7eb'}
                  fallback="#e5e7eb"
                  disabled={readOnly}
                  onChange={(borderColor) => onPaint({ borderColor })}
                />
              </>
            )}
            <RangeField
              label="Corner radius"
              min={0}
              max={32}
              value={selected.borderRadius ?? 0}
              suffix="px"
              disabled={readOnly}
              onChange={(borderRadius) => onPaint({ borderRadius })}
            />
          </>
        )}
      </div>
      </div>
      )}
    </div>
  )
}
