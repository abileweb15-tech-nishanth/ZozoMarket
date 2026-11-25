import { ecommerceTemplates } from './ecommerce'
import { educationTemplates } from './education'
import { newsletterTemplates } from './newsletter'
import { promotionalTemplates } from './promotional'
import { saasTemplates } from './saas'
import { TEMPLATE_CATEGORIES, type StarterLayout, type TemplateCategory } from './types'
import { welcomeTemplates } from './welcome'

export { EMAIL_FONTS, TEMPLATE_CATEGORIES, makeGlobalStyle } from './types'
export type { StarterLayout, TemplateCategory } from './types'
export { TEMPLATE_ASSETS, templateAssetAlt, templateAssetUrl } from './assets'
export type { TemplateAssetKey } from './assets'

export const PREMIUM_TEMPLATES: StarterLayout[] = [
  ...welcomeTemplates,
  ...ecommerceTemplates,
  ...promotionalTemplates,
  ...newsletterTemplates,
  ...saasTemplates,
  ...educationTemplates,
]
