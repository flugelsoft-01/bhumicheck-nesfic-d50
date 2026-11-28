import { useEffect, useRef, useState } from 'react'
import L from 'leaflet'
import type { ParcelHealthResult } from '../types'

interface CircleMapViewProps {
  parcels: ParcelHealthResult[]
  onSelectParcel: (parcel: ParcelHealthResult) => void
}

const STATUS_COLORS: Record<string, string> = {
  Healthy: '#10b981',
  'Needs Review': '#f59e0b',
  'High Risk': '#ef4444',
}

const MOUZA_CENTERS: Record<string, [number, number]> = {
  All: [26.155, 91.835],
  Beltola: [26.134, 91.788],
  Ulubari: [26.17, 91.765],
  Sonapur: [26.12, 91.948],
  Panbari: [26.207, 91.858],
}

export function CircleMapView({ parcels, onSelectParcel }: CircleMapViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)
  const [focusMouza, setFocusMouza] = useState<string>('All')

  useEffect(() => {
    if (!containerRef.current) return
    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        center: MOUZA_CENTERS.All,
        zoom: 12,
      })
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 20,
      }).addTo(mapRef.current)
    }

    const map = mapRef.current
    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer)
      }
    })

    const group = L.featureGroup().addTo(map)
    parcels.forEach((item) => {
      if (!item.parcel.geometry) return
      const color = STATUS_COLORS[item.health_status] ?? '#64748b'
      const layer = L.geoJSON(
        {
          type: 'Feature',
          properties: { parcel_id: item.parcel.parcel_id },
          geometry: item.parcel.geometry,
        } as GeoJSON.GeoJsonObject,
        {
          style: {
            color,
            weight: item.health_status === 'High Risk' ? 2 : 1.2,
            fillColor: color,
            fillOpacity: item.health_status === 'High Risk' ? 0.35 : 0.2,
          },
        }
      )
      layer.bindTooltip(
        `${item.parcel.parcel_id} (Dag ${item.parcel.dag_no}, ${item.parcel.mouza}) · ${item.health_status} (${item.risk_score}/100)`,
        { sticky: true }
      )
      layer.on('click', () => onSelectParcel(item))
      layer.addTo(group)

      item.overlap_geometries.forEach((geom) => {
        L.geoJSON(
          { type: 'Feature', properties: {}, geometry: geom } as GeoJSON.GeoJsonObject,
          {
            style: {
              color: '#991b1b',
              weight: 2,
              fillColor: '#dc2626',
              fillOpacity: 0.7,
            },
          }
        ).addTo(group)
      })
    })

    if (focusMouza !== 'All' && MOUZA_CENTERS[focusMouza]) {
      map.setView(MOUZA_CENTERS[focusMouza], 15)
    } else if (group.getLayers().length > 0) {
      const b = group.getBounds()
      if (b.isValid()) map.fitBounds(b.pad(0.1), { maxZoom: 15 })
    }
  }, [parcels, focusMouza, onSelectParcel])

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [])

  return (
    <div className="space-y-3 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="font-semibold text-slate-700">Quick Zoom Mouza:</span>
          {Object.keys(MOUZA_CENTERS).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setFocusMouza(m)}
              className={`rounded-md px-2.5 py-1 font-medium ${
                focusMouza === m
                  ? 'bg-blue-700 text-white'
                  : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-3 text-xs text-slate-600">
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-emerald-500" /> Healthy
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-amber-500" /> Needs Review
          </span>
          <span className="flex items-center gap-1">
            <span className="h-2.5 w-2.5 rounded-sm bg-rose-500" /> High Risk
          </span>
          <span className="text-slate-400">· Click any parcel polygon to inspect</span>
        </div>
      </div>
      <div ref={containerRef} className="h-[500px] w-full rounded-lg border border-slate-200" />
    </div>
  )
}
