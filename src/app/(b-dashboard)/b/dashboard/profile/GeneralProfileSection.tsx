import type { PublicPageTemplate } from '@/lib/actions/business'
import { SharedProfileForm } from './SharedProfileForm'
import type { ProfileBusiness } from './profileFormShared'

interface Props {
  business: ProfileBusiness
  template: PublicPageTemplate
  canLandingCustomize?: boolean
}

export function GeneralProfileSection({ business, template, canLandingCustomize = true }: Props) {
  return <SharedProfileForm business={business} template={template} canLandingCustomize={canLandingCustomize} />
}
