import snapshot from './snapshot.json'

interface Env {
  ASSETS: Fetcher
  BACKEND_API_URL?: string
}

interface VerificationBody {
  status: string
  assigned_to?: string | null
  notes?: string
  reviewer?: string
}

// Ephemeral edge state for demo verification actions when running standalone on Workers
const verificationOverrides = new Map<
  string,
  { status: string; assigned_to: string | null; notes: string }
>()
const auditLogs: Array<{
  id: string
  timestamp: string
  parcel_id: string
  dag_no: string
  mouza: string
  action: string
  previous_status: string
  new_status: string
  reviewer: string
  notes: string
}> = []

function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url)

    // Optional upstream FastAPI proxy if BACKEND_API_URL is configured
    if (env.BACKEND_API_URL && url.pathname.startsWith('/api/')) {
      const upstream = new URL(url.pathname + url.search, env.BACKEND_API_URL)
      return fetch(new Request(upstream.toString(), request))
    }

    if (url.pathname === '/api/health') {
      return jsonResponse({ status: 'ok', mode: 'advisory-only', runtime: 'cloudflare-workers' })
    }

    if (url.pathname === '/api/summary' && request.method === 'GET') {
      return jsonResponse({
        ...snapshot.summary,
        verified_count: snapshot.summary.verified_count + verificationOverrides.size,
      })
    }

    if (url.pathname === '/api/parcels' && request.method === 'GET') {
      const mouza = url.searchParams.get('mouza')
      const healthStatus = url.searchParams.get('health_status')
      const category = url.searchParams.get('category')
      const search = url.searchParams.get('search')?.trim().toLowerCase()

      const parcels = snapshot.parcels.map((item) => {
        const ov = verificationOverrides.get(item.parcel.parcel_id)
        return ov
          ? {
              ...item,
              verification_status: ov.status,
              assigned_to: ov.assigned_to,
              verification_notes: ov.notes,
            }
          : item
      })

      const filtered = parcels.filter((r) => {
        if (mouza && mouza !== 'All' && r.parcel.mouza.toLowerCase() !== mouza.toLowerCase()) return false
        if (healthStatus && healthStatus !== 'All' && r.health_status !== healthStatus) return false
        if (category && category !== 'All' && !r.flags.some((f) => f.category === category)) return false
        if (search) {
          const hit =
            r.parcel.parcel_id.toLowerCase().includes(search) ||
            r.parcel.dag_no.toLowerCase().includes(search) ||
            r.parcel.patta_no.toLowerCase().includes(search) ||
            r.parcel.village.toLowerCase().includes(search) ||
            r.parcel.pattadars.some((p) => p.name.toLowerCase().includes(search))
          if (!hit) return false
        }
        return true
      })

      return jsonResponse(filtered)
    }

    const verifyMatch = url.pathname.match(/^\/api\/parcels\/([^/]+)\/verify$/)
    if (verifyMatch && request.method === 'POST') {
      const parcelId = decodeURIComponent(verifyMatch[1])
      const found = snapshot.parcels.find((p) => p.parcel.parcel_id === parcelId)
      if (!found) return jsonResponse({ detail: 'Parcel not found' }, 404)

      const body = (await request.json()) as VerificationBody
      const prev = verificationOverrides.get(parcelId)?.status ?? found.verification_status
      verificationOverrides.set(parcelId, {
        status: body.status,
        assigned_to: body.assigned_to ?? null,
        notes: body.notes ?? '',
      })

      auditLogs.unshift({
        id: crypto.randomUUID().slice(0, 8),
        timestamp: new Date().toISOString(),
        parcel_id: parcelId,
        dag_no: found.parcel.dag_no,
        mouza: found.parcel.mouza,
        action: `Verification updated to '${body.status}'`,
        previous_status: prev,
        new_status: body.status,
        reviewer: body.reviewer ?? 'Circle Officer (Dispur)',
        notes: body.notes ?? '',
      })

      return jsonResponse({
        ...found,
        verification_status: body.status,
        assigned_to: body.assigned_to ?? null,
        verification_notes: body.notes ?? '',
      })
    }

    const detailMatch = url.pathname.match(/^\/api\/parcels\/([^/]+)$/)
    if (detailMatch && request.method === 'GET') {
      const parcelId = decodeURIComponent(detailMatch[1])
      const found = snapshot.parcels.find((p) => p.parcel.parcel_id === parcelId)
      if (!found) return jsonResponse({ detail: 'Parcel not found' }, 404)
      const ov = verificationOverrides.get(parcelId)
      return jsonResponse(
        ov
          ? {
              ...found,
              verification_status: ov.status,
              assigned_to: ov.assigned_to,
              verification_notes: ov.notes,
            }
          : found
      )
    }

    if (url.pathname === '/api/audit-logs' && request.method === 'GET') {
      return jsonResponse(auditLogs)
    }

    if (url.pathname === '/api/scan' && request.method === 'POST') {
      return jsonResponse(snapshot.summary)
    }

    return env.ASSETS.fetch(request)
  },
} satisfies ExportedHandler<Env>
