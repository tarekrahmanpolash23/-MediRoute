
import { useEffect, useState } from 'react'

import {
  HeartPulse,
  Search,
  UserRound,
  Phone,
  MapPin,
  Clock,
  CheckCircle2,
  Activity,
  LogOut,
  ClipboardList,
  Ambulance,
  Hospital,
  AlertCircle,
  RefreshCw,
  Loader2,
  CalendarDays,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const transferSteps = [
  'Ambulance Assigned',
  'Picked Up',
  'In Transit',
  'Completed',
]

function PatientAttendantDashboard({ user, onLogout }) {
  const registeredPhone = user?.phone || ''

  const [phone, setPhone] = useState(registeredPhone)
  const [searchedPhone, setSearchedPhone] = useState('')
  const [referrals, setReferrals] = useState([])

  const [searched, setSearched] = useState(false)
  const [loading, setLoading] = useState(false)

  const [error, setError] = useState('')
  const [lastUpdated, setLastUpdated] = useState('')
  const [currentTime, setCurrentTime] = useState(new Date())

  // ==========================================
  // LIVE BANGLADESH CLOCK
  // ==========================================

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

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

  // ==========================================
  // FORMAT DATE AND TIME
  // ==========================================

  const formatDateTime = (dateValue) => {
    if (!dateValue) return 'Not available'

    const date = new Date(dateValue)

    if (Number.isNaN(date.getTime())) {
      return 'Not available'
    }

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

  // ==========================================
  // AUTHENTICATION TOKEN
  // ==========================================

  const getToken = () => {
    return localStorage.getItem('medroute-access')
  }

  // ==========================================
  // SAFE JSON RESPONSE HANDLER
  // ==========================================

  const readResponse = async (response) => {
    const responseText = await response.text()

    if (!responseText) {
      return {}
    }

    try {
      return JSON.parse(responseText)
    } catch {
      throw new Error(
        `Server returned an invalid response. HTTP Status: ${response.status}. Please check the Django API endpoint.`
      )
    }
  }

  // ==========================================
  // SEARCH PATIENT REFERRALS
  // ==========================================

  const handleSearch = async (e) => {
    if (e) {
      e.preventDefault()
    }

    const cleanPhone = phone.trim()

    if (!cleanPhone) {
      setError('Please enter your registered mobile number.')
      return
    }

    if (!registeredPhone) {
      setError(
        'Your account does not have a registered phone number. Please contact the administrator.'
      )
      return
    }

    if (cleanPhone !== registeredPhone) {
      setError(
        'You can only track referrals linked to your registered phone number.'
      )
      return
    }

    const token = getToken()

    if (!token) {
      setError('Login session expired. Please sign in again.')
      return
    }

    setLoading(true)
    setError('')
    setSearched(true)
    setReferrals([])
    setSearchedPhone(cleanPhone)

    try {
      // Django URL:
      // path('patient/track/<str:phone>/')

      const response = await fetch(
        `${API_URL}/patient/track/${encodeURIComponent(cleanPhone)}/`,
        {
          method: 'GET',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
        }
      )

      const data = await readResponse(response)

      if (response.status === 401) {
        throw new Error(
          'Your session has expired. Please sign in again.'
        )
      }

      if (response.status === 403) {
        throw new Error(
          'You do not have permission to access this referral information.'
        )
      }

      if (response.status === 404) {
        throw new Error(
          data.message ||
          'Patient tracking endpoint or referral record was not found.'
        )
      }

      if (!response.ok) {
        throw new Error(
          data.message ||
          data.detail ||
          'Unable to retrieve referral information.'
        )
      }

      if (!Array.isArray(data.referrals)) {
        throw new Error(
          data.message ||
          'Invalid referral information received from the server.'
        )
      }

      setReferrals(data.referrals)

      setLastUpdated(
        new Intl.DateTimeFormat('en-US', {
          timeZone: 'Asia/Dhaka',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        }).format(new Date())
      )

    } catch (err) {
      console.error('Patient referral search error:', err)

      setError(
        err.message || 'Something went wrong while searching.'
      )

      setReferrals([])

    } finally {
      setLoading(false)
    }
  }

  // ==========================================
  // REFERRAL STATUS STYLE
  // ==========================================

  const getReferralStyle = (status) => {
    const styles = {
      Pending:
        'border-amber-500/20 bg-amber-500/10 text-amber-400',

      Accepted:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',

      Declined:
        'border-red-500/20 bg-red-500/10 text-red-400',

      'Ambulance Assigned':
        'border-blue-500/20 bg-blue-500/10 text-blue-400',

      'Picked Up':
        'border-amber-500/20 bg-amber-500/10 text-amber-400',

      'In Transit':
        'border-cyan-500/20 bg-cyan-500/10 text-cyan-400',

      Completed:
        'border-emerald-500/20 bg-emerald-500/10 text-emerald-400',

      Cancelled:
        'border-red-500/20 bg-red-500/10 text-red-400',
    }

    return (
      styles[status] ||
      'border-gray-500/20 bg-gray-500/10 text-gray-400'
    )
  }

  // ==========================================
  // TRANSFER STATUS INDEX
  // ==========================================

  const getTransferIndex = (status) => {
    if (status === 'Accepted') return -1

    return transferSteps.indexOf(status)
  }

  // ==========================================
  // STATUS MESSAGE
  // ==========================================

  const getStatusMessage = (status) => {
    const messages = {
      Pending:
        'Your referral is waiting for hospital confirmation.',

      Accepted:
        'Your referral has been accepted by the receiving hospital. Ambulance assignment is pending.',

      Declined:
        'Your referral was declined. Please contact the referring hospital.',

      'Ambulance Assigned':
        'An ambulance has been assigned for your transfer.',

      'Picked Up':
        'The ambulance has picked up the patient.',

      'In Transit':
        'The patient is currently in transit to the receiving hospital.',

      Completed:
        'The patient transfer has been completed successfully.',

      Cancelled:
        'This referral has been cancelled. Please contact the hospital.',
    }

    return (
      messages[status] ||
      'Referral status is being updated.'
    )
  }

  // ==========================================
  // CHECK TRANSFER STARTED
  // ==========================================

  const isTransferStarted = (status) => {
    return [
      'Accepted',
      'Ambulance Assigned',
      'Picked Up',
      'In Transit',
      'Completed',
    ].includes(status)
  }

  // ==========================================
  // MAIN UI
  // ==========================================

  return (
    <div className="min-h-screen bg-[#0b1120] text-white">

      {/* HEADER */}

      <header className="border-b border-white/10 bg-[#111827]">

        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-4">

          <div className="flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
              <HeartPulse size={26} />
            </div>

            <div>
              <h1 className="text-xl font-bold">
                MediRoute
              </h1>

              <p className="text-xs text-gray-400">
                Patient Portal
              </p>
            </div>

          </div>

          <div className="flex flex-wrap items-center gap-4">

            {/* BANGLADESH CLOCK */}

            <div className="hidden rounded-xl border border-white/10 bg-[#0b1120] px-4 py-2 text-right sm:block">

              <p className="flex items-center justify-end gap-2 text-xs text-gray-400">
                <CalendarDays size={13} className="text-cyan-400" />
                {bangladeshDate}
              </p>

              <p className="mt-1 flex items-center justify-end gap-2 text-sm font-bold text-cyan-400">
                <Clock size={14} />
                {bangladeshTime}
              </p>

              <p className="text-[10px] text-gray-500">
                Bangladesh Standard Time
              </p>

            </div>

            <div className="hidden text-right sm:block">

              <p className="text-sm font-semibold">
                {user?.username || 'Patient / Attendant'}
              </p>

              <p className="text-xs text-gray-400">
                Patient Account
              </p>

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

      <main className="mx-auto max-w-6xl space-y-8 px-5 py-8">

        {/* WELCOME */}

        <section>

          <div className="mb-2 flex items-center gap-2 text-sm text-cyan-400">
            <Activity size={17} />
            Patient & Attendant Portal
          </div>

          <h2 className="text-3xl font-bold">
            Track Your Referral
          </h2>

          <p className="mt-2 text-gray-400">
            Check your hospital referral and patient transfer progress.
          </p>

        </section>

        {/* SEARCH */}

        <section className="rounded-2xl border border-white/10 bg-[#111827] p-6">

          <div className="mb-5 flex items-center gap-3">

            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
              <Search size={22} />
            </div>

            <div>
              <h3 className="font-bold">
                Find Your Referral
              </h3>

              <p className="text-sm text-gray-400">
                Search using your registered mobile number.
              </p>
            </div>

          </div>

          <form
            onSubmit={handleSearch}
            className="flex flex-col gap-3 sm:flex-row"
          >

            <div className="relative flex-1">

              <Phone
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
              />

              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="Enter your registered mobile number"
                className="w-full rounded-xl border border-white/10 bg-[#0b1120] py-3 pl-10 pr-4 text-white outline-none placeholder:text-gray-500 focus:border-cyan-500"
              />

            </div>

            <button
              type="submit"
              disabled={loading}
              className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-6 py-3 font-bold text-[#06111f] transition hover:bg-cyan-400 disabled:cursor-not-allowed disabled:opacity-60"
            >

              {loading ? (
                <>
                  <Loader2 size={18} className="animate-spin" />
                  Searching...
                </>
              ) : (
                <>
                  <Search size={18} />
                  Search Referral
                </>
              )}

            </button>

          </form>

          {user?.role === 'Patient / Attendant' && (

            <p className="mt-3 text-xs text-gray-500">
              Registered number: {registeredPhone || 'Not available'}
            </p>

          )}

          {error && (

            <div className="mt-4 flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-3 text-sm text-red-300">

              <AlertCircle size={18} className="mt-0.5 shrink-0" />

              <span>{error}</span>

            </div>

          )}

        </section>

        {/* RESULTS */}

        {searched && !error && (

          <section>

            <div className="mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">

              <div>

                <h3 className="text-xl font-bold">
                  Referral Results
                </h3>

                <p className="mt-1 text-sm text-gray-400">
                  Mobile number: {searchedPhone}
                </p>

                {lastUpdated && (

                  <p className="mt-1 flex items-center gap-2 text-xs text-gray-500">
                    <Clock size={13} />
                    Last updated: {lastUpdated}
                  </p>

                )}

              </div>

              <div className="flex items-center gap-3">

                <span className="rounded-full bg-cyan-500/10 px-3 py-1 text-sm text-cyan-400">
                  {referrals.length} Found
                </span>

                <button
                  onClick={() => handleSearch()}
                  disabled={loading}
                  className="flex items-center gap-2 rounded-lg border border-white/10 px-3 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50"
                >

                  <RefreshCw
                    size={15}
                    className={loading ? 'animate-spin' : ''}
                  />

                  Refresh

                </button>

              </div>

            </div>

            {referrals.length === 0 ? (

              <div className="rounded-2xl border border-dashed border-white/10 bg-[#111827] py-14 text-center">

                <ClipboardList
                  size={40}
                  className="mx-auto mb-3 text-gray-600"
                />

                <h4 className="font-semibold text-gray-300">
                  No Referral Found
                </h4>

                <p className="mt-2 text-sm text-gray-500">
                  No referral records are linked to this mobile number.
                </p>

              </div>

            ) : (

              <div className="space-y-5">

                {referrals.map((referral) => {

                  const transferStatus = referral.status

                  const transferIndex =
                    getTransferIndex(transferStatus)

                  return (

                    <article
                      key={referral.id}
                      className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]"
                    >

                      {/* PATIENT INFO */}

                      <div className="flex flex-col gap-4 border-b border-white/10 p-5 sm:flex-row sm:items-center sm:justify-between">

                        <div className="flex items-center gap-3">

                          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400">
                            <UserRound size={24} />
                          </div>

                          <div>

                            <h4 className="text-lg font-bold">
                              {referral.patient_name || 'Patient'}
                            </h4>

                            <p className="text-sm text-gray-400">
                              Referral #{referral.id}
                            </p>

                          </div>

                        </div>

                        <span
                          className={`w-fit rounded-full border px-4 py-2 text-xs font-bold ${getReferralStyle(referral.status)}`}
                        >
                          {referral.status}
                        </span>

                      </div>

                      <div className="space-y-6 p-5">

                        {/* DATE AND TIME */}

                        <div className="grid gap-3 rounded-xl border border-white/10 bg-[#0b1120] p-4 sm:grid-cols-2">

                          <div>

                            <p className="flex items-center gap-2 text-xs text-gray-500">
                              <CalendarDays size={15} className="text-cyan-400" />
                              Referral Submitted
                            </p>

                            <p className="mt-2 text-sm font-semibold text-gray-200">
                              {formatDateTime(referral.created_at)}
                            </p>

                          </div>

                          <div>

                            <p className="flex items-center gap-2 text-xs text-gray-500">
                              <Clock size={15} className="text-cyan-400" />
                              Last Updated
                            </p>

                            <p className="mt-2 text-sm font-semibold text-gray-200">
                              {formatDateTime(referral.updated_at)}
                            </p>

                          </div>

                        </div>

                        {/* PATIENT DETAILS */}

                        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">

                          <div>

                            <p className="text-xs text-gray-500">
                              Age / Gender
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {referral.age || 'N/A'} / {referral.gender || 'N/A'}
                            </p>

                          </div>

                          <div>

                            <p className="text-xs text-gray-500">
                              Diagnosis
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {referral.diagnosis || 'Not specified'}
                            </p>

                          </div>

                          <div>

                            <p className="text-xs text-gray-500">
                              Specialty
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {referral.specialty || 'Not specified'}
                            </p>

                          </div>

                          <div>

                            <p className="text-xs text-gray-500">
                              Priority
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {referral.priority || 'Not specified'}
                            </p>

                          </div>

                          <div>

                            <p className="text-xs text-gray-500">
                              Mobile Number
                            </p>

                            <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                              <Phone size={15} className="text-cyan-400" />
                              {referral.phone || searchedPhone}
                            </p>

                          </div>

                          <div>

                            <p className="text-xs text-gray-500">
                              ICU Required
                            </p>

                            <p className="mt-1 text-sm font-semibold">
                              {referral.requires_icu ? 'Yes' : 'No'}
                            </p>

                          </div>

                          <div className="sm:col-span-2 lg:col-span-3">

                            <p className="text-xs text-gray-500">
                              Referring Hospital
                            </p>

                            <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                              <Hospital size={16} className="text-cyan-400" />
                              {referral.referring_hospital_name || 'Not specified'}
                            </p>

                          </div>

                          <div className="sm:col-span-2 lg:col-span-3">

                            <p className="text-xs text-gray-500">
                              Receiving Hospital
                            </p>

                            <p className="mt-1 flex items-center gap-2 text-sm font-semibold">
                              <Hospital size={16} className="text-cyan-400" />
                              {referral.receiving_hospital_name || 'Not assigned yet'}
                            </p>

                          </div>

                        </div>

                        {/* HOSPITAL STATUS */}

                        <div className="rounded-xl border border-white/10 bg-[#0b1120] p-4">

                          <div className="mb-4 flex items-center gap-2">

                            <ClipboardList size={18} className="text-cyan-400" />

                            <h5 className="font-semibold">
                              Hospital Referral Status
                            </h5>

                          </div>

                          <div className="flex items-start gap-3">

                            {transferStatus === 'Accepted' ||
                            (
                              isTransferStarted(transferStatus) &&
                              transferStatus !== 'Declined' &&
                              transferStatus !== 'Cancelled'
                            ) ? (

                              <CheckCircle2 className="shrink-0 text-emerald-400" />

                            ) : transferStatus === 'Declined' ||
                              transferStatus === 'Cancelled' ? (

                              <AlertCircle className="shrink-0 text-red-400" />

                            ) : (

                              <Clock className="shrink-0 text-amber-400" />

                            )}

                            <p className="text-sm text-gray-300">
                              {getStatusMessage(transferStatus)}
                            </p>

                          </div>

                        </div>

                        {/* AMBULANCE PROGRESS */}

                        {isTransferStarted(transferStatus) && (

                          <div className="rounded-xl border border-white/10 bg-[#0b1120] p-4">

                            <div className="mb-5 flex items-center gap-2">

                              <Ambulance size={20} className="text-cyan-400" />

                              <h5 className="font-semibold">
                                Ambulance Transfer Progress
                              </h5>

                            </div>

                            <div className="grid grid-cols-4 gap-2">

                              {transferSteps.map((step, index) => {

                                const completed =
                                  index <= transferIndex

                                return (

                                  <div key={step}>

                                    <div
                                      className={`mb-3 h-2 rounded-full ${
                                        completed
                                          ? 'bg-cyan-400'
                                          : 'bg-gray-700'
                                      }`}
                                    />

                                    <p
                                      className={`text-center text-[10px] sm:text-xs ${
                                        completed
                                          ? 'text-cyan-400'
                                          : 'text-gray-500'
                                      }`}
                                    >
                                      {step}
                                    </p>

                                  </div>

                                )
                              })}

                            </div>

                            <div className="mt-5 flex items-center gap-3 rounded-xl bg-cyan-500/5 p-3">

                              <MapPin size={19} className="text-cyan-400" />

                              <div>

                                <p className="text-xs text-gray-500">
                                  Current Transfer Status
                                </p>

                                <p className="mt-1 text-sm font-bold text-cyan-400">
                                  {transferStatus}
                                </p>

                              </div>

                            </div>

                          </div>

                        )}

                        {/* DECLINED / CANCELLED */}

                        {(transferStatus === 'Declined' ||
                          transferStatus === 'Cancelled') && (

                          <div className="rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-300">
                            Please contact the referring doctor or hospital for further assistance.
                          </div>

                        )}

                        {/* NOTES */}

                        {referral.notes && (

                          <div className="rounded-xl border border-white/10 bg-[#0b1120] p-4">

                            <p className="text-xs text-gray-500">
                              Additional Notes
                            </p>

                            <p className="mt-2 text-sm text-gray-300">
                              {referral.notes}
                            </p>

                          </div>

                        )}

                      </div>

                    </article>

                  )
                })}

              </div>

            )}

          </section>

        )}

        {/* LOADING */}

        {loading && (

          <div className="flex items-center justify-center gap-3 py-6 text-cyan-400">

            <Loader2 size={22} className="animate-spin" />

            Loading referral information...

          </div>

        )}

        {/* INFORMATION */}

        <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">

          <div className="flex items-center gap-2 text-amber-300">

            <AlertCircle size={18} />

            <p className="font-semibold">
              Demo Environment
            </p>

          </div>

          <p className="mt-2 text-sm text-amber-200/70">
            Referral information is retrieved from the MediRoute Django backend.
            Patient access is restricted to the registered phone number.
            Live GPS tracking and real-time ambulance location will be connected
            through the mapping and GPS integration.
          </p>

        </div>

      </main>

    </div>
  )
}

export default PatientAttendantDashboard