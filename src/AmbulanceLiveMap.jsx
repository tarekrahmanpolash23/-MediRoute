import { useCallback, useEffect, useState } from 'react'
import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  useMap,
} from 'react-leaflet'

import L from 'leaflet'

import {
  Ambulance,
  RefreshCw,
  MapPin,
  Clock,
  AlertCircle,
  Loader2,
} from 'lucide-react'

import 'leaflet/dist/leaflet.css'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const defaultCenter = [23.8103, 90.4125]

// =====================================================
// AMBULANCE ICON
// =====================================================

const ambulanceIcon = L.divIcon({
  className: 'ambulance-marker',
  html: `
    <div style="
      width:42px;
      height:42px;
      background:#059669;
      border:3px solid white;
      border-radius:50%;
      display:flex;
      align-items:center;
      justify-content:center;
      font-size:21px;
      box-shadow:0 3px 12px rgba(0,0,0,0.4);
    ">🚑</div>
  `,
  iconSize: [42, 42],
  iconAnchor: [21, 21],
})

// =====================================================
// MAP AUTO FOCUS
// =====================================================

function MapAutoFocus({ locations }) {
  const map = useMap()

  useEffect(() => {
    if (locations.length === 0) return

    const bounds = L.latLngBounds(
      locations.map((location) => [
        location.latitude,
        location.longitude,
      ])
    )

    map.fitBounds(bounds, {
      padding: [60, 60],
      maxZoom: 14,
    })
  }, [map, locations.length])

  return null
}

// =====================================================
// DATE FORMAT
// =====================================================

function formatTime(value) {
  if (!value) return 'Not available'

  const date = new Date(value)

  if (Number.isNaN(date.getTime())) {
    return 'Not available'
  }

  return date.toLocaleTimeString('en-BD', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  })
}

// =====================================================
// MAIN COMPONENT
// =====================================================

export default function AmbulanceLiveMap() {
  const [locations, setLocations] = useState([])
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState('')
  const [lastRefresh, setLastRefresh] = useState(null)

  // ===================================================
  // FETCH LOCATIONS
  // ===================================================

  const fetchAmbulanceLocations = useCallback(async (manual = false) => {
    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setError('Login session expired. Please login again.')
      setLoading(false)
      return
    }

    if (manual) {
      setRefreshing(true)
    }

    setError('')

    try {
      const response = await fetch(
        `${API_URL}/ambulance/locations/`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          cache: 'no-store',
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.message || 'Unable to fetch ambulance locations.'
        )
      }

      const activeLocations = (data.locations || []).filter(
        (location) =>
          location.is_tracking &&
          Number.isFinite(Number(location.latitude)) &&
          Number.isFinite(Number(location.longitude))
      )

      setLocations(activeLocations)
      setLastRefresh(new Date())

    } catch (err) {
      setError(err.message || 'Location refresh failed.')
    } finally {
      setLoading(false)
      setRefreshing(false)
    }
  }, [])

  // ===================================================
  // INITIAL FETCH + AUTOMATIC REFRESH
  // ===================================================

  useEffect(() => {
    fetchAmbulanceLocations()

    const interval = setInterval(() => {
      fetchAmbulanceLocations()
    }, 5000)

    return () => clearInterval(interval)
  }, [fetchAmbulanceLocations])

  // ===================================================
  // MANUAL REFRESH
  // ===================================================

  const handleRefresh = () => {
    fetchAmbulanceLocations(true)
  }

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#151b29]">

      {/* HEADER */}

      <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center">

        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-400">
            <Ambulance size={24} />
          </div>

          <div>
            <h2 className="text-lg font-bold text-white">
              Live Ambulance Tracking
            </h2>

            <p className="text-xs text-slate-400">
              Real-time ambulance location monitoring
            </p>
          </div>
        </div>

        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="flex items-center justify-center gap-2 rounded-xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm font-medium text-emerald-400 transition hover:bg-emerald-500/20 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <RefreshCw
            size={16}
            className={refreshing ? 'animate-spin' : ''}
          />

          {refreshing ? 'Refreshing...' : 'Refresh Locations'}
        </button>

      </div>

      {/* TRACKING STATUS */}

      <div className="grid gap-4 border-b border-white/10 p-5 sm:grid-cols-2">

        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-sm text-slate-400">
            Tracking Status
          </p>

          <div className="mt-2 flex items-center gap-2">
            <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-emerald-400" />

            <span className="text-lg font-bold text-white">
              {locations.length} Active Ambulance
              {locations.length !== 1 ? 's' : ''}
            </span>
          </div>
        </div>

        <div className="rounded-xl bg-white/5 p-4">
          <p className="text-sm text-slate-400">
            Last Server Refresh
          </p>

          <p className="mt-2 flex items-center gap-2 text-lg font-bold text-white">
            <Clock size={17} className="text-emerald-400" />
            {lastRefresh
              ? formatTime(lastRefresh)
              : 'Waiting...'}
          </p>
        </div>

      </div>

      {/* ERROR */}

      {error && (
        <div className="m-5 flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle size={19} />
          {error}
        </div>
      )}

      {/* MAP + VEHICLES */}

      <div className="grid lg:grid-cols-[1fr_320px]">

        {/* MAP */}

        <div className="relative h-[480px] bg-slate-800">

          {loading ? (
            <div className="flex h-full items-center justify-center gap-3 text-emerald-400">
              <Loader2 size={24} className="animate-spin" />
              Loading ambulance locations...
            </div>
          ) : (
            <MapContainer
              center={defaultCenter}
              zoom={11}
              scrollWheelZoom={true}
              className="h-full w-full"
            >
              <TileLayer
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              />

              <MapAutoFocus locations={locations} />

              {locations.map((location) => (
                <Marker
                  key={location.ambulance_crew_id}
                  position={[
                    Number(location.latitude),
                    Number(location.longitude),
                  ]}
                  icon={ambulanceIcon}
                >
                  <Popup>
                    <div style={{ minWidth: '180px' }}>
                      <strong>
                        {location.username}
                      </strong>

                      <p>
                        Latitude: {Number(location.latitude).toFixed(6)}
                      </p>

                      <p>
                        Longitude: {Number(location.longitude).toFixed(6)}
                      </p>

                      <p>
                        Accuracy: {location.accuracy ?? 'N/A'} m
                      </p>

                      <p>
                        Updated: {formatTime(location.updated_at)}
                      </p>
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          )}

        </div>

        {/* ACTIVE VEHICLES */}

        <aside className="border-t border-white/10 p-5 lg:border-l lg:border-t-0">

          <div className="mb-5 flex items-center justify-between">
            <h3 className="font-semibold text-white">
              Active Vehicles
            </h3>

            <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
              {locations.length} Online
            </span>
          </div>

          {locations.length === 0 && !loading ? (
            <div className="rounded-xl bg-white/5 p-5 text-center">
              <Ambulance
                size={30}
                className="mx-auto mb-3 text-slate-500"
              />

              <p className="text-sm text-slate-400">
                No active ambulance tracking found.
              </p>
            </div>
          ) : (
            <div className="space-y-3">

              {locations.map((location) => (
                <div
                  key={location.ambulance_crew_id}
                  className="rounded-xl border border-white/10 bg-white/5 p-4"
                >

                  <div className="flex items-center gap-2">
                    <div className="rounded-lg bg-emerald-500/10 p-2 text-emerald-400">
                      <Ambulance size={18} />
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-white">
                        {location.username}
                      </p>

                      <p className="text-xs text-emerald-400">
                        Tracking Active
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 space-y-2 text-xs text-slate-400">

                    <p className="flex items-center gap-2">
                      <MapPin size={13} />

                      {Number(location.latitude).toFixed(5)},
                      {' '}
                      {Number(location.longitude).toFixed(5)}
                    </p>

                    <p>
                      Accuracy: {location.accuracy ?? 'N/A'} m
                    </p>

                    <p>
                      Updated: {formatTime(location.updated_at)}
                    </p>

                  </div>

                </div>
              ))}

            </div>
          )}

          <p className="mt-5 text-xs leading-5 text-slate-500">
            Location data automatically refreshes every 5 seconds from the MediRoute backend.
          </p>

        </aside>

      </div>

    </section>
  )
}