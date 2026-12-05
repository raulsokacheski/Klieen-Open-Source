import { notFound, redirect } from 'next/navigation'

type Props = { params: Promise<{ slug: string }> }

/** O ensaio antigo em /c aponta para a página pública real. */
export default async function LegacyPublicClinicRedirect({ params }: Props) {
  const { slug } = await params
  const clean = slug.trim().toLowerCase()
  if (!/^[a-z0-9-]{1,60}$/.test(clean)) notFound()
  redirect(`/${clean}`)
}
