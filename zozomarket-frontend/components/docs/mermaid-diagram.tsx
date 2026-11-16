'use client'

import { useEffect, useId, useState } from 'react'
import { useTheme } from 'next-themes'
import { Code2, Workflow } from 'lucide-react'
import { Button } from '@/components/ui/button'

export function MermaidDiagram({ chart }: { chart: string }) {
  const uid = useId().replace(/:/g, '')
  const { resolvedTheme } = useTheme()
  const [svg, setSvg] = useState<string>('')
  const [error, setError] = useState<string | null>(null)
  const [showSource, setShowSource] = useState(false)

  useEffect(() => {
    let active = true
    setError(null)

    import('mermaid')
      .then(async ({ default: mermaid }) => {
        mermaid.initialize({
          startOnLoad: false,
          theme: resolvedTheme === 'dark' ? 'dark' : 'default',
          securityLevel: 'strict',
          fontFamily: 'inherit',
        })
        const { svg: rendered } = await mermaid.render(`mmd-${uid}-${resolvedTheme ?? 'light'}`, chart)
        if (active) setSvg(rendered)
      })
      .catch((err) => {
        if (active) setError(err instanceof Error ? err.message : 'Unable to render diagram')
      })

    return () => {
      active = false
    }
  }, [chart, resolvedTheme, uid])

  return (
    <div className="my-5 overflow-hidden rounded-xl border border-border bg-card">
      <div className="flex items-center justify-between border-b border-border bg-muted/40 px-3.5 py-2 text-xs text-muted-foreground">
        <span className="inline-flex items-center gap-1.5 font-medium">
          <Workflow className="size-3.5 text-primary" />
          Architecture Diagram
        </span>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-6 gap-1 px-2 text-xs"
          onClick={() => setShowSource((v) => !v)}
        >
          <Code2 className="size-3.5" />
          {showSource ? 'View Diagram' : 'View Source'}
        </Button>
      </div>

      {showSource || error ? (
        <pre className="overflow-x-auto p-4 text-xs leading-relaxed text-foreground">
          <code>{chart}</code>
        </pre>
      ) : svg ? (
        <div
          className="flex justify-center overflow-x-auto bg-background p-4 [&_svg]:max-w-full"
          dangerouslySetInnerHTML={{ __html: svg }}
        />
      ) : (
        <div className="flex h-36 items-center justify-center text-xs text-muted-foreground">
          Rendering diagram…
        </div>
      )}
    </div>
  )
}
