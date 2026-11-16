'use client'

import { Globe, Mail, Plus, Share2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { EmailBlock, SocialItem, TemplateGlobalStyle } from '@/lib/api'
import { applySampleTags } from '@/lib/email-design'
import { sanitizeRichHtml } from '@/lib/sanitize-html'
import { cn } from '@/lib/utils'

const COLUMN_GRID: Record<NonNullable<EmailBlock['columnLayout']>, string> = {
  '50-50': 'grid-cols-2',
  '60-40': 'grid-cols-[3fr_2fr]',
  '40-60': 'grid-cols-[2fr_3fr]',
  '33-33-33': 'grid-cols-3',
  '25-75': 'grid-cols-[1fr_3fr]',
  '75-25': 'grid-cols-[3fr_1fr]',
}

const SOCIAL_COLORS: Record<string, string> = {
  instagram: '#E1306C',
  facebook: '#1877F2',
  x: '#111827',
  linkedin: '#0A66C2',
  youtube: '#FF0000',
  tiktok: '#111827',
  pinterest: '#E60023',
  discord: '#5865F2',
  website: '#4F46E5',
  email: '#0D9488',
}

const SOCIAL_SHORT: Record<string, string> = {
  instagram: 'IG',
  facebook: 'FB',
  x: 'X',
  linkedin: 'in',
  youtube: 'YT',
  tiktok: 'TT',
  pinterest: 'PI',
  discord: 'DC',
  website: 'Web',
  email: '@',
}

const COLUMN_CHILD_TYPES: { type: EmailBlock['type']; label: string }[] = [
  { type: 'heading', label: 'Heading' },
  { type: 'paragraph', label: 'Paragraph' },
  { type: 'image', label: 'Image' },
  { type: 'button', label: 'Button' },
  { type: 'divider', label: 'Divider' },
  { type: 'spacer', label: 'Spacer' },
  { type: 'social', label: 'Social icons' },
  { type: 'product', label: 'Product card' },
]

function Picture({
  src,
  alt,
  className,
  width,
}: {
  src?: string
  alt: string
  className?: string
  width?: number
}) {
  const style = {
    width: width ?? '100%',
    maxWidth: '100%',
    height: src ? 'auto' : Math.round((width ?? 220) * 0.58),
  } as React.CSSProperties
  if (!src) {
    return (
      <div
        style={style}
        className={cn(
          'inline-flex items-center justify-center rounded-md border border-dashed border-border bg-muted/60 text-xs text-muted-foreground',
          className,
        )}
      >
        Choose an image
      </div>
    )
  }
  return <img src={src} alt={alt} style={style} className={className} />
}

function renderSocialBadge(
  item: SocialItem,
  theme: NonNullable<EmailBlock['socialTheme']>,
  shape: NonNullable<EmailBlock['socialShape']>,
  size: number,
) {
  const brandColor = SOCIAL_COLORS[item.platform] ?? '#4F46E5'
  const radius =
    shape === 'circle' ? '9999px' : shape === 'rounded' ? '6px' : '0px'
  let bg = brandColor
  let color = '#ffffff'
  let border = 'none'

  if (theme === 'dark') {
    bg = '#111827'
    color = '#ffffff'
  } else if (theme === 'light') {
    bg = '#f3f4f6'
    color = '#1f2937'
    border = '1px solid #d1d5db'
  } else if (theme === 'outline') {
    bg = 'transparent'
    color = brandColor
    border = `1px solid ${brandColor}`
  }

  if (shape === 'plain') {
    bg = 'transparent'
    color = theme === 'dark' || theme === 'light' ? '#1f2937' : brandColor
    border = 'none'
  }

  return (
    <span
      title={item.label || item.platform}
      className="inline-flex items-center justify-center font-bold select-none"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: bg,
        color,
        border,
        fontSize: Math.max(10, Math.round(size * 0.36)),
      }}
    >
      {item.platform === 'website' ? (
        <Globe style={{ width: size * 0.45, height: size * 0.45 }} />
      ) : item.platform === 'email' ? (
        <Mail style={{ width: size * 0.45, height: size * 0.45 }} />
      ) : (
        SOCIAL_SHORT[item.platform] ?? item.platform.slice(0, 2).toUpperCase()
      )}
    </span>
  )
}

type BlockViewProps = {
  block: EmailBlock
  showSampleTags: boolean
  globalStyle?: Partial<TemplateGlobalStyle>
  selectedId?: string | null
  readOnly?: boolean
  onSelectBlock?: (id: string) => void
  onAddColumnChild?: (columnBlockId: string, colIndex: number, type: EmailBlock['type']) => void
}

export function BlockView({
  block,
  showSampleTags,
  globalStyle,
  selectedId,
  readOnly,
  onSelectBlock,
  onAddColumnChild,
}: BlockViewProps) {
  const linkColor = globalStyle?.linkColor || '#4f46e5'
  const display = (text: string) => (showSampleTags ? applySampleTags(text) : text)
  const renderHtml = (raw: string, customLinkColor = linkColor) =>
    sanitizeRichHtml(display(raw), customLinkColor)

  const suppressNavClick = (event: React.MouseEvent) => {
    if ((event.target as HTMLElement).closest('a')) {
      event.preventDefault()
    }
  }

  const style = {
    textAlign: block.align,
    color: block.color || globalStyle?.textColor || '#1f2937',
    backgroundColor: block.bg || globalStyle?.contentBg || '#ffffff',
    padding: block.padding,
    fontSize: block.size,
    fontFamily: block.font || globalStyle?.fontFamily || 'Inter',
  } as React.CSSProperties

  switch (block.type) {
    case 'logo':
      return (
        <div style={style} className="font-bold tracking-tight">
          {block.image ? (
            <img
              src={block.image}
              alt={display(block.text)}
              style={{ width: block.width ?? 160, maxWidth: '100%', height: 'auto' }}
              className="inline-block"
            />
          ) : (
            display(block.text)
          )}
        </div>
      )

    case 'heading':
      return (
        <h2
          style={style}
          className="font-bold leading-tight [&_a]:underline"
          onClick={suppressNavClick}
          dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
        />
      )

    case 'paragraph':
      return (
        <div
          style={style}
          className="leading-relaxed [&_a]:underline"
          onClick={suppressNavClick}
          dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
        />
      )

    case 'image':
      return (
        <div style={{ textAlign: block.align, backgroundColor: block.bg, padding: block.padding }}>
          <Picture
            src={block.image}
            alt={display(block.text)}
            width={block.width ?? 600}
            className="inline-block rounded"
          />
        </div>
      )

    case 'button': {
      const fill = ['#fff', '#ffffff'].includes((block.bg || '').toLowerCase())
        ? linkColor
        : block.bg
      const btnCls = `zm-canvas-btn-${block.id.replace(/[^a-zA-Z0-9_-]/g, '')}`
      const hasHover = Boolean(block.hoverBg || block.hoverColor)
      return (
        <div
          style={{
            textAlign: block.align,
            padding: block.padding,
            backgroundColor: globalStyle?.contentBg || '#ffffff',
            fontFamily: block.font || globalStyle?.fontFamily,
          }}
        >
          {hasHover && (
            <style>{`.${btnCls}:hover { ${block.hoverBg ? `background-color: ${block.hoverBg} !important;` : ''} ${block.hoverColor ? `color: ${block.hoverColor} !important;` : ''} }`}</style>
          )}
          <span
            className={cn(
              btnCls,
              'inline-block transition-colors',
              block.fullWidth && 'block w-full text-center',
            )}
            style={{
              backgroundColor: fill,
              color: block.color,
              fontSize: block.size,
              fontWeight: block.fontWeight ?? '700',
              borderRadius: block.borderRadius ?? 6,
              padding: `${block.paddingY ?? 12}px ${block.paddingX ?? 22}px`,
              border:
                (block.borderWidth ?? 0) > 0
                  ? `${block.borderWidth}px solid ${block.borderColor || fill}`
                  : 'none',
            }}
          >
            {display(block.text || 'Button')}
          </span>
        </div>
      )
    }

    case 'divider':
      return (
        <div style={style}>
          <hr style={{ borderColor: block.color }} className="border-t" />
        </div>
      )

    case 'spacer':
      return <div style={{ height: block.padding }} aria-hidden />

    case 'columns': {
      const cols = block.columns ?? []
      if (cols.length === 0) {
        const [left, right] = (block.text || '').split('|')
        return (
          <div style={style} className="grid grid-cols-2 gap-4">
            <div
              className="rounded-md bg-muted p-3 text-left [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: renderHtml(left ?? '') }}
            />
            <div
              className="rounded-md bg-muted p-3 text-left [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: renderHtml(right ?? '') }}
            />
          </div>
        )
      }
      const gridCls = COLUMN_GRID[block.columnLayout ?? '50-50'] ?? 'grid-cols-2'
      return (
        <div style={{ padding: block.padding, backgroundColor: block.bg }}>
          <div
            className={cn('grid items-start', gridCls)}
            style={{ gap: block.columnGap ?? 16 }}
          >
            {cols.map((colBlocks, colIndex) => (
              <div
                key={`${block.id}-col-${colIndex}`}
                className="flex min-h-[72px] flex-col gap-1 rounded-md border border-dashed border-border/80 bg-muted/20 p-1.5"
              >
                {colBlocks.map((child) => {
                  const isChildSelected = selectedId === child.id
                  return (
                    <div
                      key={child.id}
                      role="button"
                      tabIndex={0}
                      onClick={(event) => {
                        event.stopPropagation()
                        onSelectBlock?.(child.id)
                      }}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter' || event.key === ' ') {
                          event.preventDefault()
                          event.stopPropagation()
                          onSelectBlock?.(child.id)
                        }
                      }}
                      className={cn(
                        'cursor-pointer rounded outline-2 -outline-offset-2 outline-transparent transition-colors hover:outline-primary/40',
                        isChildSelected && 'outline-primary',
                      )}
                    >
                      <BlockView
                        block={child}
                        showSampleTags={showSampleTags}
                        globalStyle={globalStyle}
                        selectedId={selectedId}
                        readOnly={readOnly}
                        onSelectBlock={onSelectBlock}
                        onAddColumnChild={onAddColumnChild}
                      />
                    </div>
                  )
                })}
                {!readOnly && onAddColumnChild && (
                  <DropdownMenu>
                    <DropdownMenuTrigger
                      render={
                        <button
                          type="button"
                          onClick={(e) => e.stopPropagation()}
                          className="mt-1 flex w-full items-center justify-center gap-1 rounded border border-dashed border-border py-1 text-[11px] font-medium text-muted-foreground hover:border-primary hover:text-primary"
                        >
                          <Plus className="size-3" /> Add block
                        </button>
                      }
                    />
                    <DropdownMenuContent align="center">
                      {COLUMN_CHILD_TYPES.map((opt) => (
                        <DropdownMenuItem
                          key={opt.type}
                          onClick={(e) => {
                            e.stopPropagation()
                            onAddColumnChild(block.id, colIndex, opt.type)
                          }}
                        >
                          {opt.label}
                        </DropdownMenuItem>
                      ))}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            ))}
          </div>
        </div>
      )
    }

    case 'social': {
      const items = block.socialItems ?? []
      if (items.length === 0) {
        return <div style={style}>{display(block.text)}</div>
      }
      const alignCls =
        block.align === 'left'
          ? 'justify-start'
          : block.align === 'right'
            ? 'justify-end'
            : 'justify-center'
      return (
        <div
          style={{ padding: block.padding, backgroundColor: block.bg }}
          className={cn('flex flex-wrap items-center', alignCls)}
        >
          <div className="flex flex-wrap items-center" style={{ gap: block.socialGap ?? 10 }}>
            {items.map((item, idx) => (
              <span key={`${item.platform}-${idx}`} className="inline-flex">
                {renderSocialBadge(
                  item,
                  block.socialTheme ?? 'brand',
                  block.socialShape ?? 'circle',
                  block.socialSize ?? 32,
                )}
              </span>
            ))}
          </div>
        </div>
      )
    }

    case 'product': {
      const meta = block.productMeta
      if (!meta) {
        return (
          <div style={style} className="flex items-center gap-4 text-left">
            <Picture
              src={block.image}
              alt=""
              width={block.width ?? 100}
              className="rounded-md object-cover"
            />
            <span className="font-medium">{display(block.text)}</span>
          </div>
        )
      }
      const isVertical = meta.layout === 'vertical'
      return (
        <div style={{ padding: block.padding, backgroundColor: block.bg, fontFamily: style.fontFamily }}>
          <div
            className={cn(
              'overflow-hidden rounded-lg border p-4',
              isVertical ? 'flex flex-col gap-3' : 'flex flex-col gap-4 sm:flex-row sm:items-start',
            )}
            style={{ borderColor: meta.borderColor || '#e5e7eb' }}
          >
            <div className={cn(isVertical ? 'w-full text-center' : 'shrink-0')}>
              <Picture
                src={block.image}
                alt={meta.title}
                width={block.width ?? (isVertical ? 260 : 140)}
                className="inline-block rounded-md object-cover"
              />
            </div>
            <div
              className="flex flex-1 flex-col gap-1.5"
              style={{ textAlign: isVertical ? block.align : 'left' }}
            >
              {meta.badge && (
                <span
                  className="inline-block w-fit rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase"
                  style={{
                    backgroundColor: `${meta.buttonColor || linkColor}1a`,
                    color: meta.buttonColor || linkColor,
                    marginInline: isVertical && block.align === 'center' ? 'auto' : undefined,
                  }}
                >
                  {display(meta.badge)}
                </span>
              )}
              <h3 className="text-base font-bold text-foreground">{display(meta.title)}</h3>
              {meta.description && (
                <p
                  className="text-xs leading-relaxed text-muted-foreground"
                  onClick={suppressNavClick}
                  dangerouslySetInnerHTML={{ __html: renderHtml(meta.description) }}
                />
              )}
              {(meta.price || meta.compareAtPrice) && (
                <div className="flex items-baseline gap-2 pt-0.5">
                  <span className="text-sm font-bold text-foreground">{display(meta.price)}</span>
                  {meta.compareAtPrice && (
                    <span className="text-xs text-muted-foreground line-through">
                      {display(meta.compareAtPrice)}
                    </span>
                  )}
                </div>
              )}
              {meta.ctaLabel && (
                <div className="pt-1.5">
                  <span
                    className="inline-block rounded-md px-4 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: meta.buttonColor || linkColor,
                      color: meta.buttonTextColor || '#ffffff',
                    }}
                  >
                    {display(meta.ctaLabel)}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      )
    }

    case 'banner': {
      const meta = block.bannerMeta
      if (!meta) {
        return (
          <div
            style={style}
            className="font-semibold [&_a]:underline"
            onClick={suppressNavClick}
            dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
          />
        )
      }
      return (
        <div style={{ padding: block.padding, backgroundColor: globalStyle?.contentBg || '#ffffff', fontFamily: style.fontFamily }}>
          <div
            className="rounded-lg p-6"
            style={{
              backgroundColor: meta.accentColor || linkColor,
              color: block.color || '#ffffff',
              textAlign: block.align,
            }}
          >
            {meta.eyebrow && (
              <p className="mb-1 text-[11px] font-bold tracking-wider uppercase opacity-90">
                {display(meta.eyebrow)}
              </p>
            )}
            {meta.headline && (
              <h3 className="text-xl font-bold leading-snug">{display(meta.headline)}</h3>
            )}
            {meta.subtext && (
              <p
                className="mt-2 text-xs leading-relaxed opacity-95"
                onClick={suppressNavClick}
                dangerouslySetInnerHTML={{ __html: renderHtml(meta.subtext, meta.ctaColor || '#ffffff') }}
              />
            )}
            <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
              {meta.showCoupon && meta.couponCode && (
                <span
                  className="inline-block rounded border border-dashed px-3 py-1 font-mono text-xs font-bold tracking-wider"
                  style={{ borderColor: meta.ctaColor || '#ffffff', color: meta.ctaColor || '#ffffff' }}
                >
                  CODE: {display(meta.couponCode)}
                </span>
              )}
              {meta.ctaLabel && (
                <span
                  className="inline-block rounded-md px-4 py-2 text-xs font-bold"
                  style={{
                    backgroundColor: meta.ctaColor || '#ffffff',
                    color: meta.accentColor || linkColor,
                  }}
                >
                  {display(meta.ctaLabel)}
                </span>
              )}
            </div>
          </div>
        </div>
      )
    }

    case 'footer': {
      const unsubLabel = block.unsubscribeText || 'Unsubscribe'
      const showUnsub = block.showUnsubscribe !== false
      const rawFooter = block.text || ''
      const hasInlineTag = rawFooter.includes('unsubscribe_url')
      const resolvedHtml = renderHtml(
        rawFooter.replace(
          /\{\{\s*unsubscribe_url\s*\}\}/g,
          `<a href="#unsubscribe">${unsubLabel}</a>`,
        ),
        '#6b7280',
      )
      return (
        <div
          style={style}
          className="leading-relaxed [&_a]:underline"
          onClick={suppressNavClick}
        >
          <span dangerouslySetInnerHTML={{ __html: resolvedHtml }} />
          {!hasInlineTag && showUnsub && (
            <>
              {rawFooter.trim() ? <br /> : null}
              <a href="#unsubscribe" style={{ color: '#6b7280' }}>
                {unsubLabel}
              </a>
            </>
          )}
        </div>
      )
    }

    default:
      return (
        <div
          style={style}
          className="leading-relaxed [&_a]:underline"
          onClick={suppressNavClick}
          dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
        />
      )
  }
}

export { Share2 }
