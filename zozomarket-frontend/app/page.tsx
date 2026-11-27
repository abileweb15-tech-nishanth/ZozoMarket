import type { Metadata } from 'next'
import { EditorialHeader } from '@/components/landing/editorial-header'
import { ChapterHero } from '@/components/landing/chapter-hero'
import { ChapterProductExperience } from '@/components/landing/chapter-product-experience'
import { ChapterAudience } from '@/components/landing/chapter-audience'
import { ChapterClosing } from '@/components/landing/chapter-closing'

export const metadata: Metadata = {
  title: 'ZozoMarket — Make Every Send Mean Something',
  description:
    'Create meaningful email campaigns, connect with your audience, automate customer journeys, and measure every interaction with Amazon SES CloudWatch analytics in ZozoMarket.',
  openGraph: {
    title: 'ZozoMarket — Make Every Send Mean Something',
    description:
      'Create meaningful campaigns, connect with your audience, and understand every interaction with ZozoMarket.',
    type: 'website',
  },
}

export default function HomePage() {
  return (
    <div className="min-h-dvh bg-[#FAF8F5] text-[#141615] selection:bg-[#FFF3E6] selection:text-[#0D5C4D] dark:bg-[#0E1110] dark:text-[#F4F3EF]">
      <EditorialHeader />
      <main>
        <ChapterHero />
        <ChapterProductExperience />
        <ChapterAudience />
        <ChapterClosing />
      </main>
    </div>
  )
}
