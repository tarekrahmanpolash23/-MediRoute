
import { useEffect, useState } from 'react'

import {
  MapContainer,
  TileLayer,
  Marker,
  Popup,
  Polyline,
  useMap,
} from 'react-leaflet'

import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

import {
  Navigation,
  Hospital,
  LocateFixed,
  RefreshCw,
  Route,
  Clock,
  MapPin,
  AlertCircle,
} from 'lucide-react'

// Leaflet default marker fix
import markerIcon from 'leaflet/dist/images/marker-icon.png'
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png'
import markerShadow from 'leaflet/dist/images/marker-shadow.png'

delete L.Icon.Default.prototype._getIconUrl

L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
})

// API configuration
const API_URL =
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

// Demo hospitals
const DEMO_HOSPITALS = [
  {
    id: 1,
    name: 'Dhaka Medical College Hospital',
    location: 'Secretariat Road, Dhaka',
    latitude: 23.725,
    longitude: 90.398,
    beds: 145,
    icu: 18,
    phone: '02-55165088',
    specialties: ['Cardiology', 'Neurology', 'Emergency'],
  },
  {
    id: 2,
    name: 'Square Hospitals Ltd.',
    location: 'Panthapath, Dhaka',
    latitude: 23.751,
    longitude: 90.381,
    beds: 80,
    icu: 12,
    phone: '10616',
    specialties: ['Cardiology', 'Neurology', 'Orthopedics'],
  },
  {
    id: 3,
    name: 'Evercare Hospital Dhaka',
    location: 'Bashundhara, Dhaka',
    latitude: 23.81,
    longitude: 90.43,
    beds: 56,
    icu: 9,
    phone: '10678',
    specialties: ['Cardiology', 'Neurology', 'Oncology'],
  },
]

// Straight-line distance calculation
function calculateDistance(lat1, lon1, lat2, lon2) {
  const toRad = (value) => (value * Math.PI) / 180

  const R = 6371

  const dLat = toRad(lat2 - lat1)
  const dLon = toRad(lon2 - lon1)

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) ** 2

  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// Map controller
function MapController({ position }) {
  const map = useMap()

  useEffect(() => {
    if (position) {
      map.flyTo(position, 13, {
        duration: 1.5,
      })
    }
  }, [position, map])

  return null
}

// Automatically fit map to route
function RouteController({ routeCoordinates }) {
  const map = useMap()

  useEffect(() => {
    if (routeCoordinates && routeCoordinates.length > 0) {
      const bounds = L.latLngBounds(routeCoordinates)

      map.fitBounds(bounds, {
        padding: [50, 50],
        maxZoom: 15,
      })
    }
  }, [routeCoordinates, map])

  return null
}

function HospitalMap() {
  const [hospitals, setHospitals] = useState(DEMO_HOSPITALS)

  const [userLocation, setUserLocation] = useState(null)

  const [locationLoading, setLocationLoading] = useState(false)
  const [locationError, setLocationError] = useState('')

  const [loading, setLoading] = useState(false)

  // Route states
  const [selectedHospital, setSelectedHospital] = useState(null)
  const [routeCoordinates, setRouteCoordinates] = useState(null)
  const [routeInfo, setRouteInfo] = useState(null)
  const [routeLoading, setRouteLoading] = useState(false)
  const [routeError, setRouteError] = useState('')

  const center = [23.7806, 90.407]

  // Load hospitals from backend
  const fetchHospitals = async () => {
    setLoading(true)
    setLocationError('')

    try {
      const token = localStorage.getItem('medroute-access')

      const response = await fetch(
        `${API_URL}/hospitals/`,
        {
          headers: token
            ? {
                Authorization: `Bearer ${token}`,
              }
            : {},
        }
      )

      if (!response.ok) {
        throw new Error('Hospital API request failed')
      }

      const data = await response.json()

      const hospitalList = data.hospitals || []

      const validHospitals = hospitalList.filter(
        (hospital) =>
          hospital.latitude !== null &&
          hospital.longitude !== null &&
          hospital.latitude !== undefined &&
          hospital.longitude !== undefined
      )

      setHospitals(validHospitals)

      if (validHospitals.length === 0) {
        setLocationError(
          'No hospitals with valid coordinates were found.'
        )
      }
    } catch (error) {
      console.error('Hospital loading error:', error)

      setLocationError(
        'Backend hospital data could not be loaded. Showing demo hospitals.'
      )

      setHospitals(DEMO_HOSPITALS)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchHospitals()
  }, [])

  // Get current GPS location
  const getMyLocation = () => {
    if (!navigator.geolocation) {
      setLocationError(
        'Your browser does not support GPS location.'
      )
      return
    }

    setLocationLoading(true)
    setLocationError('')

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coordinates = [
          position.coords.latitude,
          position.coords.longitude,
        ]

        setUserLocation(coordinates)

        setLocationLoading(false)
      },
      (error) => {
        let message = 'Unable to access your location.'

        if (error.code === error.PERMISSION_DENIED) {
          message = 'Please allow location permission in your browser.'
        } else if (error.code === error.POSITION_UNAVAILABLE) {
          message = 'Your location is currently unavailable.'
        } else if (error.code === error.TIMEOUT) {
          message = 'Location request timed out.'
        }

        setLocationError(message)
        setLocationLoading(false)
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    )
  }

  // Get road route from OSRM
  const getRoadRoute = async (hospital) => {
    if (!userLocation) {
      setRouteError(
        'Please detect your current location before requesting a route.'
      )
      return
    }

    setSelectedHospital(hospital)
    setRouteCoordinates(null)
    setRouteInfo(null)
    setRouteError('')
    setRouteLoading(true)

    try {
      const startLat = userLocation[0]
      const startLng = userLocation[1]

      const endLat = Number(hospital.latitude)
      const endLng = Number(hospital.longitude)

      const url =
        `https://router.project-osrm.org/route/v1/driving/` +
        `${startLng},${startLat};${endLng},${endLat}` +
        `?overview=full&geometries=geojson`

      const response = await fetch(url)

      if (!response.ok) {
        throw new Error('Routing service request failed.')
      }

      const data = await response.json()

      if (
        data.code !== 'Ok' ||
        !data.routes ||
        data.routes.length === 0
      ) {
        throw new Error('No road route was found.')
      }

      const route = data.routes[0]

      // OSRM coordinates are [longitude, latitude].
      // Leaflet requires [latitude, longitude].
      const coordinates = route.geometry.coordinates.map(
        ([longitude, latitude]) => [
          latitude,
          longitude,
        ]
      )

      setRouteCoordinates(coordinates)

      setRouteInfo({
        distance: (route.distance / 1000).toFixed(2),
        duration: Math.ceil(route.duration / 60),
      })
    } catch (error) {
      console.error('Route error:', error)

      setRouteError(
        'Could not calculate the road route. Please try again.'
      )
    } finally {
      setRouteLoading(false)
    }
  }

  // Clear selected route
  const clearRoute = () => {
    setSelectedHospital(null)
    setRouteCoordinates(null)
    setRouteInfo(null)
    setRouteError('')
  }

  // Sort hospitals by straight-line distance
  const sortedHospitals = hospitals
    .map((hospital) => {
      const distance = userLocation
        ? calculateDistance(
            userLocation[0],
            userLocation[1],
            Number(hospital.latitude),
            Number(hospital.longitude)
          )
        : null

      return {
        ...hospital,
        distance,
      }
    })
    .sort((a, b) => {
      if (a.distance === null) return 0
      if (b.distance === null) return 0

      return a.distance - b.distance
    })

  return (
    <div className="space-y-6">

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">

        <div>
          <h2 className="text-2xl font-bold text-white">
            Hospital Network Map
          </h2>

          <p className="mt-1 text-sm text-gray-400">
            Explore hospitals, road routes and estimated travel time.
          </p>
        </div>

        <div className="flex flex-wrap gap-3">

          <button
            onClick={fetchHospitals}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-2 text-sm text-white hover:bg-white/10 disabled:opacity-50"
          >
            <RefreshCw size={16} />
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>

          <button
            onClick={getMyLocation}
            disabled={locationLoading}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500 disabled:opacity-50"
          >
            <LocateFixed size={16} />

            {locationLoading ? 'Locating...' : 'My Location'}
          </button>

        </div>

      </div>

      {/* Location error */}
      {locationError && (
        <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/10 p-3 text-sm text-yellow-300">
          {locationError}
        </div>
      )}

      {/* Route error */}
      {routeError && (
        <div className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">
          <AlertCircle size={18} />
          {routeError}
        </div>
      )}

      {/* Route information */}
      {routeInfo && selectedHospital && (
        <div className="rounded-2xl border border-blue-500/20 bg-blue-500/10 p-5">

          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">

            <div>
              <p className="text-sm text-blue-300">
                Road route to
              </p>

              <h3 className="mt-1 text-lg font-bold text-white">
                {selectedHospital.name}
              </h3>
            </div>

            <button
              onClick={clearRoute}
              className="rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/10"
            >
              Clear Route
            </button>

          </div>

          <div className="grid gap-3 sm:grid-cols-2">

            <div className="flex items-center gap-3 rounded-xl bg-black/20 p-4">

              <div className="rounded-lg bg-blue-500/20 p-3 text-blue-400">
                <Route size={22} />
              </div>

              <div>
                <p className="text-sm text-gray-400">
                  Road Distance
                </p>

                <p className="text-2xl font-bold text-white">
                  {routeInfo.distance} km
                </p>
              </div>

            </div>

            <div className="flex items-center gap-3 rounded-xl bg-black/20 p-4">

              <div className="rounded-lg bg-green-500/20 p-3 text-green-400">
                <Clock size={22} />
              </div>

              <div>
                <p className="text-sm text-gray-400">
                  Estimated Travel Time
                </p>

                <p className="text-2xl font-bold text-white">
                  {routeInfo.duration} min
                </p>
              </div>

            </div>

          </div>

          <p className="mt-3 text-xs text-gray-400">
            ETA is based on the routing service estimate and may differ
            from actual traffic conditions.
          </p>

        </div>
      )}

      {/* Route loading */}
      {routeLoading && (
        <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-4 text-sm text-blue-300">
          Calculating road route...
        </div>
      )}

      {/* Map */}
      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">

        <MapContainer
          center={center}
          zoom={12}
          scrollWheelZoom={true}
          className="h-[550px] w-full"
        >

          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />

          <MapController position={userLocation} />

          <RouteController routeCoordinates={routeCoordinates} />

          {/* User location marker */}
          {userLocation && (
            <Marker position={userLocation}>
              <Popup>
                <strong>Your Current Location</strong>
                <br />
                GPS location detected.
              </Popup>
            </Marker>
          )}

          {/* Hospital markers */}
          {hospitals.map((hospital) => (

            <Marker
              key={hospital.id}
              position={[
                Number(hospital.latitude),
                Number(hospital.longitude),
              ]}
            >

              <Popup>

                <div className="min-w-[210px] space-y-2">

                  <h3 className="font-bold">
                    {hospital.name}
                  </h3>

                  <p className="text-sm">
                    {hospital.location}
                  </p>

                  <p className="text-sm">
                    Available Beds:{' '}
                    {hospital.available_beds ?? hospital.beds ?? 'N/A'}
                  </p>

                  <p className="text-sm">
                    Available ICU:{' '}
                    {hospital.available_icu_beds ?? hospital.icu ?? 'N/A'}
                  </p>

                  {hospital.phone && (
                    <p className="text-sm">
                      Phone: {hospital.phone}
                    </p>
                  )}

                  {hospital.specialties && (
                    <p className="text-sm">
                      Specialties:{' '}
                      {Array.isArray(hospital.specialties)
                        ? hospital.specialties.join(', ')
                        : hospital.specialties}
                    </p>
                  )}

                  {userLocation && (
                    <p className="font-semibold text-blue-600">
                      Straight-line Distance:{' '}
                      {calculateDistance(
                        userLocation[0],
                        userLocation[1],
                        Number(hospital.latitude),
                        Number(hospital.longitude)
                      ).toFixed(2)} km
                    </p>
                  )}

                  <button
                    onClick={() => getRoadRoute(hospital)}
                    className="mt-2 w-full rounded-lg bg-blue-600 px-3 py-2 text-sm font-semibold text-white"
                  >
                    Show Road Route
                  </button>

                </div>

              </Popup>

            </Marker>

          ))}

          {/* Road route */}
          {routeCoordinates && (
            <Polyline
              positions={routeCoordinates}
              pathOptions={{
                color: '#2563eb',
                weight: 6,
                opacity: 0.85,
              }}
            />
          )}

        </MapContainer>

      </div>

      {/* Hospital list */}
      <div>

        <h3 className="mb-4 text-lg font-semibold text-white">
          Registered Hospitals ({hospitals.length})
        </h3>

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

          {sortedHospitals.map((hospital) => (

            <div
              key={hospital.id}
              className={`rounded-xl border p-5 ${
                selectedHospital?.id === hospital.id
                  ? 'border-blue-500 bg-blue-500/5'
                  : 'border-white/10 bg-[#111827]'
              }`}
            >

              <div className="mb-3 flex items-center gap-3">

                <div className="rounded-lg bg-blue-500/10 p-3 text-blue-400">
                  <Hospital size={22} />
                </div>

                <div>
                  <h4 className="font-semibold text-white">
                    {hospital.name}
                  </h4>

                  <p className="text-xs text-gray-400">
                    {hospital.location}
                  </p>
                </div>

              </div>

              <div className="grid grid-cols-2 gap-3 text-sm">

                <div className="rounded-lg bg-white/5 p-3">
                  <p className="text-gray-400">
                    Available Beds
                  </p>

                  <p className="mt-1 font-bold text-white">
                    {hospital.available_beds ?? hospital.beds ?? 'N/A'}
                  </p>
                </div>

                <div className="rounded-lg bg-white/5 p-3">
                  <p className="text-gray-400">
                    Available ICU
                  </p>

                  <p className="mt-1 font-bold text-white">
                    {hospital.available_icu_beds ?? hospital.icu ?? 'N/A'}
                  </p>
                </div>

              </div>

              {hospital.distance !== null && (
                <div className="mt-3 flex items-center gap-2 text-sm text-blue-400">
                  <Navigation size={15} />
                  {hospital.distance.toFixed(2)} km straight-line distance
                </div>
              )}

              <button
                onClick={() => getRoadRoute(hospital)}
                disabled={routeLoading || !userLocation}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-blue-600 px-3 py-2.5 text-sm font-semibold text-white hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-40"
              >

                <MapPin size={16} />

                {routeLoading &&
                selectedHospital?.id === hospital.id
                  ? 'Calculating Route...'
                  : 'Show Road Route'}

              </button>

              {!userLocation && (
                <p className="mt-2 text-center text-xs text-gray-500">
                  Detect your location to calculate a route.
                </p>
              )}

            </div>

          ))}

        </div>

      </div>

    </div>
  )
}

export default HospitalMap
