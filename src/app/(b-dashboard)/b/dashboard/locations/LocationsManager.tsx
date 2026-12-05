'use client'

import { useEffect, useRef, useState, useTransition } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  AlertTriangle,
  Loader2,
  Trash2,
  X,
} from 'lucide-react'
import {
  addLocation,
  updateLocation,
  deleteLocation,
  setMainLocation,
  toggleLocationActive,
  type Location,
} from '@/lib/actions/locations'
import {
  LocationFormPanel,
  emptyForm,
  locationToForm,
} from './LocationFormPanel'
import { LocationsDashboardPanel } from './LocationsDashboardPanel'
import type { FormFields } from './location-form-fields'
import type { LocationCoverUploadHandle } from './LocationCoverUpload'
import { BModuleQuickLinks } from '@/components/dashboard/BModuleQuickLinks'
import { DashboardPageContainer } from '@/components/dashboard/DashboardPageContainer'
import { BSetupWizardStepBannerGate } from '@/components/dashboard/b-setup-wizard/BSetupWizardStepBannerGate'
import { PlanScaleLimitDialog } from '@/components/plans/PlanScaleLimitDialog'
import {
  canAddPlanResource,
  getPlanAddBlockedDialogTitle,
  getPlanAddBlockedMessage,
} from '@/lib/plans/plan-limit-ui'
import type { PlanResourceAddGate } from '@/lib/plans/types'
import { toast } from '@/lib/toast'

const LOCATIONS_BASE = '/b/dashboard/locations'

interface Props {
  initialLocations: Location[]
  userId: string
  planGate: PlanResourceAddGate
}

export function LocationsManager({ initialLocations, userId, planGate }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()
  const [locations, setLocations] = useState<Location[]>(initialLocations)
  const [mode, setMode] = useState<'idle' | 'add' | 'edit'>('idle')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [form, setForm] = useState<FormFields>(emptyForm)
  const [formError, setFormError] = useState<string | null>(null)
  const [pending, startTransition] = useTransition()
  const [dashDeactivateLoc, setDashDeactivateLoc] = useState<Location | null>(null)
  const [dashDeleteLoc, setDashDeleteLoc] = useState<Location | null>(null)
  const [limitDialogOpen, setLimitDialogOpen] = useState(false)
  const [limitDialogMessage, setLimitDialogMessage] = useState('')
  const [limitDialogTitle, setLimitDialogTitle] = useState('Limite do plano atingido')
  const coverUploadRef = useRef<LocationCoverUploadHandle>(null)

  const showAddBlockedDialog = () => {
    setLimitDialogTitle(getPlanAddBlockedDialogTitle(planGate))
    setLimitDialogMessage(getPlanAddBlockedMessage(planGate, 'unidades'))
    setLimitDialogOpen(true)
  }

  useEffect(() => {
    setLocations(initialLocations)
  }, [initialLocations])

  useEffect(() => {
    const nova = searchParams.get('nova') === '1'
    const unidadeId = searchParams.get('unidade')

    if (nova) {
      if (!canAddPlanResource(planGate)) {
        router.replace(LOCATIONS_BASE, { scroll: false })
        setMode('idle')
        return
      }
      setForm(emptyForm)
      setEditingId(null)
      setFormError(null)
      setMode('add')
      return
    }

    if (unidadeId) {
      const loc = locations.find(l => l.id === unidadeId)
      if (loc) {
        setForm(locationToForm(loc))
        setEditingId(unidadeId)
        setFormError(null)
        setMode('edit')
      } else {
        setForm(emptyForm)
        setEditingId(null)
        setFormError(null)
        setMode('idle')
      }
      return
    }

    setForm(emptyForm)
    setEditingId(null)
    setFormError(null)
    setMode('idle')
  }, [searchParams, locations, planGate, router])

  const openAdd = () => {
    if (!canAddPlanResource(planGate)) {
      showAddBlockedDialog()
      return
    }
    router.replace(`${LOCATIONS_BASE}?nova=1`, { scroll: false })
  }

  const openEdit = (loc: Location) => {
    router.replace(`${LOCATIONS_BASE}?unidade=${loc.id}`, { scroll: false })
  }

  const closeForm = () => {
    router.replace(LOCATIONS_BASE, { scroll: false })
  }

  const cancel = () => {
    coverUploadRef.current?.discardPending()
    closeForm()
  }

  const buildFormData = (extraId?: string): globalThis.FormData => {
    const fd = new globalThis.FormData()
    if (extraId) fd.set('id', extraId)
    fd.set('name',      form.name.trim())
    const contact = form.phone.trim()
    fd.set('phone', contact)
    fd.set('street', form.street.trim())
    fd.set('number', form.number.trim())
    fd.set('address_complement', form.complement.trim())
    fd.set('district', form.district.trim())
    fd.set('city',      form.city.trim())
    fd.set('state',     form.state.trim())
    fd.set('zip',       form.zip.trim())
    fd.set('is_main',   String(form.isMain))
    fd.set('instagram', form.instagram.trim())
    fd.set('facebook',  form.facebook.trim())
    fd.set('website',   form.website.trim())
    fd.set('public_booking_redirect_enabled', String(form.publicBookingRedirectEnabled))
    fd.set('public_booking_redirect_url', form.publicBookingRedirectUrl.trim())
    fd.set('whatsapp', contact)
    fd.set('cover_url', form.coverUrl ?? '')
    fd.set('google_maps_url', form.googleMapsUrl.trim())
    fd.set('booking_notifications_enabled', form.bookingNotificationsEnabled ? '1' : '0')
    if (form.resetCoordsOnNextSave) {
      fd.set('reset_coords', 'true')
    }
    if (
      form.pinAdjustedThisSession &&
      form.mapLat != null &&
      form.mapLng != null &&
      Number.isFinite(form.mapLat) &&
      Number.isFinite(form.mapLng)
    ) {
      fd.set('coords_manual', 'true')
      fd.set('manual_lat', String(form.mapLat))
      fd.set('manual_lng', String(form.mapLng))
    }
    return fd
  }

  const handleSubmit = () => {
    if (!form.name.trim()) { setFormError('Nome é obrigatório.'); return }

    setFormError(null)
    const savedName = form.name.trim()
    const isAdd = mode === 'add'
    startTransition(async () => {
      const fd = buildFormData(mode === 'edit' ? editingId ?? undefined : undefined)
      const action = isAdd ? addLocation : updateLocation
      const res = await action(undefined, fd)
      if (res && 'error' in res) {
        setFormError(res.error)
        return
      }
      coverUploadRef.current?.markCommitted(form.coverUrl)
      toast.success(isAdd ? 'Unidade criada!' : 'Unidade salva!', { description: savedName })
      router.refresh()
      closeForm()
    })
  }

  const handleDelete = (id: string) => {
    const loc = locations.find(l => l.id === id)
    startTransition(async () => {
      const fd = new globalThis.FormData()
      fd.set('id', id)
      const res = await deleteLocation(fd)
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      router.refresh()
      setLocations(prev => {
        const removed = prev.find(l => l.id === id)
        const next = prev.filter(l => l.id !== id)
        if (removed?.is_main && next.length > 0) {
          return next.map((l, i) => ({ ...l, is_main: i === 0 }))
        }
        return next
      })
      toast.success('Unidade excluída', { description: loc?.name })
      if (editingId === id) cancel()
    })
  }

  const handleSetMain = (id: string) => {
    const loc = locations.find(l => l.id === id)
    startTransition(async () => {
      const fd = new globalThis.FormData()
      fd.set('id', id)
      const res = await setMainLocation(fd)
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      router.refresh()
      setLocations(prev => prev.map(l => ({ ...l, is_main: l.id === id })))
      toast.success('Unidade principal atualizada', { description: loc?.name })
    })
  }

  const handleToggleActive = (id: string, current: boolean) => {
    const loc = locations.find(l => l.id === id)
    startTransition(async () => {
      const fd = new globalThis.FormData()
      fd.set('id', id)
      fd.set('is_active', String(!current))
      const res = await toggleLocationActive(fd)
      if ('error' in res) {
        toast.error(res.error)
        return
      }
      router.refresh()
      const nextActive = !current
      setLocations(prev => prev.map(l => l.id === id ? { ...l, is_active: nextActive } : l))
      toast.success(
        nextActive ? 'Unidade ativada' : 'Unidade desativada',
        { description: loc?.name },
      )
    })
  }

  const totalActive = locations.filter(l => l.is_active).length
  const isFormOpen = mode === 'add' || mode === 'edit'
  const editingLoc = locations.find(l => l.id === editingId) ?? null

  return (
    <>
      <DashboardPageContainer className="min-w-0 gap-5">
        <BSetupWizardStepBannerGate />
        {!isFormOpen && (
          <LocationsDashboardPanel
            locations={locations}
            totalActive={totalActive}
            pending={pending}
            onAdd={openAdd}
            onEdit={openEdit}
            onSetMain={handleSetMain}
            onRequestDeactivate={loc => setDashDeactivateLoc(loc)}
            onRequestDelete={loc => setDashDeleteLoc(loc)}
            onActivate={(id, current) => handleToggleActive(id, current)}
            pageTitle="Unidades do negócio"
            pageDescription="Filiais, salas ou pontos de atendimento. Configure endereço, mapa, redes e controle quando cada unidade aparece nos fluxos."
            planGate={planGate}
          />
        )}

        {isFormOpen && (
          <LocationFormPanel
            key={`${mode}-${editingId ?? 'new'}`}
            mode={mode === 'add' ? 'add' : 'edit'}
            userId={userId}
            form={form}
            setForm={setForm}
            formError={formError}
            pending={pending}
            editingLoc={editingLoc}
            totalLocations={locations.length}
            onSubmit={handleSubmit}
            onCancel={cancel}
            onSetMain={handleSetMain}
            onToggleActive={handleToggleActive}
            onDelete={handleDelete}
            coverUploadRef={coverUploadRef}
          />
        )}

        {!isFormOpen && <BModuleQuickLinks context="locations" />}
      </DashboardPageContainer>

      {dashDeactivateLoc && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="deactivate-location-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setDashDeactivateLoc(null) }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-secondary-container shrink-0 text-on-secondary-container">
                <AlertTriangle className="w-5 h-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="deactivate-location-title" className="font-bold text-on-surface dark:text-on-surface text-base">
                  Desativar unidade?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
                  A unidade <strong className="text-on-surface dark:text-on-surface">{dashDeactivateLoc.name}</strong>{' '}
                  deixa de aparecer nos fluxos de agendamento e seleção de local.{' '}
                  Os dados continuam salvos — você poderá{' '}
                  <strong className="text-on-surface dark:text-on-surface">reativar quando quiser</strong>.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDashDeactivateLoc(null)}
                disabled={pending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button
                type="button"
                onClick={() => setDashDeactivateLoc(null)}
                disabled={pending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  handleToggleActive(dashDeactivateLoc.id, dashDeactivateLoc.is_active)
                  setDashDeactivateLoc(null)
                }}
                disabled={pending}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-primary text-on-primary font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                {pending ? 'Aplicando…' : 'Sim, desativar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {dashDeleteLoc && locations.length > 1 && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dash-delete-location-title"
          className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-inverse-surface/50 backdrop-blur-sm"
          onClick={e => { if (e.target === e.currentTarget) setDashDeleteLoc(null) }}
        >
          <div className="bg-surface-container-lowest dark:bg-surface-container-lowest rounded-2xl shadow-xl w-full max-w-md border border-outline-variant/40 overflow-hidden">
            <div className="flex items-start gap-3 p-5 border-b border-outline-variant/20">
              <span className="flex items-center justify-center w-10 h-10 rounded-xl bg-error/15 text-error shrink-0">
                <AlertTriangle className="w-5 h-5" />
              </span>
              <div className="min-w-0 flex-1 pt-0.5">
                <h2 id="dash-delete-location-title" className="font-bold text-on-surface dark:text-on-surface text-base">
                  Apagar unidade permanentemente?
                </h2>
                <p className="mt-2 text-sm text-on-surface-variant dark:text-on-surface-variant leading-relaxed">
                  Esta ação é <strong className="text-on-surface dark:text-on-surface">irreversível</strong>.
                  Todas as referências ao cadastro da unidade <strong className="text-on-surface dark:text-on-surface">{dashDeleteLoc.name}</strong> serão
                  permanentemente afetadas. Confirme somente se tiver certeza.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDashDeleteLoc(null)}
                disabled={pending}
                className="w-9 h-9 shrink-0 rounded-xl flex items-center justify-center text-on-surface-variant hover:bg-surface-container dark:hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
                aria-label="Fechar"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
              <button
                type="button"
                onClick={() => setDashDeleteLoc(null)}
                disabled={pending}
                className="w-full sm:w-auto px-4 py-3 sm:py-2.5 rounded-xl border border-outline-variant text-on-surface font-semibold text-sm hover:bg-surface-container transition-colors cursor-pointer disabled:opacity-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = dashDeleteLoc.id
                  handleDelete(id)
                  setDashDeleteLoc(null)
                }}
                disabled={pending}
                className="w-full sm:w-auto inline-flex justify-center items-center gap-2 px-4 py-3 sm:py-2.5 rounded-xl bg-error text-on-error font-semibold text-sm hover:opacity-90 transition-opacity cursor-pointer disabled:opacity-50"
              >
                {pending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                {pending ? 'Excluindo…' : 'Sim, apagar'}
              </button>
            </div>
          </div>
        </div>
      )}

      <PlanScaleLimitDialog
        open={limitDialogOpen}
        onClose={() => setLimitDialogOpen(false)}
        title={limitDialogTitle}
        message={limitDialogMessage}
        motivo="locations"
      />
    </>
  )
}
