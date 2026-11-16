'use client'

import Link from 'next/link'
import { ArrowLeft, ChevronDown, ChevronUp, Copy, Plus, Trash2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Segmented } from '@/components/app/shared'
import { RichTextToolbar } from '@/components/email-builder/rich-text-toolbar'
import type { EmailBlock, MediaAsset, SocialPlatform } from '@/lib/api'
import { cn } from '@/lib/utils'

const SOCIAL_PLATFORMS: { value: SocialPlatform; label: string }[] = [
  { value: 'instagram', label: 'Instagram' },
  { value: 'facebook', label: 'Facebook' },
  { value: 'x', label: 'X (Twitter)' },
  { value: 'linkedin', label: 'LinkedIn' },
  { value: 'youtube', label: 'YouTube' },
  { value: 'tiktok', label: 'TikTok' },
  { value: 'pinterest', label: 'Pinterest' },
  { value: 'discord', label: 'Discord' },
  { value: 'website', label: 'Website' },
  { value: 'email', label: 'Email' },
]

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
}: BlockInspectorProps) {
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
            <Button
              type="button"
              size="xs"
              variant="outline"
              disabled={readOnly}
              onClick={() =>
                onUpdate({
                  socialItems: [
                    ...socialItems,
                    { platform: 'website', url: 'https://example.com', label: 'Website' },
                  ],
                })
              }
            >
              <Plus className="size-3" /> Add link
            </Button>
          </div>
          <div className="flex flex-col gap-2">
            {socialItems.map((item, idx) => (
              <div
                key={`${item.platform}-${idx}`}
                className="flex flex-col gap-1.5 rounded-md border border-border bg-background p-2"
              >
                <div className="flex items-center gap-1.5">
                  <select
                    aria-label="Social platform"
                    disabled={readOnly}
                    value={item.platform}
                    onChange={(e) => {
                      const next = [...socialItems]
                      next[idx] = { ...item, platform: e.target.value as SocialPlatform }
                      onUpdate({ socialItems: next })
                    }}
                    className="h-8 flex-1 rounded border border-input bg-background px-2 text-xs"
                  >
                    {SOCIAL_PLATFORMS.map((p) => (
                      <option key={p.value} value={p.value}>
                        {p.label}
                      </option>
                    ))}
                  </select>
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
                  placeholder="https://..."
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
            ))}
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
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center justify-between">
            <span className="text-sm font-medium">Image</span>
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
          </div>
          {library.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              No images yet.{' '}
              <Link href="/media" className="font-medium text-primary underline">
                Upload one in the Media Library
              </Link>
              .
            </p>
          ) : (
            <div className="grid grid-cols-3 gap-2">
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
        </div>
      )}

      {/* Alignment & Core Style */}
      {selected.type !== 'spacer' && (
        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-medium">Alignment</span>
          <Segmented
            label="Alignment"
            value={selected.align}
            onChange={(value) => onUpdate({ align: value })}
            options={['left', 'center', 'right'] as const}
          />
        </div>
      )}

      <div className="flex flex-col gap-3">
        <span className="text-sm font-medium">Style</span>
        {selected.type !== 'image' && selected.type !== 'spacer' && selected.type !== 'social' && (
          <ColorField
            label={selected.type === 'divider' ? 'Line color' : 'Text color'}
            value={selected.color}
            fallback="#1f2937"
            disabled={readOnly}
            onChange={(color) => onPaint({ color })}
          />
        )}
        {selected.type !== 'spacer' && selected.type !== 'divider' && selected.type !== 'banner' && (
          <ColorField
            label={selected.type === 'button' ? 'Button color' : 'Background'}
            value={selected.bg}
            fallback="#ffffff"
            disabled={readOnly}
            onChange={(bg) => onPaint({ bg })}
          />
        )}
        {!['image', 'divider', 'spacer', 'logo', 'social', 'columns'].includes(selected.type) && (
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
        {selected.type === 'logo' && !selected.image && (
          <RangeField
            label="Text size"
            min={12}
            max={48}
            value={selected.size}
            suffix="px"
            disabled={readOnly}
            onChange={(size) => onPaint({ size })}
          />
        )}
        {['image', 'logo', 'product'].includes(selected.type) && (
          <RangeField
            label="Image size"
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
        )}
        <RangeField
          label={selected.type === 'spacer' ? 'Height' : 'Spacing'}
          min={0}
          max={selected.type === 'spacer' ? 160 : 64}
          value={selected.padding}
          suffix="px"
          disabled={readOnly}
          onChange={(padding) => onPaint({ padding })}
        />
      </div>
    </div>
  )
}
