import { useEffect, useState, useRef } from 'react'
import {
  Ambulance, Activity, Clock, MapPin, Phone, UserRound,
  Search, RefreshCw, LogOut, CheckCircle2, Navigation,
  ClipboardList, AlertCircle, CalendarDays, LocateFixed,
  Radio, ShieldCheck, StopCircle, Power, Wifi,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'
const transferSteps = ['Ambulance Assigned', 'Picked Up', 'In Transit', 'Completed']
const GPS_UPDATE_INTERVAL = 5000

function AmbulanceCrewDashboard({ user, onLogout }) {
  const [referrals, setReferrals] = useState([])
  const [search, setSearch] = useState('')
  const [filter, setFilter] = useState('All')
  const [loading, setLoading] = useState(false)
  const [updatingId, setUpdatingId] = useState(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [currentTime, setCurrentTime] = useState(new Date())

  // AVAILABILITY
  const [isAvailable, setIsAvailable] = useState(true)
  const [availabilityLoading, setAvailabilityLoading] = useState(false)
  const [availabilityLoaded, setAvailabilityLoaded] = useState(false)

  // GPS
  const [isTracking, setIsTracking] = useState(false)
  const [gpsLocation, setGpsLocation] = useState(null)
  const [gpsError, setGpsError] = useState('')
  const [gpsMessage, setGpsMessage] = useState('')
  const [gpsLoading, setGpsLoading] = useState(false)
  const [lastGpsUpdate, setLastGpsUpdate] = useState(null)

  const watchIdRef = useRef(null)
  const lastUploadRef = useRef(0)
  const uploadingRef = useRef(false)
  const trackingRef = useRef(false)

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('medroute-access')}`,
  })

  // BANGLADESH CLOCK
  useEffect(() => {
    const timer = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(timer)
  }, [])

  const bangladeshDate = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Dhaka',
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(currentTime)

  const bangladeshTime = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Dhaka',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  }).format(currentTime)

  const formatDateTime = (value) => {
    if (!value) return 'Not available'
    const date = new Date(value)
    if (Number.isNaN(date.getTime())) return 'Not available'

    return new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date)
  }

  // LOAD CREW AVAILABILITY
  const loadAvailability = async () => {
    try {
      const response = await fetch(`${API_URL}/ambulance/availability/`, {
        headers: getHeaders(),
      })
      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || data.message || 'Could not load availability.')
      }

      setIsAvailable(Boolean(data.is_available))
      setAvailabilityLoaded(true)
    } catch (err) {
      console.error('Availability loading error:', err)
    }
  }

  // UPDATE CREW AVAILABILITY
  const updateAvailability = async () => {
    if (availabilityLoading) return

    const newAvailability = !isAvailable
    setAvailabilityLoading(true)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(`${API_URL}/ambulance/availability/`, {
        method: 'PATCH',
        headers: getHeaders(),
        body: JSON.stringify({ is_available: newAvailability }),
      })

      const data = await response.json()

      if (!response.ok || data.success === false) {
        throw new Error(
          data.message ||
          data.detail ||
          'Could not update ambulance availability.'
        )
      }

      setIsAvailable(
        typeof data.is_available === 'boolean'
          ? data.is_available
          : newAvailability
      )

      setSuccess(
        `Your ambulance is now ${
          newAvailability ? 'Available' : 'Busy'
        }.`
      )

      await loadAvailability()
    } catch (err) {
      setError(err.message || 'Availability update failed.')
      await loadAvailability()
    } finally {
      setAvailabilityLoading(false)
    }
  }

  // LOAD AMBULANCE ASSIGNMENTS
  const loadReferrals = async () => {
    setLoading(true)
    setError('')

    try {
      const assignmentResponse = await fetch(
        `${API_URL}/ambulance/assignments/`,
        { method: 'GET', headers: getHeaders() }
      )

      const assignmentData = await assignmentResponse.json()

      if (!assignmentResponse.ok) {
        throw new Error(
          assignmentData.detail ||
          assignmentData.message ||
          'Failed to load ambulance assignments.'
        )
      }

      const assignmentList = Array.isArray(assignmentData)
        ? assignmentData
        : assignmentData.assignments || assignmentData.results || []

      const referralResponse = await fetch(
        `${API_URL}/referrals/`,
        { method: 'GET', headers: getHeaders() }
      )

      let referralList = []

      if (referralResponse.ok) {
        const referralData = await referralResponse.json()
        referralList = Array.isArray(referralData)
          ? referralData
          : referralData.results || referralData.referrals || []
      }

      const normalizedAssignments = assignmentList.map((assignment) => {
        const relatedReferral = referralList.find(
          (referral) => Number(referral.id) === Number(assignment.referral)
        )

        return {
          ...relatedReferral,
          ...assignment,
          id: assignment.id,
          assignment_id: assignment.id,
          referral_id: assignment.referral,
          patient_name:
            assignment.referral_patient_name ||
            relatedReferral?.patient_name ||
            'Unknown Patient',
          phone: assignment.patient_phone || relatedReferral?.phone || '',
          diagnosis: relatedReferral?.diagnosis || '',
          specialty: relatedReferral?.specialty || '',
          priority: relatedReferral?.priority || 'Normal',
          age: relatedReferral?.age || '',
          gender: relatedReferral?.gender || '',
          receiving_hospital_name:
            assignment.receiving_hospital_name ||
            relatedReferral?.receiving_hospital_name ||
            'Not specified',
          assignment_status: assignment.status,
          status:
            assignment.status === 'Assigned'
              ? 'Ambulance Assigned'
              : assignment.status,
        }
      })

      setReferrals(normalizedAssignments)
    } catch (err) {
      setError(err.message || 'Could not connect to backend.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadReferrals()
    loadAvailability()

    const refreshTimer = setInterval(() => {
      loadAvailability()
      loadReferrals()
    }, 15000)

    return () => clearInterval(refreshTimer)
  }, [])

  // GPS LOCATION UPDATE API
  const uploadGpsLocation = async (position) => {
    if (uploadingRef.current || !trackingRef.current) return

    const now = Date.now()
    if (
      lastUploadRef.current &&
      now - lastUploadRef.current < GPS_UPDATE_INTERVAL
    ) return

    uploadingRef.current = true
    lastUploadRef.current = now

    const coords = position.coords

    try {
      const response = await fetch(`${API_URL}/ambulance/location/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          heading: coords.heading,
          is_tracking: true,
        }),
      })

      const data = await response.json()

      if (!response.ok || data.success === false) {
        throw new Error(data.message || data.detail || 'GPS update failed.')
      }

      setLastGpsUpdate(new Date())
      setGpsMessage('Location successfully synchronized with server.')
      setGpsError('')
    } catch (err) {
      setGpsError(err.message || 'Could not upload GPS location.')
      setGpsMessage('')
    } finally {
      uploadingRef.current = false
    }
  }

  // START GPS TRACKING
  const startGpsTracking = () => {
    setGpsError('')
    setGpsMessage('Requesting device GPS permission...')
    setSuccess('')

    if (!navigator.geolocation) {
      setGpsError('Your browser does not support GPS location.')
      setGpsMessage('')
      return
    }

    if (watchIdRef.current !== null) return

    setGpsLoading(true)

    navigator.geolocation.getCurrentPosition(
      (position) => {
        const coords = position.coords

        setGpsLocation({
          latitude: coords.latitude,
          longitude: coords.longitude,
          accuracy: coords.accuracy,
          speed: coords.speed,
          heading: coords.heading,
        })

        trackingRef.current = true
        setIsTracking(true)
        setGpsLoading(false)
        setGpsMessage('GPS connected. Live tracking started.')

        uploadGpsLocation(position)

        watchIdRef.current = navigator.geolocation.watchPosition(
          (newPosition) => {
            const newCoords = newPosition.coords

            setGpsLocation({
              latitude: newCoords.latitude,
              longitude: newCoords.longitude,
              accuracy: newCoords.accuracy,
              speed: newCoords.speed,
              heading: newCoords.heading,
            })

            uploadGpsLocation(newPosition)
          },
          (gpsErr) => {
            let message = 'Unable to get GPS location.'
            if (gpsErr.code === 1) {
              message = 'GPS permission denied. Please allow location access.'
            } else if (gpsErr.code === 2) {
              message = 'Device location is currently unavailable.'
            } else if (gpsErr.code === 3) {
              message = 'GPS request timed out. Trying again...'
            }

            setGpsError(message)
            setGpsMessage('')
          },
          {
            enableHighAccuracy: true,
            maximumAge: 0,
            timeout: 20000,
          }
        )
      },
      (gpsErr) => {
        setGpsLoading(false)

        let message = 'Unable to access device GPS.'
        if (gpsErr.code === 1) {
          message = 'Location permission denied. Allow GPS permission in browser.'
        } else if (gpsErr.code === 2) {
          message = 'Device location is unavailable.'
        } else if (gpsErr.code === 3) {
          message = 'GPS request timed out. Please try again.'
        }

        setGpsError(message)
        setGpsMessage('')
      },
      {
        enableHighAccuracy: true,
        maximumAge: 0,
        timeout: 20000,
      }
    )
  }

  // STOP GPS TRACKING
  const stopGpsTracking = async () => {
    trackingRef.current = false

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current)
      watchIdRef.current = null
    }

    setIsTracking(false)
    setGpsLoading(true)
    setGpsError('')
    setGpsMessage('Stopping GPS tracking...')

    try {
      const response = await fetch(`${API_URL}/ambulance/location/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify({ is_tracking: false }),
      })

      const data = await response.json()

      if (!response.ok || data.success === false) {
        throw new Error(data.message || data.detail || 'Could not stop GPS tracking.')
      }

      setGpsMessage('GPS tracking stopped successfully.')
    } catch (err) {
      setGpsError(err.message || 'Could not stop GPS tracking.')
      setGpsMessage('')
    } finally {
      setGpsLoading(false)
    }
  }

  useEffect(() => {
    return () => {
      trackingRef.current = false
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current)
      }
    }
  }, [])

  // ACTIVE ASSIGNMENTS
  const acceptedReferrals = referrals.filter((assignment) =>
    [
      'Assigned',
      'Accepted',
      'Ambulance Assigned',
      'Picked Up',
      'In Transit',
    ].includes(assignment.assignment_status)
  )

  // TRANSFER STATUS
  const getNextStatus = (status) => {
    const transitions = {
      Assigned: 'Accepted',
      Accepted: 'Picked Up',
      'Picked Up': 'In Transit',
      'In Transit': 'Completed',
    }
    return transitions[status] || null
  }

  const updateTransferStatus = async (assignmentId, newStatus) => {
    setUpdatingId(assignmentId)
    setError('')
    setSuccess('')

    try {
      const response = await fetch(
        `${API_URL}/ambulance/assignments/${assignmentId}/`,
        {
          method: 'PATCH',
          headers: getHeaders(),
          body: JSON.stringify({ status: newStatus }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          data.error ||
          'Could not update transfer status.'
        )
      }

      setSuccess(`Assignment #${assignmentId} updated to ${newStatus}.`)

      await loadReferrals()
      await loadAvailability()
    } catch (err) {
      setError(err.message || 'Status update failed.')
    } finally {
      setUpdatingId(null)
    }
  }

  // SEARCH AND FILTER
  const filteredReferrals = acceptedReferrals.filter((referral) => {
    const patient = referral.patient_name || ''
    const diagnosis = referral.diagnosis || ''
    const hospital = referral.receiving_hospital_name || ''

    const matchesSearch =
      patient.toLowerCase().includes(search.toLowerCase()) ||
      diagnosis.toLowerCase().includes(search.toLowerCase()) ||
      hospital.toLowerCase().includes(search.toLowerCase())

    const status = referral.assignment_status

    const matchesFilter =
      filter === 'All' ||
      (filter === 'Ambulance Assigned' &&
        ['Assigned', 'Accepted'].includes(status)) ||
      status === filter

    return matchesSearch && matchesFilter
  })

  // COUNTS
  const getCount = (status) => {
    if (status === 'Ambulance Assigned') {
      return referrals.filter((assignment) =>
        ['Assigned', 'Accepted'].includes(assignment.assignment_status)
      ).length
    }

    return referrals.filter(
      (assignment) => assignment.assignment_status === status
    ).length
  }

  // STATUS STYLES
  const getStatusStyle = (status) => {
    const styles = {
      Assigned: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      Accepted: 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      'Ambulance Assigned': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
      'Picked Up': 'bg-amber-500/10 text-amber-400 border-amber-500/20',
      'In Transit': 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',
      Completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    }
    return styles[status] || styles.Assigned
  }

  const getProgressIndex = (status) => {
    if (['Assigned', 'Accepted', 'Ambulance Assigned'].includes(status)) return 0
    return transferSteps.indexOf(status)
  }

  const getSpeed = (speed) => {
    if (speed === null || speed === undefined) return 'Unavailable'
    return `${(speed * 3.6).toFixed(1)} km/h`
  }

  return (
    <div className="min-h-screen bg-[#0b1120] text-white">
      {/* TOPBAR */}
      <header className="border-b border-white/10 bg-[#111827]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-5 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
              <Ambulance size={25} />
            </div>
            <div>
              <h1 className="text-xl font-bold">MediRoute</h1>
              <p className="text-xs text-gray-400">Ambulance Operations</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <div className="hidden rounded-xl border border-white/10 bg-[#0b1120] px-4 py-2 text-right sm:block">
              <p className="flex items-center justify-end gap-2 text-xs text-gray-400">
                <CalendarDays size={13} className="text-cyan-400" />
                {bangladeshDate}
              </p>
              <p className="mt-1 flex items-center justify-end gap-2 text-sm font-bold text-cyan-400">
                <Clock size={14} />
                {bangladeshTime}
              </p>
              <p className="text-[10px] text-gray-500">Bangladesh Standard Time</p>
            </div>

            <div className="hidden text-right sm:block">
              <p className="text-sm font-semibold">
                {user?.username || user?.name || 'Ambulance Crew'}
              </p>
              <p className="text-xs text-gray-400">Ambulance Crew</p>
            </div>

            <button
              onClick={onLogout}
              className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-2 text-sm font-semibold text-red-400 hover:bg-red-500/20"
            >
              <LogOut size={17} />
              Sign Out
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-7 px-5 py-8">
        {/* HEADING */}
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-red-400">
            <Activity size={17} />
            Ambulance Control Panel
          </div>
          <h2 className="text-3xl font-bold">Transfer Operations</h2>
          <p className="mt-2 text-gray-400">
            Manage patient referrals and monitor ambulance GPS location.
          </p>
        </div>

        {/* ALERTS */}
        {error && (
          <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            {error}
          </div>
        )}
        {success && (
          <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            {success}
          </div>
        )}

        {/* AMBULANCE AVAILABILITY */}
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
          <div className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                isAvailable
                  ? 'bg-emerald-500/10 text-emerald-400'
                  : 'bg-amber-500/10 text-amber-400'
              }`}>
                <Power size={24} />
              </div>
              <div>
                <h3 className="text-lg font-bold">Ambulance Availability</h3>
                <p className="text-sm text-gray-400">
                  Update your availability for the Doctor and DGHS dashboard.
                </p>
              </div>
            </div>

            <div className={`flex items-center gap-2 self-start rounded-full border px-4 py-2 text-sm font-bold ${
              isAvailable
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                : 'border-amber-500/20 bg-amber-500/10 text-amber-400'
            }`}>
              <span className={`h-2.5 w-2.5 rounded-full ${
                isAvailable ? 'animate-pulse bg-emerald-400' : 'bg-amber-400'
              }`} />
              {availabilityLoaded
                ? isAvailable ? 'AVAILABLE' : 'BUSY'
                : 'CHECKING STATUS...'}
            </div>
          </div>

          <div className="grid gap-4 border-t border-white/10 p-5 md:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-[#0b1120] p-4">
              <p className="text-sm text-gray-400">Current availability</p>
              <p className={`mt-2 text-2xl font-bold ${
                isAvailable ? 'text-emerald-400' : 'text-amber-400'
              }`}>
                {isAvailable ? 'Ready for Assignment' : 'Not Available'}
              </p>
              <p className="mt-2 text-xs leading-5 text-gray-500">
                {isAvailable
                  ? 'Doctors can see your ambulance as available and assign a patient transfer.'
                  : 'Doctors will see your ambulance as busy and should choose another available crew.'}
              </p>
            </div>

            <div className="flex flex-col justify-center rounded-xl border border-white/10 bg-[#0b1120] p-4">
              <button
                onClick={updateAvailability}
                disabled={availabilityLoading || !availabilityLoaded}
                className={`flex w-full items-center justify-center gap-2 rounded-xl px-5 py-4 font-bold transition disabled:cursor-not-allowed disabled:opacity-50 ${
                  isAvailable
                    ? 'bg-amber-500 text-[#111827] hover:bg-amber-400'
                    : 'bg-emerald-500 text-[#06111f] hover:bg-emerald-400'
                }`}
              >
                {availabilityLoading ? (
                  <RefreshCw size={18} className="animate-spin" />
                ) : (
                  <Power size={18} />
                )}
                {availabilityLoading
                  ? 'Updating...'
                  : isAvailable
                    ? 'Set as Busy'
                    : 'Set as Available'}
              </button>
              <p className="mt-3 text-center text-xs text-gray-500">
                Status automatically refreshes every 15 seconds.
              </p>
            </div>
          </div>
        </section>

        {/* GPS TRACKING PANEL */}
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
          <div className="flex flex-col gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                <LocateFixed size={22} />
              </div>
              <div>
                <h3 className="text-lg font-bold">Live GPS Tracking</h3>
                <p className="text-xs text-gray-400">Real device location synchronization</p>
              </div>
            </div>

            <div className={`flex items-center gap-2 self-start rounded-full border px-4 py-2 text-xs font-semibold ${
              isTracking
                ? 'border-emerald-500/20 bg-emerald-500/10 text-emerald-400'
                : 'border-gray-500/20 bg-gray-500/10 text-gray-400'
            }`}>
              <span className={`h-2 w-2 rounded-full ${
                isTracking ? 'animate-pulse bg-emerald-400' : 'bg-gray-500'
              }`} />
              {isTracking ? 'GPS TRACKING ACTIVE' : 'GPS TRACKING OFF'}
            </div>
          </div>

          <div className="grid gap-6 p-5 lg:grid-cols-2">
            <div className="space-y-4">
              <div className="rounded-xl border border-white/10 bg-[#0b1120] p-5">
                <div className="mb-4 flex items-center gap-2 text-cyan-400">
                  <Radio size={18} />
                  <h4 className="font-semibold">Tracking Controls</h4>
                </div>
                <p className="mb-5 text-sm leading-6 text-gray-400">
                  Start tracking to share your actual device GPS location with the MediRoute backend.
                </p>

                {!isTracking ? (
                  <button
                    onClick={startGpsTracking}
                    disabled={gpsLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-5 py-4 font-bold text-[#06111f] transition hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <Navigation size={19} />
                    {gpsLoading ? 'Connecting GPS...' : 'Start GPS Tracking'}
                  </button>
                ) : (
                  <button
                    onClick={stopGpsTracking}
                    disabled={gpsLoading}
                    className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-500 px-5 py-4 font-bold text-white transition hover:bg-red-400 disabled:opacity-50"
                  >
                    <StopCircle size={19} />
                    {gpsLoading ? 'Stopping...' : 'Stop GPS Tracking'}
                  </button>
                )}

                <div className="mt-4 flex items-center gap-2 text-xs text-gray-500">
                  <ShieldCheck size={15} className="text-emerald-400" />
                  Only authenticated Ambulance Crew can update their location.
                </div>
              </div>

              {gpsMessage && (
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
                  {gpsMessage}
                </div>
              )}
              {gpsError && (
                <div className="rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
                  <div className="flex items-start gap-2">
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    {gpsError}
                  </div>
                </div>
              )}
            </div>

            <div className="rounded-xl border border-white/10 bg-[#0b1120] p-5">
              <div className="mb-4 flex items-center gap-2 text-cyan-400">
                <MapPin size={18} />
                <h4 className="font-semibold">Current GPS Coordinates</h4>
              </div>

              {gpsLocation ? (
                <div className="space-y-4">
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#111827] p-3">
                      <p className="text-xs text-gray-500">Latitude</p>
                      <p className="mt-2 break-all text-sm font-bold text-white">
                        {gpsLocation.latitude.toFixed(6)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#111827] p-3">
                      <p className="text-xs text-gray-500">Longitude</p>
                      <p className="mt-2 break-all text-sm font-bold text-white">
                        {gpsLocation.longitude.toFixed(6)}
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#111827] p-3">
                      <p className="text-xs text-gray-500">GPS Accuracy</p>
                      <p className="mt-2 text-sm font-bold text-cyan-400">
                        ±{gpsLocation.accuracy?.toFixed(1) || 'N/A'} m
                      </p>
                    </div>
                    <div className="rounded-xl bg-[#111827] p-3">
                      <p className="text-xs text-gray-500">Speed</p>
                      <p className="mt-2 text-sm font-bold text-white">
                        {getSpeed(gpsLocation.speed)}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-xl bg-[#111827] p-3">
                    <p className="text-xs text-gray-500">Heading / Direction</p>
                    <p className="mt-2 text-sm font-bold text-white">
                      {gpsLocation.heading !== null && gpsLocation.heading !== undefined
                        ? `${gpsLocation.heading.toFixed(1)}°`
                        : 'Unavailable'}
                    </p>
                  </div>

                  <div className="border-t border-white/10 pt-3">
                    <p className="text-xs text-gray-500">Last successful server update</p>
                    <p className="mt-1 text-sm font-semibold text-emerald-400">
                      {lastGpsUpdate
                        ? lastGpsUpdate.toLocaleTimeString()
                        : 'Waiting for first update...'}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex min-h-52 flex-col items-center justify-center text-center">
                  <LocateFixed size={42} className="mb-3 text-gray-600" />
                  <p className="font-semibold text-gray-300">GPS Location Not Available</p>
                  <p className="mt-2 max-w-xs text-xs leading-5 text-gray-500">
                    Press Start GPS Tracking and allow browser location permission.
                  </p>
                </div>
              )}
            </div>
          </div>

          <div className="border-t border-white/10 bg-cyan-500/5 px-5 py-3">
            <p className="text-xs leading-5 text-cyan-200/70">
              GPS updates are sent to the Django backend approximately every 5 seconds when new device location readings are available.
            </p>
          </div>
        </section>

        {/* STATISTICS */}
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Assigned', value: getCount('Ambulance Assigned'), icon: ClipboardList, color: 'text-blue-400' },
            { label: 'Picked Up', value: getCount('Picked Up'), icon: UserRound, color: 'text-amber-400' },
            { label: 'In Transit', value: getCount('In Transit'), icon: Navigation, color: 'text-cyan-400' },
            { label: 'Completed', value: getCount('Completed'), icon: CheckCircle2, color: 'text-emerald-400' },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div key={item.label} className="rounded-2xl border border-white/10 bg-[#111827] p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-gray-400">{item.label}</p>
                  <Icon size={21} className={item.color} />
                </div>
                <h3 className="mt-3 text-3xl font-bold">{item.value}</h3>
              </div>
            )
          })}
        </div>

        {/* REFERRAL LIST */}
        <section className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
          <div className="flex flex-col gap-4 border-b border-white/10 p-5 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <h3 className="text-lg font-bold">Patient Transfer Requests</h3>
              <p className="mt-1 text-sm text-gray-400">
                Your assigned ambulance transfer requests.
              </p>
            </div>
            <button
              onClick={loadReferrals}
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl border border-white/10 px-4 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? 'animate-spin' : ''} />
              {loading ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>

          <div className="flex flex-col gap-3 p-5 md:flex-row">
            <div className="relative flex-1">
              <Search size={18} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search patient, diagnosis or hospital..."
                className="w-full rounded-xl border border-white/10 bg-[#0b1120] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-gray-500 focus:border-cyan-500"
              />
            </div>
            <select
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none"
            >
              <option value="All">All Transfer Status</option>
              {transferSteps.map((step) => (
                <option key={step} value={step}>{step}</option>
              ))}
            </select>
          </div>

          <div className="space-y-4 p-5 pt-0">
            {loading && referrals.length === 0 ? (
              <div className="py-12 text-center text-gray-400">
                Loading transfer requests...
              </div>
            ) : filteredReferrals.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-white/10 py-14 text-center">
                <Ambulance size={38} className="mx-auto mb-3 text-gray-600" />
                <h4 className="font-semibold text-gray-300">No Transfer Requests Found</h4>
                <p className="mt-2 text-sm text-gray-500">
                  Assignments created for your ambulance will appear here.
                </p>
              </div>
            ) : (
              filteredReferrals.map((referral) => {
                const assignmentStatus = referral.assignment_status
                const nextStatus = getNextStatus(assignmentStatus)
                const progressIndex = getProgressIndex(assignmentStatus)
                const displayStatus = assignmentStatus === 'Assigned'
                  ? 'Ambulance Assigned'
                  : assignmentStatus

                return (
                  <div key={referral.assignment_id} className="rounded-2xl border border-white/10 bg-[#0b1120] p-5">
                    <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                      <div className="flex gap-4">
                        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-red-500/10 text-red-400">
                          <Ambulance size={24} />
                        </div>
                        <div>
                          <h4 className="text-lg font-bold">
                            {referral.patient_name || 'Unknown Patient'}
                          </h4>
                          <p className="mt-1 text-sm text-gray-400">
                            Referral #{referral.referral_id}
                          </p>
                          <p className="mt-1 text-xs text-gray-500">
                            Assignment #{referral.assignment_id}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${getStatusStyle(displayStatus)}`}>
                              {displayStatus}
                            </span>
                            <span className="rounded-full border border-red-500/20 bg-red-500/10 px-3 py-1 text-xs font-semibold text-red-400">
                              {referral.priority || 'Normal'} Priority
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="space-y-2 text-xs text-gray-500 lg:text-right">
                        <p className="flex items-center gap-2 lg:justify-end">
                          <CalendarDays size={15} className="text-cyan-400" />
                          Assigned: {formatDateTime(referral.created_at)}
                        </p>
                        <p className="flex items-center gap-2 lg:justify-end">
                          <Clock size={15} />
                          Last Updated: {referral.updated_at
                            ? formatDateTime(referral.updated_at)
                            : 'Not available'}
                        </p>
                      </div>
                    </div>

                    {/* REFERRAL DETAILS */}
                    <div className="mt-5 grid gap-4 border-t border-white/10 pt-5 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <p className="text-xs text-gray-500">Diagnosis</p>
                        <p className="mt-1 text-sm font-medium text-gray-200">
                          {referral.diagnosis || 'Not specified'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Specialty</p>
                        <p className="mt-1 text-sm font-medium text-gray-200">
                          {referral.specialty || 'Not specified'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Receiving Hospital</p>
                        <p className="mt-1 flex items-center gap-2 text-sm font-medium text-gray-200">
                          <MapPin size={15} className="text-cyan-400" />
                          {referral.receiving_hospital_name || 'Not specified'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Patient Phone</p>
                        <p className="mt-1 flex items-center gap-2 text-sm font-medium text-gray-200">
                          <Phone size={15} className="text-emerald-400" />
                          {referral.phone || 'Not provided'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Patient Age</p>
                        <p className="mt-1 text-sm font-medium text-gray-200">
                          {referral.age ? `${referral.age} years` : 'Not specified'}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-gray-500">Gender</p>
                        <p className="mt-1 text-sm font-medium text-gray-200">
                          {referral.gender || 'Not specified'}
                        </p>
                      </div>
                    </div>

                    {/* TRANSFER PROGRESS */}
                    <div className="mt-5 rounded-xl border border-white/10 bg-[#111827] p-4">
                      <p className="mb-4 text-sm font-semibold text-gray-300">
                        Transfer Progress
                      </p>
                      <div className="grid grid-cols-4 gap-2">
                        {transferSteps.map((step, index) => {
                          const isComplete = index <= progressIndex
                          return (
                            <div key={step}>
                              <div className={`mb-2 h-1.5 rounded-full ${
                                isComplete ? 'bg-cyan-400' : 'bg-gray-700'
                              }`} />
                              <p className={`text-center text-[10px] sm:text-xs ${
                                isComplete ? 'text-cyan-400' : 'text-gray-500'
                              }`}>
                                {step}
                              </p>
                            </div>
                          )
                        })}
                      </div>
                    </div>

                    {/* UPDATE STATUS */}
                    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                      <div className="flex items-center gap-2 text-xs text-gray-500">
                        <AlertCircle size={15} />
                        Update status after completing each transfer step.
                      </div>
                      {nextStatus ? (
                        <button
                          onClick={() => updateTransferStatus(referral.assignment_id, nextStatus)}
                          disabled={updatingId === referral.assignment_id}
                          className="rounded-xl bg-cyan-500 px-5 py-3 text-sm font-bold text-[#06111f] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {updatingId === referral.assignment_id
                            ? 'Updating...'
                            : `Mark as ${nextStatus}`}
                        </button>
                      ) : (
                        <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 px-5 py-3 text-sm font-semibold text-emerald-400">
                          <CheckCircle2 size={18} />
                          Transfer Completed
                        </div>
                      )}
                    </div>
                  </div>
                )
              })
            )}
          </div>
        </section>

        {/* GPS NOTICE */}
        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4 text-sm text-amber-300">
          <p className="font-semibold">GPS Tracking Information</p>
          <p className="mt-1 leading-6 text-amber-200/70">
            Device GPS coordinates are collected only after permission is granted and tracking is started. Location updates are stored in the Django database.
          </p>
        </div>
      </main>
    </div>
  )
}

export default AmbulanceCrewDashboard