'use client'

import { Plus, Share2 } from 'lucide-react'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  SOCIAL_PLATFORM_MAP,
  SocialBrandIcon,
} from '@/components/email-builder/social-icons'
import type { EmailBlock, SocialItem, TemplateGlobalStyle } from '@/lib/api'
import { applySampleTags, blockPaddingCss, resolveEmailFontStack } from '@/lib/email-design'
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
  inColumn = false,
}: {
  src?: string
  alt: string
  className?: string
  width?: number
  inColumn?: boolean
}) {
  if (!src) {
    const emptyStyle = {
      width: inColumn ? '100%' : (width ?? '100%'),
      maxWidth: '100%',
      height: inColumn ? 112 : Math.min(180, Math.round((width ?? 220) * 0.45)),
    } as React.CSSProperties
    return (
      <div
        style={emptyStyle}
        className={cn(
          'flex items-center justify-center rounded-md border border-dashed border-border bg-muted/60 px-2 text-center text-xs text-muted-foreground',
          className,
        )}
      >
        Choose an image
      </div>
    )
  }
  const style = {
    width: width ?? '100%',
    maxWidth: '100%',
    height: 'auto',
  } as React.CSSProperties
  return <img src={src} alt={alt} style={style} className={className} />
}

function renderSocialBadge(
  item: SocialItem,
  theme: NonNullable<EmailBlock['socialTheme']>,
  shape: NonNullable<EmailBlock['socialShape']>,
  size: number,
) {
  const meta = SOCIAL_PLATFORM_MAP[item.platform] ?? SOCIAL_PLATFORM_MAP.website
  const radius =
    shape === 'circle'
      ? '9999px'
      : shape === 'rounded'
        ? `${Math.max(4, Math.round(size * 0.19))}px`
        : '0px'
  let bg = meta.brandColor
  let color = meta.brandFg
  let border = 'none'

  if (theme === 'dark') {
    bg = '#111827'
    color = '#ffffff'
  } else if (theme === 'light') {
    bg = '#f3f4f6'
    color = '#1f2937'
    border = '1px solid #d1d5db'
  } else if (theme === 'white') {
    bg = '#ffffff'
    color = '#111827'
  } else if (theme === 'outline') {
    bg = 'transparent'
    color = meta.outlineColor
    border = `1.5px solid ${meta.outlineColor}`
  }

  if (shape === 'plain') {
    bg = 'transparent'
    border = 'none'
    if (theme === 'dark') color = '#111827'
    else if (theme === 'light') color = '#6b7280'
    else if (theme === 'white') color = '#ffffff'
    else color = meta.outlineColor
  }

  const glyphSize = Math.round(size * (shape === 'plain' ? 0.75 : 0.525))

  return (
    <span
      title={item.label || meta.label}
      className="inline-flex items-center justify-center select-none"
      style={{
        width: size,
        height: size,
        borderRadius: radius,
        backgroundColor: bg,
        color,
        border,
        boxSizing: 'border-box',
      }}
    >
      <SocialBrandIcon platform={item.platform} size={glyphSize} />
    </span>
  )
}

type BlockViewProps = {
  block: EmailBlock
  showSampleTags: boolean
  globalStyle?: Partial<TemplateGlobalStyle>
  selectedId?: string | null
  readOnly?: boolean
  inColumn?: boolean
  onSelectBlock?: (id: string) => void
  onAddColumnChild?: (columnBlockId: string, colIndex: number, type: EmailBlock['type']) => void
}

export function BlockView({
  block,
  showSampleTags,
  globalStyle,
  selectedId,
  readOnly,
  inColumn = false,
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

  const bodyFont =
    resolveEmailFontStack(globalStyle?.fontFamily) || 'Inter, Arial, Helvetica, sans-serif'
  const headingFont = resolveEmailFontStack(globalStyle?.headingFont) || bodyFont
  const blockFont = resolveEmailFontStack(block.font)
  const resolvedFont = blockFont || (block.type === 'heading' ? headingFont : bodyFont)

  const style = {
    textAlign: block.align,
    color:
      block.color ||
      (block.type === 'heading' ? globalStyle?.headingColor : undefined) ||
      globalStyle?.textColor ||
      '#1f2937',
    backgroundColor: block.bgTransparent
      ? 'transparent'
      : block.bg || globalStyle?.contentBg || '#ffffff',
    padding: blockPaddingCss(block),
    fontSize: block.size || globalStyle?.fontSize || 15,
    fontFamily: resolvedFont,
    lineHeight: block.lineHeight ?? globalStyle?.lineHeight ?? 1.5,
    letterSpacing: block.letterSpacing ? `${block.letterSpacing}px` : undefined,
    fontWeight: block.fontWeight,
    border:
      block.type !== 'button' && block.type !== 'spacer' && (block.borderWidth ?? 0) > 0
        ? `${block.borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor || '#e5e7eb'}`
        : undefined,
    borderRadius:
      block.type !== 'button' && block.type !== 'spacer' && (block.borderRadius ?? 0) > 0
        ? block.borderRadius
        : undefined,
  } as React.CSSProperties

  const linkCls = globalStyle?.linkUnderline === false ? '[&_a]:no-underline' : '[&_a]:underline'

  switch (block.type) {
    case 'logo':
      return (
        <div style={style} className="font-bold tracking-tight">
          {block.image ? (
            <img
              src={block.image}
              alt={display(block.text)}
              style={{
                maxWidth: block.width ?? 160,
                maxHeight: 56,
                width: 'auto',
                height: 'auto',
              }}
              className="inline-block"
            />
          ) : (
            display(block.text)
          )}
        </div>
      )

    case 'heading': {
      const HeadingTag = block.headingLevel ?? 'h2'
      return (
        <HeadingTag
          style={{ ...style, lineHeight: block.lineHeight ?? 1.25 }}
          className={cn('font-bold', linkCls)}
          onClick={suppressNavClick}
          dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
        />
      )
    }

    case 'paragraph': {
      const hasInsetCard = !inColumn && (block.borderWidth ?? 0) > 0
      if (hasInsetCard) {
        return (
          <div
            style={{
              padding: '10px 32px',
              backgroundColor: globalStyle?.contentBg || '#ffffff',
            }}
          >
            <div
              style={style}
              className={cn(linkCls)}
              onClick={suppressNavClick}
              dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
            />
          </div>
        )
      }
      return (
        <div
          style={style}
          className={cn(linkCls)}
          onClick={suppressNavClick}
          dangerouslySetInnerHTML={{ __html: renderHtml(block.text) }}
        />
      )
    }

    case 'image':
      return (
        <div
          style={{
            textAlign: block.align,
            backgroundColor: block.bgTransparent ? 'transparent' : block.bg,
            padding: blockPaddingCss(block),
            border:
              (block.borderWidth ?? 0) > 0
                ? `${block.borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor || '#e5e7eb'}`
                : undefined,
            borderRadius: (block.borderRadius ?? 0) > 0 ? block.borderRadius : undefined,
          }}
        >
          <span
            className={cn(
              'max-w-full overflow-hidden',
              !block.image && inColumn ? 'block w-full' : 'inline-block',
            )}
            style={{ borderRadius: block.imageRadius ?? 4 }}
          >
            <Picture
              src={block.image}
              alt={display(block.text)}
              width={block.width ?? 600}
              inColumn={inColumn}
              className="block"
            />
          </span>
        </div>
      )

    case 'button': {
      const hasBorder = (block.borderWidth ?? 0) > 0
      const fill =
        hasBorder && block.bg
          ? block.bg
          : ['#fff', '#ffffff'].includes((block.bg || '').toLowerCase())
            ? globalStyle?.buttonBg || linkColor
            : block.bg
      const btnCls = `zm-canvas-btn-${block.id.replace(/[^a-zA-Z0-9_-]/g, '')}`
      const hasHover = Boolean(block.hoverBg || block.hoverColor)
      return (
        <div
          style={{
            textAlign: block.align,
            padding: blockPaddingCss(block),
            backgroundColor: block.bgTransparent ? 'transparent' : globalStyle?.contentBg || '#ffffff',
            fontFamily: resolvedFont,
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
              color: block.color || globalStyle?.buttonColor || '#ffffff',
              fontFamily: resolvedFont,
              fontSize: block.size,
              fontWeight: block.fontWeight ?? '700',
              borderRadius: block.borderRadius ?? globalStyle?.buttonRadius ?? 6,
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

    case 'divider': {
      const hrMargin =
        block.align === 'center' ? '0 auto' : block.align === 'right' ? '0 0 0 auto' : '0'
      return (
        <div style={style}>
          <hr
            style={{
              border: 0,
              borderTop: `${block.dividerThickness ?? 1}px ${block.dividerStyle ?? 'solid'} ${block.color || '#e5e7eb'}`,
              width: `${block.dividerWidth ?? 100}%`,
              margin: hrMargin,
            }}
          />
        </div>
      )
    }

    case 'spacer':
      return (
        <div
          style={{
            height: block.padding,
            backgroundColor: block.bgTransparent ? 'transparent' : block.bg || undefined,
          }}
          aria-hidden
        />
      )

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
        <div
          style={{
            padding: blockPaddingCss(block),
            backgroundColor: block.bgTransparent ? 'transparent' : block.bg,
            border:
              (block.borderWidth ?? 0) > 0
                ? `${block.borderWidth}px ${block.borderStyle ?? 'solid'} ${block.borderColor || '#e5e7eb'}`
                : undefined,
            borderRadius: (block.borderRadius ?? 0) > 0 ? block.borderRadius : undefined,
          }}
        >
          <div
            className={cn('grid items-stretch', gridCls)}
            style={{ gap: block.columnGap ?? 16 }}
          >
            {cols.map((colBlocks, colIndex) => {
              const cs = block.columnStyles?.[colIndex]
              const justifyCls =
                cs?.verticalAlign === 'middle'
                  ? 'justify-center'
                  : cs?.verticalAlign === 'bottom'
                    ? 'justify-end'
                    : 'justify-start'
              return (
                <div
                  key={`${block.id}-col-${colIndex}`}
                  onDragOver={(event) => {
                    if (readOnly) return
                    event.preventDefault()
                    event.stopPropagation()
                  }}
                  onDrop={(event) => {
                    if (readOnly || !onAddColumnChild) return
                    const payload = event.dataTransfer.getData('text/plain')
                    if (!payload.startsWith('add:')) return
                    const dropType = payload.slice(4) as EmailBlock['type']
                    if (dropType === 'columns' || dropType === 'footer') return
                    event.preventDefault()
                    event.stopPropagation()
                    onAddColumnChild(block.id, colIndex, dropType)
                  }}
                  style={{
                    backgroundColor: cs?.bgTransparent
                      ? 'transparent'
                      : cs?.bg || undefined,
                    padding: cs?.padding !== undefined ? cs.padding : 6,
                    border:
                      (cs?.borderWidth ?? 0) > 0
                        ? `${cs?.borderWidth}px ${cs?.borderStyle ?? 'solid'} ${cs?.borderColor || '#e5e7eb'}`
                        : undefined,
                    borderRadius: cs?.borderRadius ?? 6,
                  }}
                  className={cn(
                    'flex min-h-[72px] min-w-0 flex-col gap-1 overflow-hidden transition-colors',
                    justifyCls,
                    !(cs?.borderWidth && cs.borderWidth > 0) &&
                      'border border-dashed border-border/70',
                    !cs?.bg && !cs?.bgTransparent && 'bg-muted/15',
                  )}
                >
                  {colBlocks.length === 0 && (
                    <div className="flex flex-1 items-center justify-center py-3 text-center text-[11px] text-muted-foreground">
                      Drop block here
                    </div>
                  )}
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
                          inColumn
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
              )
            })}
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
      const surfaceBg = block.bgTransparent ? 'transparent' : block.bg || globalStyle?.contentBg || '#ffffff'
      const rawHex = surfaceBg.replace('#', '')
      const fullHex = rawHex.length === 3 ? rawHex.split('').map((c) => c + c).join('') : rawHex
      const isDarkSurface =
        fullHex.length === 6 &&
        !Number.isNaN(parseInt(fullHex, 16)) &&
        (0.299 * parseInt(fullHex.slice(0, 2), 16) +
          0.587 * parseInt(fullHex.slice(2, 4), 16) +
          0.114 * parseInt(fullHex.slice(4, 6), 16)) /
          255 <
          0.45
      const descColor = isDarkSurface ? '#d1d5db' : '#4b5563'
      return (
        <div style={{ padding: blockPaddingCss(block), backgroundColor: surfaceBg, fontFamily: style.fontFamily }}>
          <div
            className={cn(
              'overflow-hidden rounded-lg border p-4',
              isVertical ? 'flex flex-col gap-3' : 'flex flex-col gap-4 sm:flex-row sm:items-start',
            )}
            style={{ borderColor: meta.borderColor || '#e5e7eb', backgroundColor: surfaceBg }}
          >
            <div className={cn(isVertical ? 'w-full text-center' : 'shrink-0')}>
              <Picture
                src={block.image}
                alt={meta.title}
                width={block.width ?? (isVertical ? 260 : 140)}
                inColumn={inColumn}
                className="inline-block rounded-md object-cover"
              />
            </div>
            <div
              className="flex flex-1 flex-col gap-1.5"
              style={{ textAlign: isVertical ? block.align : 'left', color: style.color }}
            >
              {meta.badge && (
                <span
                  className="inline-block w-fit rounded-full px-2.5 py-0.5 text-[10px] font-bold tracking-wider uppercase"
                  style={{
                    backgroundColor: meta.buttonColor || linkColor,
                    color: meta.buttonTextColor || '#ffffff',
                    marginInline: isVertical && block.align === 'center' ? 'auto' : undefined,
                  }}
                >
                  {display(meta.badge)}
                </span>
              )}
              <h3
                className="text-base font-bold"
                style={{ color: style.color, fontFamily: blockFont || headingFont }}
              >
                {display(meta.title)}
              </h3>
              {meta.description && (
                <p
                  className="text-xs leading-relaxed"
                  style={{ color: descColor }}
                  onClick={suppressNavClick}
                  dangerouslySetInnerHTML={{ __html: renderHtml(meta.description) }}
                />
              )}
              {(meta.price || meta.compareAtPrice) && (
                <div className="flex items-baseline gap-2 pt-0.5">
                  <span className="text-sm font-bold" style={{ color: style.color }}>
                    {display(meta.price)}
                  </span>
                  {meta.compareAtPrice && (
                    <span className="text-xs line-through" style={{ color: '#9ca3af' }}>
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
      const bannerActionJustify =
        block.align === 'left'
          ? 'justify-start'
          : block.align === 'right'
            ? 'justify-end'
            : 'justify-center'
      const bannerRadius = block.borderRadius ?? 8
      return (
        <div
          style={{
            padding: blockPaddingCss(block),
            backgroundColor: block.bgTransparent ? 'transparent' : block.bg || globalStyle?.contentBg || '#ffffff',
            fontFamily: style.fontFamily,
          }}
        >
          <div
            style={{
              backgroundColor: meta.accentColor || linkColor,
              color: block.color || '#ffffff',
              textAlign: block.align,
              borderRadius: bannerRadius,
              padding: `${block.paddingY ?? 28}px ${block.paddingX ?? 28}px`,
            }}
          >
            {meta.eyebrow && (
              <p className="mb-2 text-[11px] font-bold tracking-widest uppercase opacity-90">
                {display(meta.eyebrow)}
              </p>
            )}
            {meta.headline && (
              <h3
                className="font-bold leading-tight"
                style={{
                  fontSize: Math.max(22, block.size || 24),
                  fontFamily: blockFont || headingFont,
                }}
              >
                {display(meta.headline)}
              </h3>
            )}
            {meta.subtext && (
              <p
                className="mt-2 text-xs leading-relaxed opacity-95"
                onClick={suppressNavClick}
                dangerouslySetInnerHTML={{ __html: renderHtml(meta.subtext, meta.ctaColor || '#ffffff') }}
              />
            )}
            {(meta.ctaLabel || (meta.showCoupon && meta.couponCode)) && (
              <div className={cn('mt-4 flex flex-wrap items-center gap-2', bannerActionJustify)}>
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
                    className="inline-block rounded-md px-5 py-2.5 text-xs font-bold"
                    style={{
                      backgroundColor: meta.ctaColor || '#ffffff',
                      color: meta.accentColor || linkColor,
                    }}
                  >
                    {display(meta.ctaLabel)}
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      )
    }

    case 'footer': {
      const unsubLabel = block.unsubscribeText || 'Unsubscribe'
      const showUnsub = block.showUnsubscribe !== false
      const rawFooter = block.text || ''
      const hasInlineTag = rawFooter.includes('unsubscribe_url')
      const footerLinkColor = block.color || '#6b7280'
      const resolvedHtml = renderHtml(
        rawFooter.replace(
          /\{\{\s*unsubscribe_url\s*\}\}/g,
          `<a href="#unsubscribe">${unsubLabel}</a>`,
        ),
        footerLinkColor,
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
              <a href="#unsubscribe" style={{ color: footerLinkColor }}>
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
