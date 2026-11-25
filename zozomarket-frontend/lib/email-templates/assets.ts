/**
 * Static raster image assets served by the ZozoMarket backend at `/static/template-assets/<file>`.
 * When sending campaigns from localhost/private environments, `ses_email.py` automatically
 * embeds `/static/template-assets/...` files as inline CID MIME attachments for Gmail, Outlook, and Apple Mail.
 */

function resolveApiOrigin(): string {
  const raw =
    process.env.NEXT_PUBLIC_API_URL ||
    process.env.API_URL ||
    'http://localhost:8000/api/v1'
  return raw.replace(/\/api\/v1\/?$/i, '').replace(/\/+$/, '')
}

export const TEMPLATE_ASSETS = {
  // Category A: Welcome Emails
  'welcome-modern-hero': {
    file: 'welcome-modern-hero.jpg',
    alt: 'Sunlit minimalist Scandinavian creative studio desk with coffee and notebook',
    width: 600,
  },
  'welcome-luxury-hero': {
    file: 'welcome-luxury-hero.jpg',
    alt: 'Serene architectural interior with travertine stone table and sculptural ceramic vase',
    width: 600,
  },
  'welcome-luxury-craft': {
    file: 'welcome-luxury-craft.jpg',
    alt: 'Handcrafted speckled stoneware ceramics styled on natural oatmeal linen',
    width: 280,
  },
  'welcome-sub-guide1': {
    file: 'welcome-sub-guide1.jpg',
    alt: 'Morning cappuccino, open editorial magazine, and terracotta coasters on walnut wood',
    width: 260,
  },
  'welcome-sub-guide2': {
    file: 'welcome-sub-guide2.jpg',
    alt: 'Warm afternoon desk vignette with minimalist headphones and leather journal',
    width: 260,
  },
  'welcome-onboarding-hero': {
    file: 'welcome-onboarding-hero.jpg',
    alt: 'Clean modern desk workspace with silver laptop and sage-teal ceramic mug',
    width: 552,
  },
  'welcome-vip-card': {
    file: 'welcome-vip-card.jpg',
    alt: 'Midnight-navy embossed metal VIP membership card with champagne-gold foil border',
    width: 552,
  },

  // Category B: E-commerce
  'ecom-rec-hero': {
    file: 'ecom-rec-hero.jpg',
    alt: 'Tailored sand-beige wool overshirt styled on a warm architectural pedestal',
    width: 210,
  },
  'ecom-rec-1': {
    file: 'ecom-rec-1.jpg',
    alt: 'Structured cognac leather crossbody tote bag on warm cream pedestal',
    width: 240,
  },
  'ecom-rec-2': {
    file: 'ecom-rec-2.jpg',
    alt: 'Minimalist off-white Italian leather low-top sneakers on soft studio backdrop',
    width: 240,
  },
  'ecom-cart-item': {
    file: 'ecom-cart-item.jpg',
    alt: 'Matte-black gooseneck pour-over coffee kettle with ceramic dripper on walnut counter',
    width: 200,
  },
  'ecom-launch-hero': {
    file: 'ecom-launch-hero.jpg',
    alt: 'Sora Pro matte-black wireless over-ear headphones lit with electric blue rim light',
    width: 600,
  },
  'ecom-launch-detail': {
    file: 'ecom-launch-detail.jpg',
    alt: 'Macro close-up of brushed anodized aluminum headphone earcup acoustic mesh',
    width: 220,
  },
  'ecom-order-item': {
    file: 'ecom-order-item.jpg',
    alt: 'Organic botanical amber glass serum bottle beside fresh eucalyptus sprig on white marble',
    width: 170,
  },
  'ecom-followup-hero': {
    file: 'ecom-followup-hero.jpg',
    alt: 'Artisanal speckled ceramic bowls and olive wood utensils on sunlit sage linen table',
    width: 260,
  },
  'ecom-followup-pair1': {
    file: 'ecom-followup-pair1.jpg',
    alt: 'Handmade stoneware olive oil pourer bottle with wooden stopper',
    width: 230,
  },
  'ecom-followup-pair2': {
    file: 'ecom-followup-pair2.jpg',
    alt: 'Folded organic sage and cream linen kitchen napkins on light stone',
    width: 230,
  },

  // Category C: Promotional
  'promo-bf-hero': {
    file: 'promo-bf-hero.jpg',
    alt: 'Luxury dark-mode studio flatlay of matte-black watch, earbuds, and brushed gold accents',
    width: 600,
  },
  'promo-bf-prod1': {
    file: 'promo-bf-prod1.jpg',
    alt: 'Matte-black minimalist chronograph watch with gold accents on dark obsidian stone',
    width: 190,
  },
  'promo-bf-prod2': {
    file: 'promo-bf-prod2.jpg',
    alt: 'Matte-black ballistic nylon and leather commuter backpack on dark charcoal backdrop',
    width: 230,
  },
  'promo-bf-prod3': {
    file: 'promo-bf-prod3.jpg',
    alt: 'Compact matte-black wireless mechanical keyboard with warm amber backlight',
    width: 230,
  },
  'promo-cyber-hero': {
    file: 'promo-cyber-hero.jpg',
    alt: 'Futuristic dark desk tech collection illuminated by electric cyan and cobalt neon light',
    width: 600,
  },
  'promo-cyber-bundle': {
    file: 'promo-cyber-bundle.jpg',
    alt: 'Portable aluminum SSD, compact GaN charger, and travel tech pouch on dark indigo surface',
    width: 190,
  },
  'promo-summer-hero': {
    file: 'promo-summer-hero.jpg',
    alt: 'Sun-drenched Mediterranean coastal resort terrace overlooking turquoise sea',
    width: 600,
  },
  'promo-summer-1': {
    file: 'promo-summer-1.jpg',
    alt: 'Coral linen resort shirt and woven sandals styled on sunlit golden sand',
    width: 245,
  },
  'promo-summer-2': {
    file: 'promo-summer-2.jpg',
    alt: 'Tortoiseshell sunglasses and woven straw tote beside turquoise pool shadows',
    width: 245,
  },
  'promo-halloween-hero': {
    file: 'promo-halloween-hero.jpg',
    alt: 'Moody autumn still life with amber candles, roasted coffee beans, and heirloom velvet pumpkins',
    width: 600,
  },
  'promo-halloween-1': {
    file: 'promo-halloween-1.jpg',
    alt: 'Matte-black small-batch seasonal coffee roast pouch surrounded by dark roasted beans',
    width: 230,
  },
  'promo-halloween-2': {
    file: 'promo-halloween-2.jpg',
    alt: 'Artisanal dark chocolate spiced truffles on obsidian plate in warm candlelight',
    width: 230,
  },
  'promo-christmas-hero': {
    file: 'promo-christmas-hero.jpg',
    alt: 'Holiday gifting scene with evergreen pine boughs, ivory gift boxes, and crimson velvet ribbons',
    width: 600,
  },

  // Category D: Newsletter
  'news-weekly-lead': {
    file: 'news-weekly-lead.jpg',
    alt: 'Sunlit Scandinavian architectural creative studio interior with warm wood desks',
    width: 536,
  },
  'news-weekly-1': {
    file: 'news-weekly-1.jpg',
    alt: 'Industrial design sketchbook, matte-black fountain pen, and aluminum ruler',
    width: 245,
  },
  'news-weekly-2': {
    file: 'news-weekly-2.jpg',
    alt: 'Ceramic espresso cup beside smartphone showing minimal data visuals',
    width: 245,
  },
  'news-editorial-hero': {
    file: 'news-editorial-hero.jpg',
    alt: 'Sunlit travertine courtyard and olive tree casting golden-hour architectural shadows',
    width: 536,
  },
  'news-editorial-side': {
    file: 'news-editorial-side.jpg',
    alt: 'Curated stack of linen-bound design monographs on travertine side table',
    width: 210,
  },
  'news-company-team': {
    file: 'news-company-team.jpg',
    alt: 'Modern product team collaborating warmly around a sunlit oak studio table',
    width: 536,
  },
  'news-digest-1': {
    file: 'news-digest-1.jpg',
    alt: 'Minimalist 3D geometric graphite and emerald data visualization bars',
    width: 120,
  },
  'news-digest-2': {
    file: 'news-digest-2.jpg',
    alt: 'Glowing emerald and teal fiber-optic data waves on dark graphite background',
    width: 120,
  },
  'news-monthly-cover': {
    file: 'news-monthly-cover.jpg',
    alt: 'Sunlit indoor botanical conservatory with terracotta planters and reading chair',
    width: 600,
  },
  'news-monthly-1': {
    file: 'news-monthly-1.jpg',
    alt: 'Stoneware matcha bowl and bamboo whisk on sunlit pale stone counter',
    width: 165,
  },
  'news-monthly-2': {
    file: 'news-monthly-2.jpg',
    alt: 'Scenic coastal cliffside trail overlooking autumn hills and ocean mist',
    width: 165,
  },
  'news-monthly-3': {
    file: 'news-monthly-3.jpg',
    alt: 'Independent ceramic studio shelves filled with handcrafted stoneware vessels',
    width: 165,
  },

  // Category E: SaaS & Tech
  'saas-feature-ui': {
    file: 'saas-feature-ui.jpg',
    alt: 'Dark-mode workflow automation UI mockup with connected indigo nodes and analytics cards',
    width: 552,
  },
  'saas-update-1': {
    file: 'saas-update-1.jpg',
    alt: 'Light-mode SaaS analytics dashboard card featuring upward sky-blue area chart',
    width: 210,
  },
  'saas-update-2': {
    file: 'saas-update-2.jpg',
    alt: 'Modern team collaboration board UI with clean status pills and modular cards',
    width: 210,
  },
  'saas-onboarding-hero': {
    file: 'saas-onboarding-hero.jpg',
    alt: 'Isometric 3D illustration of connected cloud workspace tiles in teal and mint',
    width: 552,
  },
  'saas-activate-badge': {
    file: 'saas-activate-badge.png',
    alt: 'Royal-blue glossy 3D verification shield badge with white checkmark',
    width: 112,
  },

  // Category F: Education & Events
  'edu-enroll-hero': {
    file: 'edu-enroll-hero.jpg',
    alt: 'Editorial graphic composition of floating design system cards in deep indigo and gold',
    width: 600,
  },
  'edu-complete-cert': {
    file: 'edu-complete-cert.jpg',
    alt: 'Embossed ivory achievement certificate frame with brushed antique-gold laurel emblem',
    width: 536,
  },
  'edu-complete-next': {
    file: 'edu-complete-next.jpg',
    alt: 'Designer studio desk with digital tablet, stylus, and royal navy color samples',
    width: 190,
  },
  'edu-webinar-spk1': {
    file: 'edu-webinar-spk1.jpg',
    alt: 'Editorial headshot portrait of keynote speaker Maya Lin, VP of Lifecycle Marketing',
    width: 140,
  },
  'edu-webinar-spk2': {
    file: 'edu-webinar-spk2.jpg',
    alt: 'Editorial headshot portrait of keynote speaker Daniel Brooks, Head of Growth Engineering',
    width: 140,
  },
  'edu-event-hero': {
    file: 'edu-event-hero.jpg',
    alt: 'Modern tech conference keynote auditorium with deep navy and electric sky lighting',
    width: 600,
  },
  'edu-feedback-avatar': {
    file: 'edu-feedback-avatar.jpg',
    alt: 'Friendly portrait of Maya Chen, Head of Customer Experience',
    width: 112,
  },
} as const

export type TemplateAssetKey = keyof typeof TEMPLATE_ASSETS

export function templateAssetUrl(key: TemplateAssetKey): string {
  const { file } = TEMPLATE_ASSETS[key]
  return `${resolveApiOrigin()}/static/template-assets/${file}`
}

export function templateAssetAlt(key: TemplateAssetKey): string {
  return TEMPLATE_ASSETS[key].alt
}
