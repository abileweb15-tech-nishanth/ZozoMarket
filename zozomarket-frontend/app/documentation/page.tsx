import { DocsViewer } from '@/components/docs/docs-viewer'
import { loadAllDocs } from '@/lib/docs-loader'

export const dynamic = 'force-dynamic'

export default async function DocumentationHomePage() {
  const docs = await loadAllDocs()
  const activeSlug = docs[0]?.slug ?? ''
  return <DocsViewer docs={docs} activeSlug={activeSlug} />
}
