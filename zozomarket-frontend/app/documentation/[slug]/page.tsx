import { notFound } from 'next/navigation'
import { DocsViewer } from '@/components/docs/docs-viewer'
import { loadAllDocs } from '@/lib/docs-loader'

export const dynamic = 'force-dynamic'

export default async function DocumentationSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const docs = await loadAllDocs()
  const found = docs.find((d) => d.slug === slug)
  if (!found) {
    notFound()
  }
  return <DocsViewer docs={docs} activeSlug={found.slug} />
}
