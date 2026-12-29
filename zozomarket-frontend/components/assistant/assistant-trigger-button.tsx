'use client'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { useAssistant } from './assistant-provider'

export function AssistantTriggerButton() {
  const { isOpen, toggle } = useAssistant()

  return (
    <Button
      type="button"
      variant={isOpen ? 'default' : 'outline'}
      size="icon"
      onClick={toggle}
      aria-expanded={isOpen}
      aria-controls="zozo-ai-assistant-panel"
      aria-label={isOpen ? 'Close Zozo AI Assistant' : 'Open Zozo AI Assistant'}
      title="Zozo AI Assistant (Ctrl+J)"
      className={cn(
        'size-8 cursor-pointer rounded-full p-1 transition-all',
        isOpen
          ? 'border-primary/60 bg-primary/15 shadow-xs hover:bg-primary/25 dark:bg-primary/20'
          : 'border-border bg-background hover:border-primary/50 hover:bg-brand-peach/70 dark:hover:bg-primary/15',
      )}
    >
      <img
        src="/zozo-ai-icon.png"
        alt="Zozo AI"
        className="size-full object-contain"
      />
    </Button>
  )
}
