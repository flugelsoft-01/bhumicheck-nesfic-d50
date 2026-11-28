import { useEffect, useRef } from 'react'
import L from 'leaflet'
import type { ParcelHealthResult } from '../types'

interface CadastralMapProps {
  selected: ParcelHealthResult
  nearbyParcels: ParcelHealthResult[]
  onSelectParcel?: (parcel: ParcelHealthResult) => void
}

const STATUS_COLORS: Record<string, string> = {
  Healthy: '#10b981',
  'Needs Review': '#f59e0b',
  'High Risk': '#ef4444',
}

export function CadastralMap({ selected, nearbyParcels, onSelectParcel }: CadastralMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null)
  const mapRef = useRef<L.Map | null>(null)

  useEffect(() => {
    if (!containerRef.current) return

    if (!mapRef.current) {
      mapRef.current = L.map(containerRef.current, {
        center: [26.15, 91.8],
        zoom: 16,
      })

      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; OpenStreetMap contributors',
        maxZoom: 20,
      }).addTo(mapRef.current)
    }

    const map = mapRef.current

    // Clear previous layers except base tile
    map.eachLayer((layer) => {
      if (!(layer instanceof L.TileLayer)) {
        map.removeLayer(layer)
      }
    })

    const layerGroup = L.featureGroup().addTo(map)

    // Render nearby parcels in the same Mouza
    nearbyParcels.forEach((item) => {
      if (!item.parcel.geometry) return
      const isSelected = item.parcel.parcel_id === selected.parcel.parcel_id
      const color = STATUS_COLORS[item.health_status] ?? '#64748b'

      const geoLayer = L.geoJSON(
        {
          type: 'Feature',
          properties: { parcel_id: item.parcel.parcel_id },
          geometry: item.parcel.geometry,
        } as GeoJSON.GeoJsonObject,
        {
          style: {
            color: isSelected ? '#1d4ed8' : color,
            weight: isSelected ? 3.5 : 1.5,
            fillColor: isSelected ? '#3b82f6' : color,
            fillOpacity: isSelected ? 0.35 : 0.18,
          },
        }
      )

      geoLayer.bindTooltip(
        `Dag ${item.parcel.dag_no} (${item.parcel.parcel_id}) · ${item.health_status} (${item.risk_score}/100)`,
        { sticky: true }
      )

      if (onSelectParcel && !isSelected) {
        geoLayer.on('click', () => onSelectParcel(item))
      }

      geoLayer.addTo(layerGroup)
    })

    // Render exact overlap zones in bright crimson
    selected.overlap_geometries.forEach((geom) => {
      L.geoJSON(
        {
          type: 'Feature',
          properties: {},
          geometry: geom,
        } as GeoJSON.GeoJsonObject,
        {
          style: {
            color: '#991b1b',
            weight: 2.5,
            dashArray: '4 4',
            fillColor: '#dc2626',
            fillOpacity: 0.65,
          },
        }
      )
        .bindTooltip('Detected Cadastral Overlap Zone')
        .addTo(layerGroup)
    })

    if (selected.parcel.geometry) {
      const selectedLayer = L.geoJSON({
        type: 'Feature',
        properties: {},
        geometry: selected.parcel.geometry,
      } as GeoJSON.GeoJsonObject)
      const bounds = selectedLayer.getBounds()
      if (bounds.isValid()) {
        map.fitBounds(bounds.pad(1.4), { maxZoom: 18 })
      }
    } else if (layerGroup.getLayers().length > 0) {
      const b = layerGroup.getBounds()
      if (b.isValid()) map.fitBounds(b, { maxZoom: 16 })
    }
  }, [selected, nearbyParcels, onSelectParcel])

  useEffect(() => {
    return () => {
      if (mapRef.current) {
        mapRef.current.remove()
        mapRef.current = null
      }
    }
  }, [])

  if (!selected.parcel.geometry) {
    return (
      <div className="flex h-full min-h-[320px] flex-col items-center justify-center rounded-lg border-2 border-dashed border-rose-300 bg-rose-50/70 p-6 text-center">
        <p className="text-sm font-semibold text-rose-800">Unmapped Dag — No Cadastral Geometry</p>
        <p className="mt-1 max-w-sm text-xs text-rose-700">
          Dag {selected.parcel.dag_no} ({selected.parcel.village}, {selected.parcel.mouza}) exists in
          the textual register but has no linked polygon in the cadastral map layer.
        </p>
      </div>
    )
  }

  return <div ref={containerRef} className="h-full min-h-[320px] w-full rounded-lg border border-slate-200" />
}
