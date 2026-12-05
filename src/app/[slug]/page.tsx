import { notFound, redirect } from 'next/navigation'
import type { Metadata } from 'next'
import { createClient } from '@/lib/db-client/server'
import { isBusinessPubliclyAvailable } from '@/lib/business/account-status'
import { isSimplifiedPublicPageEnabled } from '@/lib/platform/platform-settings'
import { BusinessPublicUnavailablePage } from '@/components/business/BusinessPublicUnavailablePage'
import { AgendaTemplate } from './agenda/AgendaTemplate'
import { LandingTemplate } from './landing/LandingTemplate'
import { getMetadataBase } from '@/lib/site-url'

type Props = { params: Promise<{ slug: string }> }


// ── Metadata ──────────────────────────────────────────────────────────────────

function absoluteMediaUrl(url: string | null | undefined): string | undefined {
  if (!url?.trim()) return undefined
  const trimmed = url.trim()
  if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) return trimmed
  const base = getMetadataBase().origin
  return `${base}${trimmed.startsWith('/') ? trimmed : `/${trimmed}`}`
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params
  const supabase = await createClient()
  const { data } = await supabase
    .from('businesses')
    .select('name, city, state, avatar_url')
    .eq('slug', slug)
    .maybeSingle()

  if (!data) return { title: 'Clínica não encontrada' }

  const title = `${data.name} — Agendar Consulta`
  const description = `Agende sua consulta de optometria com ${data.name} em ${data.city}/${data.state}. Rápido, simples e online.`
  const image = absoluteMediaUrl(data.avatar_url)

  return {
    title,
    description,
    openGraph: {
      type: 'website',
      locale: 'pt_BR',
      url: `/${slug}`,
      siteName: 'KLIEEN',
      title,
      description,
      ...(image ? { images: [{ url: image, alt: data.name }] } : {}),
    },
    twitter: {
      card: image ? 'summary_large_image' : 'summary',
      title,
      description,
      ...(image ? { images: [image] } : {}),
    },
  }
}


// ── Page ──────────────────────────────────────────────────────────────────────

export default async function PublicProfilePage({ params }: Props) {
  const { slug } = await params
  const supabase = await createClient()

  const { data: business } = await supabase
      .from('businesses')
      .select(
      'id, name, phone, whatsapp, email, street, number, complement, neighborhood, city, state, zip_code, slug, description, profession, practice_areas, specialty, banner_url, avatar_url, website, instagram, facebook, public_page_template, account_status',
      )
      .eq('slug', slug)
    .maybeSingle()

  if (!business) notFound()

  if (!isBusinessPubliclyAvailable((business as { account_status?: unknown }).account_status)) {
    return <BusinessPublicUnavailablePage businessName={business.name} />
  }

  const template = (business as { public_page_template?: string }).public_page_template

  if (template === 'landing') {
    return <LandingTemplate slug={slug} business={business} />
  }

  // Enquanto a página simplificada está desativada (trava global controlada no
  // painel admin), enviar o visitante direto ao agendamento.
  if (!(await isSimplifiedPublicPageEnabled())) {
    redirect(`/${slug}/schedule`)
  }

  return <AgendaTemplate slug={slug} business={business} />
}
