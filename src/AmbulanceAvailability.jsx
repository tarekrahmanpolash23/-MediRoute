import { useEffect, useState } from 'react'
import {
  Ambulance,
  RefreshCw,
  Phone,
  UserRound,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

function AmbulanceAvailability() {
  const [crews, setCrews] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const loadCrews = async () => {
    try {
      setError('')

      const token = localStorage.getItem('medroute-access')

      const response = await fetch(`${API_URL}/ambulance/crew/`, {
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.message || data.detail || 'Could not load ambulance information.'
        )
      }

      setCrews(data.crews || data.ambulances || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadCrews()

    const interval = setInterval(loadCrews, 15000)

    return () => clearInterval(interval)
  }, [])

  const isAvailable = (crew) => {
    const value = crew.availability ?? crew.is_available ?? crew.available

    if (typeof value === 'boolean') return value

    return String(value).toLowerCase() === 'available'
  }

  const availableCrews = crews.filter(isAvailable)
  const busyCrews = crews.filter(crew => !isAvailable(crew))

  const CrewCard = ({ crew }) => {
    const available = isAvailable(crew)

    const fullName =
      crew.full_name ||
      `${crew.first_name || ''} ${crew.last_name || ''}`.trim() ||
      crew.username ||
      'Ambulance Crew'

    return (
      <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 transition hover:border-cyan-500/30">

        <div className="flex items-start justify-between gap-3">

          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-500/10 p-3 text-cyan-400">
              <Ambulance size={25} />
            </div>

            <div>
              <h3 className="font-semibold text-white">
                {fullName}
              </h3>

              <p className="mt-1 text-xs text-gray-500">
                Crew ID: {crew.id}
              </p>
            </div>
          </div>

          <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
            available
              ? 'bg-emerald-500/10 text-emerald-400'
              : 'bg-red-500/10 text-red-400'
          }`}>
            {available ? 'Available' : 'Busy'}
          </span>

        </div>

        <div className="mt-5 space-y-4 border-t border-white/10 pt-4">

          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-gray-400">
              <Ambulance size={16} />
              Vehicle Number
            </span>

            <span className="font-medium text-white">
              {crew.ambulance_vehicle_number || 'Not provided'}
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-gray-400">
              <Phone size={16} />
              Phone
            </span>

            <span className="text-white">
              {crew.phone || 'Not provided'}
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-gray-400">
              <UserRound size={16} />
              Username
            </span>

            <span className="text-white">
              {crew.username || 'N/A'}
            </span>
          </div>

          <div className="flex items-center justify-between text-sm">
            <span className="flex items-center gap-2 text-gray-400">
              <Clock size={16} />
              Assignment
            </span>

            <span className="text-white">
              {crew.active_referral
                ? `Referral #${crew.active_referral}`
                : 'No active referral'}
            </span>
          </div>

        </div>

        <div className={`mt-5 flex items-center gap-2 rounded-xl p-3 text-xs ${
          available
            ? 'bg-emerald-500/10 text-emerald-400'
            : 'bg-red-500/10 text-red-400'
        }`}>
          {available
            ? <CheckCircle2 size={16} />
            : <AlertCircle size={16} />
          }

          {available
            ? 'This ambulance crew is available for assignment.'
            : 'This ambulance crew is currently occupied.'
          }
        </div>

      </div>
    )
  }

  return (
    <div className="space-y-6">

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">

        <div>
          <h1 className="text-2xl font-bold text-white">
            Ambulance Availability
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Monitor available and occupied ambulance crews.
          </p>
        </div>

        <button
          onClick={loadCrews}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-[#07111f] transition hover:bg-cyan-400 disabled:opacity-50"
        >
          <RefreshCw
            size={17}
            className={loading ? 'animate-spin' : ''}
          />
          Refresh
        </button>

      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle size={18} />
          {error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5">
          <p className="text-sm text-gray-400">Total Ambulance Crews</p>
          <h2 className="mt-3 text-3xl font-bold text-white">
            {crews.length}
          </h2>
        </div>

        <div className="rounded-2xl border border-emerald-500/20 bg-[#111827] p-5">
          <p className="text-sm text-emerald-400">Available</p>
          <h2 className="mt-3 text-3xl font-bold text-emerald-400">
            {availableCrews.length}
          </h2>
        </div>

        <div className="rounded-2xl border border-red-500/20 bg-[#111827] p-5">
          <p className="text-sm text-red-400">Busy</p>
          <h2 className="mt-3 text-3xl font-bold text-red-400">
            {busyCrews.length}
          </h2>
        </div>

      </div>

      {loading && crews.length === 0 ? (

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-10 text-center">
          <RefreshCw size={30} className="mx-auto animate-spin text-cyan-400" />
          <p className="mt-3 text-sm text-gray-400">
            Loading ambulance information...
          </p>
        </div>

      ) : (

        <>
          <section className="space-y-4">

            <div className="flex items-center gap-2">
              <CheckCircle2 size={20} className="text-emerald-400" />
              <h2 className="text-lg font-semibold text-white">
                Available Ambulances ({availableCrews.length})
              </h2>
            </div>

            {availableCrews.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {availableCrews.map(crew => (
                  <CrewCard key={crew.id} crew={crew} />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#111827] p-6 text-center text-sm text-gray-400">
                No available ambulance crews right now.
              </div>
            )}

          </section>

          <section className="space-y-4">

            <div className="flex items-center gap-2">
              <AlertCircle size={20} className="text-red-400" />
              <h2 className="text-lg font-semibold text-white">
                Busy Ambulances ({busyCrews.length})
              </h2>
            </div>

            {busyCrews.length > 0 ? (
              <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {busyCrews.map(crew => (
                  <CrewCard key={crew.id} crew={crew} />
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#111827] p-6 text-center text-sm text-gray-400">
                No busy ambulance crews.
              </div>
            )}

          </section>
        </>
      )}

      <p className="text-center text-xs text-gray-500">
        Ambulance availability refreshes automatically every 15 seconds.
      </p>

    </div>
  )
}

export default AmbulanceAvailability