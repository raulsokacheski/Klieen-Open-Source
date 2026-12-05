import type { BookingNativeNotificationLogView } from '@/lib/actions/admin'

export type LogGroup = {
  businessId: string
  businessName: string
  businessSlug: string | null
  businessEmail: string | null
  businessOwnerEmail: string | null
  businessUserId: string | null
  businessPhone: string | null
  businessWhatsapp: string | null
  currentDeliveryOrigin: BookingNativeNotificationLogView['current_delivery_origin']
  lastCreatedAt: string
  counts: {
    total: number
    success: number
    error: number
    skipped: number
  }
  logs: BookingNativeNotificationLogView[]
}

export type DeliveryOperation = {
  key: string
  bookingRequestId: string | null
  webhookEvent: string
  createdAt: string
  deliveries: BookingNativeNotificationLogView[]
  counts: {
    total: number
    success: number
    error: number
    skipped: number
  }
}

function audienceSortKey(audience: string): number {
  if (audience === 'patient') return 0
  if (audience === 'professional') return 1
  if (audience === 'professional_on_patient_failure') return 2
  return 9
}

export function buildLogGroups(logs: BookingNativeNotificationLogView[]): LogGroup[] {
  const groups = new Map<string, LogGroup>()

  for (const log of logs) {
    const current = groups.get(log.business_id)
    if (current) {
      current.logs.push(log)
      current.counts.total += 1
      current.lastCreatedAt =
        current.lastCreatedAt > log.created_at ? current.lastCreatedAt : log.created_at
      if (log.status === 'success') current.counts.success += 1
      if (log.status === 'error') current.counts.error += 1
      if (log.status === 'skipped') current.counts.skipped += 1
      continue
    }

    groups.set(log.business_id, {
      businessId: log.business_id,
      businessName: log.business_name,
      businessSlug: log.business_slug,
      businessEmail: log.business_email,
      businessOwnerEmail: log.business_owner_email,
      businessUserId: log.business_user_id,
      businessPhone: log.business_phone,
      businessWhatsapp: log.business_whatsapp,
      currentDeliveryOrigin: log.current_delivery_origin,
      lastCreatedAt: log.created_at,
      counts: {
        total: 1,
        success: log.status === 'success' ? 1 : 0,
        error: log.status === 'error' ? 1 : 0,
        skipped: log.status === 'skipped' ? 1 : 0,
      },
      logs: [log],
    })
  }

  return Array.from(groups.values()).sort((a, b) => b.lastCreatedAt.localeCompare(a.lastCreatedAt))
}

export function buildOperationGroups(logs: BookingNativeNotificationLogView[]): DeliveryOperation[] {
  const sorted = [...logs].sort((a, b) => b.created_at.localeCompare(a.created_at))
  const operations: DeliveryOperation[] = []

  for (const log of sorted) {
    const last = operations[operations.length - 1]
    const sameRequest = last?.bookingRequestId === log.booking_request_id
    const sameEvent = last?.webhookEvent === log.webhook_event
    const withinSameWindow =
      last != null
        ? Math.abs(new Date(last.createdAt).getTime() - new Date(log.created_at).getTime()) <=
          2 * 60 * 1000
        : false

    if (last && sameRequest && sameEvent && withinSameWindow) {
      last.deliveries.push(log)
      last.counts.total += 1
      if (log.status === 'success') last.counts.success += 1
      if (log.status === 'error') last.counts.error += 1
      if (log.status === 'skipped') last.counts.skipped += 1
      continue
    }

    operations.push({
      key: `${log.booking_request_id ?? 'sem-pedido'}:${log.webhook_event}:${log.created_at}:${log.id}`,
      bookingRequestId: log.booking_request_id,
      webhookEvent: log.webhook_event,
      createdAt: log.created_at,
      deliveries: [log],
      counts: {
        total: 1,
        success: log.status === 'success' ? 1 : 0,
        error: log.status === 'error' ? 1 : 0,
        skipped: log.status === 'skipped' ? 1 : 0,
      },
    })
  }

  for (const operation of operations) {
    operation.deliveries.sort((a, b) => {
      const audienceDiff = audienceSortKey(a.audience) - audienceSortKey(b.audience)
      if (audienceDiff !== 0) return audienceDiff
      return a.created_at.localeCompare(b.created_at)
    })
  }

  return operations
}
