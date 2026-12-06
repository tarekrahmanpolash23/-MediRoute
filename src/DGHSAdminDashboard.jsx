import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'

import {
  ShieldCheck,
  Building2,
  ClipboardList,
  BedDouble,
  Ambulance,
  Activity,
  Clock,
  CheckCircle2,
  XCircle,
  RefreshCw,
  MapPin,
  TrendingUp,
  LogOut,
  Loader2,
  AlertCircle,
  Search,
  CalendarDays,
  UserPlus,
  Phone,
  Truck,
  UserCheck,
} from 'lucide-react'

import AmbulanceLiveMap from './AmbulanceLiveMap'
import HospitalManagement from './HospitalManagement'
import HospitalResourceExchange from './HospitalResourceExchange'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

// =====================================================
// DATE FORMATTER
// =====================================================

function formatDateTime(dateValue) {
  if (!dateValue) return 'Not available'

  const date = new Date(dateValue)

  if (Number.isNaN(date.getTime())) {
    return 'Not available'
  }

  return new Intl.DateTimeFormat('en-BD', {
    timeZone: 'Asia/Dhaka',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  }).format(date)
}

// =====================================================
// STAT CARD
// =====================================================

function StatCard({ title, value, subtitle, icon: Icon, color }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-white/10 bg-[#151b29] p-5"
    >
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-slate-400">{title}</p>

          <h2 className="mt-2 text-3xl font-bold text-white">
            {value}
          </h2>

          <p className="mt-2 text-xs text-slate-500">
            {subtitle}
          </p>
        </div>

        <div className={`rounded-xl p-3 ${color}`}>
          <Icon size={23} />
        </div>
      </div>
    </motion.div>
  )
}

// =====================================================
// STATUS BADGE
// =====================================================

function StatusBadge({ status }) {
  const styles = {
    Pending: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
    Accepted: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
    Declined: 'bg-red-500/10 text-red-400 border-red-500/20',

    'Ambulance Assigned':
      'bg-blue-500/10 text-blue-400 border-blue-500/20',

    Assigned: 'bg-blue-500/10 text-blue-400 border-blue-500/20',

    'Picked Up': 'bg-cyan-500/10 text-cyan-400 border-cyan-500/20',

    'In Transit': 'bg-purple-500/10 text-purple-400 border-purple-500/20',

    Completed:
      'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',

    Cancelled: 'bg-red-500/10 text-red-400 border-red-500/20',
  }

  return (
    <span
      className={`inline-flex rounded-full border px-3 py-1 text-xs font-medium ${
        styles[status] ||
        'border-slate-500/20 bg-slate-500/10 text-slate-400'
      }`}
    >
      {status || 'Unknown'}
    </span>
  )
}

// =====================================================
// MAIN DASHBOARD
// =====================================================

export default function DGHSAdminDashboard({ user, onLogout }) {
  const [hospitals, setHospitals] = useState([])
  const [referrals, setReferrals] = useState([])
  const [assignments, setAssignments] = useState([])
  const [ambulanceCrews, setAmbulanceCrews] = useState([])

  const [search, setSearch] = useState('')
  const [crewIds, setCrewIds] = useState({})

  const [loading, setLoading] = useState(true)
  const [assigning, setAssigning] = useState(null)

  const [error, setError] = useState('')
  const [assignmentMessage, setAssignmentMessage] = useState('')
  const [assignmentError, setAssignmentError] = useState('')

  // Crew approval states
  const [approvingCrew, setApprovingCrew] = useState(null)
  const [approvalMessage, setApprovalMessage] = useState('')
  const [approvalError, setApprovalError] = useState('')

  const [lastUpdated, setLastUpdated] = useState(new Date())
  const [currentTime, setCurrentTime] = useState(new Date())

  // ===================================================
  // LIVE BANGLADESH CLOCK
  // ===================================================

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  const liveBangladeshTime = formatDateTime(currentTime)

  // ===================================================
  // LOAD DASHBOARD DATA
  // ===================================================

  const loadDashboard = async () => {
    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setError('Login session expired. Please sign in again.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      const headers = {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      }

      const [
        hospitalResponse,
        referralResponse,
        assignmentResponse,
        crewResponse,
      ] = await Promise.all([
        fetch(`${API_URL}/hospitals/`, {
          method: 'GET',
          headers,
        }),

        fetch(`${API_URL}/referrals/`, {
          method: 'GET',
          headers,
        }),

        fetch(`${API_URL}/ambulance/assignments/`, {
          method: 'GET',
          headers,
        }),

        fetch(`${API_URL}/ambulance/crew/`, {
          method: 'GET',
          headers,
        }),
      ])

      const responses = [
        hospitalResponse,
        referralResponse,
        assignmentResponse,
        crewResponse,
      ]

      if (responses.some((response) => response.status === 401)) {
        throw new Error(
          'Your session has expired. Please sign in again.'
        )
      }

      if (responses.some((response) => response.status === 403)) {
        throw new Error(
          'DGHS Admin permission is required to access this dashboard.'
        )
      }

      const hospitalData = await hospitalResponse.json()
      const referralData = await referralResponse.json()
      const assignmentData = await assignmentResponse.json()
      const crewData = await crewResponse.json()

      if (!hospitalResponse.ok) {
        throw new Error(
          hospitalData.message || 'Unable to load hospital information.'
        )
      }

      if (!referralResponse.ok) {
        throw new Error(
          referralData.message || 'Unable to load referral information.'
        )
      }

      if (!assignmentResponse.ok) {
        throw new Error(
          assignmentData.message || 'Unable to load ambulance assignments.'
        )
      }

      if (!crewResponse.ok) {
        throw new Error(
          crewData.message || 'Unable to load ambulance crews.'
        )
      }

      setHospitals(hospitalData.hospitals || [])
      setReferrals(referralData.referrals || [])
      setAssignments(assignmentData.assignments || [])
      setAmbulanceCrews(crewData.crews || [])

      setLastUpdated(new Date())

    } catch (err) {
      setError(
        err.message ||
        'Something went wrong while loading dashboard.'
      )
    } finally {
      setLoading(false)
    }
  }

  // ===================================================
  // INITIAL LOAD
  // ===================================================

  useEffect(() => {
    loadDashboard()
  }, [])

  // ===================================================
  // AMBULANCE CREW APPROVAL
  // ===================================================

  const handleCrewApproval = async (crewId, isApproved) => {
    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setApprovalError('Session expired. Please sign in again.')
      return
    }

    setApprovingCrew(crewId)
    setApprovalMessage('')
    setApprovalError('')

    try {
      const response = await fetch(
        `${API_URL}/ambulance/crew/${crewId}/approval/`,
        {
          method: 'PATCH',
          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            is_approved: isApproved,
          }),
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        throw new Error('Session expired. Please sign in again.')
      }

      if (response.status === 403) {
        throw new Error('Only DGHS Admin can approve ambulance crews.')
      }

      if (!response.ok) {
        throw new Error(
          data.message ||
          data.detail ||
          data.error ||
          'Crew approval request failed.'
        )
      }

      setApprovalMessage(
        isApproved
          ? 'Ambulance crew approved successfully!'
          : 'Ambulance crew approval status updated.'
      )

      await loadDashboard()

    } catch (err) {
      setApprovalError(
        err.message || 'Something went wrong during crew approval.'
      )
    } finally {
      setApprovingCrew(null)
    }
  }

  // ===================================================
  // ASSIGN AMBULANCE
  // ===================================================

  const handleAssignAmbulance = async (referral) => {
    setAssignmentMessage('')
    setAssignmentError('')

    const crewId = Number(crewIds[referral.id])

    if (!crewId || crewId <= 0) {
      setAssignmentError(
        'Please select an available Ambulance Crew.'
      )
      return
    }

    const selectedCrew = ambulanceCrews.find(
      (crew) => crew.id === crewId
    )

    if (
      !selectedCrew ||
      !selectedCrew.is_available ||
      !selectedCrew.is_approved
    ) {
      setAssignmentError(
        'Selected ambulance crew is unavailable or not approved. Please select another crew.'
      )
      return
    }

    if (referral.status !== 'Accepted') {
      setAssignmentError(
        'Only accepted referrals can receive an ambulance assignment.'
      )
      return
    }

    const existingActiveAssignment = assignments.find(
      (assignment) =>
        assignment.referral === referral.id &&
        !['Completed', 'Cancelled'].includes(assignment.status)
    )

    if (existingActiveAssignment) {
      setAssignmentError(
        'This referral already has an active ambulance assignment.'
      )
      return
    }

    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setAssignmentError(
        'Your login session has expired. Please sign in again.'
      )
      return
    }

    setAssigning(referral.id)

    try {
      const response = await fetch(
        `${API_URL}/ambulance/assignments/`,
        {
          method: 'POST',

          headers: {
            Authorization: `Bearer ${token}`,
            'Content-Type': 'application/json',
          },

          body: JSON.stringify({
            referral: referral.id,
            ambulance_crew: crewId,
            notes: 'Ambulance assigned by DGHS Admin',
          }),
        }
      )

      const data = await response.json()

      if (response.status === 401) {
        throw new Error('Session expired. Please sign in again.')
      }

      if (!response.ok) {
        throw new Error(
          data.message ||
          data.detail ||
          'Unable to assign ambulance.'
        )
      }

      setAssignmentMessage(
        `Ambulance successfully assigned to ${referral.patient_name}.`
      )

      setCrewIds((previous) => ({
        ...previous,
        [referral.id]: '',
      }))

      await loadDashboard()

    } catch (err) {
      setAssignmentError(
        err.message || 'Ambulance assignment failed.'
      )
    } finally {
      setAssigning(null)
    }
  }

  // ===================================================
  // CREW FILTERS
  // ===================================================

  const pendingCrews = ambulanceCrews.filter(
    (crew) => crew.is_approved === false
  )

  const approvedCrews = ambulanceCrews.filter(
    (crew) => crew.is_approved === true
  )

  const availableCrews = approvedCrews.filter(
    (crew) => crew.is_available
  )

  const busyCrews = approvedCrews.filter(
    (crew) => !crew.is_available
  )

  // ===================================================
  // HOSPITAL STATISTICS
  // ===================================================

  const totalBeds = hospitals.reduce(
    (sum, hospital) =>
      sum + (Number(hospital.total_beds) || 0),
    0
  )

  const availableBeds = hospitals.reduce(
    (sum, hospital) =>
      sum + (Number(hospital.available_beds) || 0),
    0
  )

  const totalICUBeds = hospitals.reduce(
    (sum, hospital) =>
      sum + (Number(hospital.total_icu_beds) || 0),
    0
  )

  const availableICUBeds = hospitals.reduce(
    (sum, hospital) =>
      sum + (Number(hospital.available_icu_beds) || 0),
    0
  )

  // ===================================================
  // REFERRAL STATISTICS
  // ===================================================

  const pending = referrals.filter(
    (referral) => referral.status === 'Pending'
  ).length

  const accepted = referrals.filter(
    (referral) => referral.status === 'Accepted'
  ).length

  const declined = referrals.filter(
    (referral) => referral.status === 'Declined'
  ).length

  const activeTransfers = referrals.filter(
    (referral) =>
      [
        'Ambulance Assigned',
        'Picked Up',
        'In Transit',
      ].includes(referral.status)
  ).length

  const completedTransfers = referrals.filter(
    (referral) => referral.status === 'Completed'
  ).length

  const activeAssignments = assignments.filter(
    (assignment) =>
      !['Completed', 'Cancelled'].includes(assignment.status)
  )

  const completedAssignments = assignments.filter(
    (assignment) => assignment.status === 'Completed'
  ).length

  // ===================================================
  // COMPLETION RATE
  // ===================================================

  const completionRate =
    referrals.length > 0
      ? Math.round(
          (completedTransfers / referrals.length) * 100
        )
      : 0

  // ===================================================
  // REFERRAL SEARCH
  // ===================================================

  const filteredReferrals = referrals.filter((referral) => {
    const query = search.toLowerCase()

    return (
      (referral.patient_name || '').toLowerCase().includes(query) ||
      (referral.phone || '').toLowerCase().includes(query) ||
      (referral.specialty || '').toLowerCase().includes(query) ||
      (referral.receiving_hospital_name || '').toLowerCase().includes(query) ||
      (referral.referring_hospital_name || '').toLowerCase().includes(query)
    )
  })

  const formattedTime = formatDateTime(lastUpdated)

  // ===================================================
  // RENDER
  // ===================================================

  return (
    <div className="min-h-screen bg-[#0b0f19] text-white">

      {/* HEADER */}

      <header className="border-b border-white/10 bg-[#111827] px-6 py-5">

        <div className="mx-auto flex max-w-[1500px] flex-col justify-between gap-4 md:flex-row md:items-center">

          <div className="flex items-center gap-3">

            <div className="rounded-xl bg-emerald-500/15 p-3 text-emerald-400">
              <ShieldCheck size={27} />
            </div>

            <div>
              <h1 className="text-xl font-bold">
                DGHS Control Center
              </h1>

              <p className="text-sm text-slate-400">
                MediRoute National Referral Monitoring System
              </p>
            </div>

          </div>

          <div className="flex flex-wrap items-center gap-3">

            <div className="text-right">

              <p className="text-sm font-medium text-white">
                {user?.username || 'DGHS Administrator'}
              </p>

              <p className="text-xs text-slate-400">
                System Monitoring
              </p>

              <p className="mt-1 flex items-center justify-end gap-1 text-xs text-emerald-400">
                <CalendarDays size={13} />
                {liveBangladeshTime} (Bangladesh)
              </p>

            </div>

            <button
              onClick={loadDashboard}
              disabled={loading}
              className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm transition hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw
                size={16}
                className={loading ? 'animate-spin' : ''}
              />
              Refresh
            </button>

            <button
              onClick={onLogout}
              className="flex items-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400 transition hover:bg-red-500/20"
            >
              <LogOut size={16} />
              Sign Out
            </button>

          </div>

        </div>

      </header>

      <main className="mx-auto max-w-[1500px] space-y-7 p-6">

        {/* WELCOME */}

        <section className="flex flex-col justify-between gap-3 md:flex-row md:items-center">

          <div>
            <h2 className="text-2xl font-bold">
              National Healthcare Overview
            </h2>

            <p className="mt-1 text-sm text-slate-400">
              Monitor hospital resources, patient referrals and ambulance transfers.
            </p>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <Clock size={15} />
            Last refreshed: {formattedTime}
          </div>

        </section>

        {/* ERROR */}

        {error && (
          <div className="flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle size={20} className="shrink-0" />
            <div>{error}</div>
          </div>
        )}

        {/* ASSIGNMENT SUCCESS */}

        {assignmentMessage && (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
            <CheckCircle2 size={20} />
            {assignmentMessage}
          </div>
        )}

        {/* ASSIGNMENT ERROR */}

        {assignmentError && (
          <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
            <AlertCircle size={20} />
            {assignmentError}
          </div>
        )}

        {/* LOADING */}

        {loading && (
          <div className="flex items-center justify-center gap-3 rounded-xl border border-white/10 bg-[#151b29] py-10 text-emerald-400">
            <Loader2 size={24} className="animate-spin" />
            Loading national healthcare data...
          </div>
        )}

        {/* DASHBOARD CONTENT */}

        {!loading && !error && (
          <>

            {/* STATISTICS */}

            <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

              <StatCard
                title="Registered Hospitals"
                value={hospitals.length}
                subtitle="Hospitals in backend database"
                icon={Building2}
                color="bg-blue-500/15 text-blue-400"
              />

              <StatCard
                title="Total Referrals"
                value={referrals.length}
                subtitle="All patient referral records"
                icon={ClipboardList}
                color="bg-purple-500/15 text-purple-400"
              />

              <StatCard
                title="Available Beds"
                value={availableBeds}
                subtitle={`Out of ${totalBeds} total beds`}
                icon={BedDouble}
                color="bg-emerald-500/15 text-emerald-400"
              />

              <StatCard
                title="Active Transfers"
                value={activeTransfers}
                subtitle="Assigned, picked up or in transit"
                icon={Ambulance}
                color="bg-orange-500/15 text-orange-400"
              />

            </section>

            {/* LIVE AMBULANCE MAP */}

            <section>
              <AmbulanceLiveMap />
            </section>

            {/* REFERRAL OVERVIEW */}

            <section className="grid gap-4 lg:grid-cols-3">

              <div className="rounded-2xl border border-white/10 bg-[#151b29] p-5">

                <div className="mb-5 flex items-center justify-between">

                  <div>
                    <h3 className="font-semibold">
                      Referral Status Overview
                    </h3>

                    <p className="mt-1 text-xs text-slate-400">
                      Current referral distribution
                    </p>
                  </div>

                  <Activity className="text-emerald-400" />

                </div>

                <div className="grid gap-3 sm:grid-cols-3">

                  <div className="rounded-xl bg-amber-500/10 p-4">
                    <Clock className="mb-3 text-amber-400" size={22} />
                    <p className="text-2xl font-bold">{pending}</p>
                    <p className="mt-1 text-sm text-slate-400">Pending</p>
                  </div>

                  <div className="rounded-xl bg-emerald-500/10 p-4">
                    <CheckCircle2 className="mb-3 text-emerald-400" size={22} />
                    <p className="text-2xl font-bold">{accepted}</p>
                    <p className="mt-1 text-sm text-slate-400">Accepted</p>
                  </div>

                  <div className="rounded-xl bg-red-500/10 p-4">
                    <XCircle className="mb-3 text-red-400" size={22} />
                    <p className="text-2xl font-bold">{declined}</p>
                    <p className="mt-1 text-sm text-slate-400">Declined</p>
                  </div>

                </div>

                <div className="mt-6">

                  <div className="mb-2 flex justify-between text-xs text-slate-400">
                    <span>Accepted referrals</span>

                    <span>
                      {referrals.length
                        ? Math.round((accepted / referrals.length) * 100)
                        : 0}
                      %
                    </span>
                  </div>

                  <div className="h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-emerald-500 transition-all"
                      style={{
                        width: `${
                          referrals.length
                            ? (accepted / referrals.length) * 100
                            : 0
                        }%`,
                      }}
                    />
                  </div>

                </div>

              </div>

              {/* TRANSFER PERFORMANCE */}

              <div className="rounded-2xl border border-white/10 bg-[#151b29] p-5 lg:col-span-2">

                <div className="flex items-center gap-2">
                  <TrendingUp className="text-emerald-400" size={21} />
                  <h3 className="font-semibold">
                    Transfer Performance
                  </h3>
                </div>

                <div className="mt-6 grid gap-5 sm:grid-cols-2">

                  <div>
                    <p className="text-4xl font-bold">
                      {completionRate}%
                    </p>

                    <p className="mt-2 text-sm text-slate-400">
                      Completed transfer rate
                    </p>

                    <div className="mt-5 h-2 overflow-hidden rounded-full bg-white/10">
                      <div
                        className="h-full rounded-full bg-emerald-500"
                        style={{ width: `${completionRate}%` }}
                      />
                    </div>
                  </div>

                  <div className="space-y-4 border-t border-white/10 pt-4 sm:border-l sm:border-t-0 sm:pl-6 sm:pt-0">

                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">
                        Active transfers
                      </span>
                      <span className="font-semibold">
                        {activeTransfers}
                      </span>
                    </div>

                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">
                        Completed transfers
                      </span>
                      <span className="font-semibold text-emerald-400">
                        {completedTransfers}
                      </span>
                    </div>

                    <div className="flex justify-between text-sm">
                      <span className="text-slate-400">
                        Total assignments
                      </span>
                      <span className="font-semibold">
                        {assignments.length}
                      </span>
                    </div>

                  </div>

                </div>

              </div>

            </section>

            {/* =================================================
                AMBULANCE CREW APPROVAL
            ================================================= */}

            <section className="space-y-5">

              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">

                <div>
                  <h3 className="flex items-center gap-2 text-xl font-bold">
                    <ShieldCheck className="text-emerald-400" size={24} />
                    Ambulance Crew Approval
                  </h3>

                  <p className="mt-1 text-sm text-slate-400">
                    Review newly registered ambulance crews before allowing them to receive assignments.
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/20 bg-amber-500/10 px-4 py-3">
                  <p className="text-xs text-amber-400">
                    Pending Approvals
                  </p>

                  <p className="mt-1 text-2xl font-bold text-white">
                    {pendingCrews.length}
                  </p>
                </div>

              </div>

              {approvalMessage && (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
                  <CheckCircle2 size={20} />
                  {approvalMessage}
                </div>
              )}

              {approvalError && (
                <div className="flex items-center gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
                  <AlertCircle size={20} />
                  {approvalError}
                </div>
              )}

              {/* CREW STATISTICS */}

              <div className="grid gap-4 sm:grid-cols-3">

                <div className="rounded-xl border border-white/10 bg-[#151b29] p-4">
                  <p className="text-sm text-slate-400">
                    Total Registered Crews
                  </p>
                  <p className="mt-2 text-2xl font-bold">
                    {ambulanceCrews.length}
                  </p>
                </div>

                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <p className="text-sm text-slate-400">
                    Approved Crews
                  </p>
                  <p className="mt-2 text-2xl font-bold text-emerald-400">
                    {approvedCrews.length}
                  </p>
                </div>

                <div className="rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                  <p className="text-sm text-slate-400">
                    Pending Crews
                  </p>
                  <p className="mt-2 text-2xl font-bold text-amber-400">
                    {pendingCrews.length}
                  </p>
                </div>

              </div>

              {/* PENDING CREW LIST */}

              <div className="rounded-2xl border border-white/10 bg-[#151b29]">

                <div className="flex flex-col justify-between gap-3 border-b border-white/10 p-5 sm:flex-row sm:items-center">

                  <div className="flex items-center gap-3">

                    <div className="rounded-xl bg-amber-500/10 p-3 text-amber-400">
                      <UserPlus size={22} />
                    </div>

                    <div>
                      <h4 className="font-semibold">
                        Pending Crew Requests
                      </h4>

                      <p className="mt-1 text-xs text-slate-400">
                        Verify crew information and approve registration.
                      </p>
                    </div>

                  </div>

                  <span className="rounded-full bg-amber-500/10 px-3 py-1 text-xs font-semibold text-amber-400">
                    {pendingCrews.length} Awaiting Review
                  </span>

                </div>

                <div className="space-y-4 p-5">

                  {pendingCrews.length === 0 ? (

                    <div className="rounded-xl border border-dashed border-white/10 py-10 text-center">

                      <CheckCircle2
                        size={42}
                        className="mx-auto mb-3 text-emerald-400"
                      />

                      <h4 className="font-semibold text-white">
                        No Pending Approvals
                      </h4>

                      <p className="mt-2 text-sm text-slate-400">
                        There are currently no ambulance crews waiting for approval.
                      </p>

                    </div>

                  ) : (

                    pendingCrews.map((crew) => {

                      const crewName =
                        crew.full_name ||
                        crew.username ||
                        crew.user?.username ||
                        `Crew #${crew.id}`

                      const crewPhone =
                        crew.phone ||
                        crew.user?.phone ||
                        'Not provided'

                      const hospitalName =
                        crew.hospital_name ||
                        crew.hospital?.name ||
                        (typeof crew.hospital === 'string'
                          ? crew.hospital
                          : 'Not specified')

                      const vehicleNumber =
                        crew.ambulance_vehicle_number ||
                        crew.vehicle_number ||
                        'Not provided'

                      return (

                        <motion.div
                          key={crew.id}
                          initial={{ opacity: 0, y: 10 }}
                          animate={{ opacity: 1, y: 0 }}
                          className="rounded-xl border border-white/10 bg-[#0b0f19] p-5"
                        >

                          <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-center">

                            {/* CREW INFORMATION */}

                            <div className="flex items-start gap-4">

                              <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
                                <Ambulance size={25} />
                              </div>

                              <div className="space-y-3">

                                <div>
                                  <h4 className="text-lg font-semibold text-white">
                                    {crewName}
                                  </h4>

                                  <p className="mt-1 text-xs text-slate-500">
                                    Crew ID: #{crew.id}
                                  </p>
                                </div>

                                <div className="grid gap-x-8 gap-y-3 sm:grid-cols-2">

                                  <div className="flex items-center gap-2 text-sm text-slate-300">
                                    <Phone size={15} className="text-slate-500" />
                                    <span>{crewPhone}</span>
                                  </div>

                                  <div className="flex items-center gap-2 text-sm text-slate-300">
                                    <Building2 size={15} className="text-slate-500" />
                                    <span>{hospitalName}</span>
                                  </div>

                                  <div className="flex items-center gap-2 text-sm text-slate-300">
                                    <Truck size={15} className="text-slate-500" />
                                    <span>{vehicleNumber}</span>
                                  </div>

                                  <div className="flex items-center gap-2 text-sm text-amber-400">
                                    <Clock size={15} />
                                    <span>Pending Approval</span>
                                  </div>

                                </div>

                              </div>

                            </div>

                            {/* APPROVAL BUTTONS */}

                            <div className="flex flex-col gap-3 sm:flex-row">

                              <button
                                onClick={() => handleCrewApproval(crew.id, true)}
                                disabled={approvingCrew !== null}
                                className="flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                              >

                                {approvingCrew === crew.id ? (
                                  <Loader2 size={17} className="animate-spin" />
                                ) : (
                                  <CheckCircle2 size={17} />
                                )}

                                Approve Crew

                              </button>

                              <button
                                onClick={() => handleCrewApproval(crew.id, false)}
                                disabled={approvingCrew !== null}
                                className="flex items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-5 py-3 text-sm font-semibold text-red-400 transition hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                <XCircle size={17} />
                                Reject
                              </button>

                            </div>

                          </div>

                        </motion.div>

                      )
                    })

                  )}

                </div>

              </div>

              {/* APPROVED CREW LIST */}

              <div className="rounded-2xl border border-white/10 bg-[#151b29]">

                <div className="flex items-center justify-between border-b border-white/10 p-5">

                  <div className="flex items-center gap-3">

                    <div className="rounded-xl bg-emerald-500/10 p-3 text-emerald-400">
                      <UserCheck size={22} />
                    </div>

                    <div>
                      <h4 className="font-semibold">
                        Approved Ambulance Crews
                      </h4>

                      <p className="mt-1 text-xs text-slate-400">
                        Crews authorized by DGHS Administration.
                      </p>
                    </div>

                  </div>

                  <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                    {approvedCrews.length} Approved
                  </span>

                </div>

                {approvedCrews.length === 0 ? (

                  <div className="p-8 text-center text-sm text-slate-500">
                    No approved ambulance crews found.
                  </div>

                ) : (

                  <div className="overflow-x-auto">

                    <table className="w-full min-w-[700px] text-left text-sm">

                      <thead className="bg-white/5 text-xs uppercase text-slate-400">
                        <tr>
                          <th className="px-5 py-4">Crew</th>
                          <th className="px-5 py-4">Phone</th>
                          <th className="px-5 py-4">Hospital</th>
                          <th className="px-5 py-4">Vehicle</th>
                          <th className="px-5 py-4">Availability</th>
                        </tr>
                      </thead>

                      <tbody className="divide-y divide-white/5">

                        {approvedCrews.map((crew) => (

                          <tr key={crew.id} className="hover:bg-white/[0.03]">

                            <td className="px-5 py-4 font-medium">
                              {crew.full_name || crew.username || `Crew #${crew.id}`}
                            </td>

                            <td className="px-5 py-4 text-slate-400">
                              {crew.phone || 'N/A'}
                            </td>

                            <td className="px-5 py-4 text-slate-400">
                              {crew.hospital_name || crew.hospital?.name || 'N/A'}
                            </td>

                            <td className="px-5 py-4 text-slate-400">
                              {crew.ambulance_vehicle_number || crew.vehicle_number || 'N/A'}
                            </td>

                            <td className="px-5 py-4">
                              {crew.is_available ? (
                                <span className="rounded-full bg-emerald-500/10 px-3 py-1 text-xs text-emerald-400">
                                  Available
                                </span>
                              ) : (
                                <span className="rounded-full bg-red-500/10 px-3 py-1 text-xs text-red-400">
                                  Busy
                                </span>
                              )}
                            </td>

                          </tr>

                        ))}

                      </tbody>

                    </table>

                  </div>

                )}

              </div>

            </section>

            {/* =================================================
                AMBULANCE ASSIGNMENT MANAGEMENT
            ================================================= */}

            <section className="space-y-5">

              <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">

                <div>
                  <h3 className="text-xl font-bold">
                    Ambulance Assignment Management
                  </h3>

                  <p className="mt-1 text-sm text-slate-400">
                    Assign approved ambulance crews to accepted patient referrals.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">

                  <div className="rounded-xl border border-white/10 bg-[#151b29] px-4 py-3">
                    <p className="text-xs text-slate-400">
                      Active Assignments
                    </p>

                    <p className="mt-1 text-xl font-bold text-blue-400">
                      {activeAssignments.length}
                    </p>
                  </div>

                  <div className="rounded-xl border border-white/10 bg-[#151b29] px-4 py-3">
                    <p className="text-xs text-slate-400">
                      Completed Assignments
                    </p>

                    <p className="mt-1 text-xl font-bold text-emerald-400">
                      {completedAssignments}
                    </p>
                  </div>

                </div>

              </div>

              {/* ASSIGNABLE REFERRALS */}

              <div className="rounded-2xl border border-white/10 bg-[#151b29]">

                <div className="border-b border-white/10 p-5">

                  <div className="flex items-center gap-3">
                    <div className="rounded-xl bg-orange-500/10 p-3 text-orange-400">
                      <UserPlus size={22} />
                    </div>

                    <div>
                      <h4 className="font-semibold">
                        Assign Ambulance to Patient
                      </h4>

                      <p className="mt-1 text-xs text-slate-400">
                        Only accepted referrals and approved crews can be assigned.
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 flex flex-wrap gap-3">

                    <div className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs text-emerald-400">
                      Available Crews: {availableCrews.length}
                    </div>

                    <div className="rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-400">
                      Busy Crews: {busyCrews.length}
                    </div>

                    <div className="rounded-lg bg-blue-500/10 px-3 py-2 text-xs text-blue-400">
                      Approved Crews: {approvedCrews.length}
                    </div>

                  </div>

                </div>

                <div className="space-y-4 p-5">

                  {referrals.filter(
                    (referral) => referral.status === 'Accepted'
                  ).length === 0 ? (

                    <div className="rounded-xl border border-dashed border-white/10 p-8 text-center">

                      <Ambulance
                        size={35}
                        className="mx-auto mb-3 text-slate-500"
                      />

                      <p className="font-medium text-slate-300">
                        No accepted referrals available.
                      </p>

                      <p className="mt-2 text-xs text-slate-500">
                        Accepted referrals will appear here for ambulance assignment.
                      </p>

                    </div>

                  ) : (

                    referrals
                      .filter(
                        (referral) => referral.status === 'Accepted'
                      )
                      .map((referral) => {

                        const existingAssignment = assignments.find(
                          (assignment) =>
                            assignment.referral === referral.id &&
                            !['Completed', 'Cancelled'].includes(
                              assignment.status
                            )
                        )

                        return (

                          <div
                            key={referral.id}
                            className="rounded-xl border border-white/10 bg-[#0b0f19] p-5"
                          >

                            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">

                              <div className="space-y-2">

                                <div className="flex flex-wrap items-center gap-3">

                                  <h4 className="font-semibold text-white">
                                    {referral.patient_name}
                                  </h4>

                                  <StatusBadge status={referral.status} />

                                </div>

                                <p className="text-sm text-slate-400">
                                  Referral ID: #{referral.id}
                                </p>

                                <p className="flex items-center gap-2 text-sm text-slate-300">
                                  <Phone size={14} className="text-slate-500" />
                                  {referral.phone}
                                </p>

                                <p className="text-sm text-slate-400">
                                  Specialty: {referral.specialty}
                                </p>

                                <p className="flex items-center gap-2 text-sm text-slate-400">
                                  <MapPin size={14} />
                                  {referral.receiving_hospital_name || 'Receiving hospital not assigned'}
                                </p>

                              </div>

                              <div className="w-full lg:max-w-md">

                                {existingAssignment ? (

                                  <div className="rounded-xl border border-blue-500/20 bg-blue-500/10 p-4">

                                    <p className="text-sm font-medium text-blue-300">
                                      Ambulance already assigned
                                    </p>

                                    <p className="mt-2 text-xs text-slate-400">
                                      Crew: {existingAssignment.ambulance_crew_name}
                                    </p>

                                    <div className="mt-3">
                                      <StatusBadge
                                        status={existingAssignment.status}
                                      />
                                    </div>

                                  </div>

                                ) : (

                                  <div className="space-y-3">

                                    <label className="block text-xs font-medium text-slate-400">
                                      Select Available Approved Ambulance Crew
                                    </label>

                                    <select
                                      value={crewIds[referral.id] || ''}
                                      onChange={(e) => {
                                        setCrewIds((previous) => ({
                                          ...previous,
                                          [referral.id]: e.target.value,
                                        }))

                                        setAssignmentError('')
                                      }}
                                      className="w-full rounded-xl border border-white/10 bg-[#151b29] px-4 py-3 text-sm text-white outline-none focus:border-emerald-500"
                                    >

                                      <option value="">
                                        -- Select Ambulance Crew --
                                      </option>

                                      {approvedCrews.map((crew) => (

                                        <option
                                          key={crew.id}
                                          value={crew.id}
                                          disabled={!crew.is_available}
                                        >
                                          {crew.full_name || crew.username}
                                          {' | ID: '}{crew.id}
                                          {' | Phone: '}{crew.phone || 'N/A'}
                                          {' | Vehicle: '}{crew.ambulance_vehicle_number || crew.vehicle_number || 'N/A'}
                                          {crew.is_available
                                            ? ' | Available'
                                            : ' | Busy'}
                                        </option>

                                      ))}

                                    </select>

                                    {approvedCrews.length === 0 && (
                                      <p className="text-xs text-amber-400">
                                        No approved ambulance crews found. Approve a crew first.
                                      </p>
                                    )}

                                    {approvedCrews.length > 0 &&
                                      availableCrews.length === 0 && (
                                        <p className="text-xs text-red-400">
                                          All approved ambulance crews are currently busy.
                                        </p>
                                      )}

                                    <button
                                      onClick={() =>
                                        handleAssignAmbulance(referral)
                                      }
                                      disabled={
                                        assigning === referral.id ||
                                        availableCrews.length === 0
                                      }
                                      className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-50"
                                    >

                                      {assigning === referral.id ? (
                                        <>
                                          <Loader2 size={17} className="animate-spin" />
                                          Assigning...
                                        </>
                                      ) : (
                                        <>
                                          <Ambulance size={17} />
                                          Assign Ambulance
                                        </>
                                      )}

                                    </button>

                                  </div>

                                )}

                              </div>

                            </div>

                          </div>

                        )
                      })

                  )}

                </div>

              </div>

              {/* ASSIGNMENT MONITORING TABLE */}

              <div className="rounded-2xl border border-white/10 bg-[#151b29]">

                <div className="border-b border-white/10 p-5">

                  <div className="flex items-center gap-3">

                    <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
                      <Truck size={22} />
                    </div>

                    <div>
                      <h4 className="font-semibold">
                        Ambulance Assignment Monitoring
                      </h4>

                      <p className="mt-1 text-xs text-slate-400">
                        Monitor all ambulance transfers from the backend.
                      </p>
                    </div>

                  </div>

                </div>

                <div className="overflow-x-auto">

                  <table className="w-full min-w-[1100px] text-left text-sm">

                    <thead className="bg-white/5 text-xs uppercase text-slate-400">

                      <tr>
                        <th className="px-5 py-4">Assignment ID</th>
                        <th className="px-5 py-4">Patient</th>
                        <th className="px-5 py-4">Ambulance Crew</th>
                        <th className="px-5 py-4">Receiving Hospital</th>
                        <th className="px-5 py-4">Status</th>
                        <th className="px-5 py-4">Assigned At</th>
                        <th className="px-5 py-4">Updated At</th>
                      </tr>

                    </thead>

                    <tbody className="divide-y divide-white/5">

                      {assignments.map((assignment) => (

                        <tr
                          key={assignment.id}
                          className="transition hover:bg-white/[0.03]"
                        >

                          <td className="px-5 py-4 font-semibold text-blue-400">
                            #{assignment.id}
                          </td>

                          <td className="px-5 py-4">

                            <p className="font-medium text-white">
                              {assignment.referral_patient_name}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              Referral #{assignment.referral}
                            </p>

                            <p className="mt-1 text-xs text-slate-500">
                              {assignment.patient_phone}
                            </p>

                          </td>

                          <td className="px-5 py-4 text-slate-300">
                            <div className="flex items-center gap-2">
                              <Ambulance size={15} className="text-blue-400" />
                              {assignment.ambulance_crew_name}
                            </div>
                          </td>

                          <td className="px-5 py-4 text-slate-300">
                            {assignment.receiving_hospital_name || 'Not available'}
                          </td>

                          <td className="px-5 py-4">
                            <StatusBadge status={assignment.status} />
                          </td>

                          <td className="px-5 py-4 text-xs text-slate-400">
                            {formatDateTime(assignment.assigned_at)}
                          </td>

                          <td className="px-5 py-4 text-xs text-slate-400">
                            {formatDateTime(assignment.updated_at)}
                          </td>

                        </tr>

                      ))}

                      {assignments.length === 0 && (

                        <tr>
                          <td
                            colSpan="7"
                            className="px-5 py-10 text-center text-slate-500"
                          >
                            No ambulance assignments found.
                          </td>
                        </tr>

                      )}

                    </tbody>

                  </table>

                </div>

              </div>

            </section>

            {/* HOSPITAL MANAGEMENT */}

            <HospitalManagement onSaved={loadDashboard} />

            {/* HOSPITAL RESOURCE EXCHANGE */}

            <section className="space-y-4">

              <div>
                <h3 className="text-xl font-bold">
                  Hospital Resource Exchange
                </h3>

                <p className="mt-1 text-sm text-slate-400">
                  Manage hospital resource inventory and monitor resource requests across hospitals.
                </p>
              </div>

              <HospitalResourceExchange />

            </section>

            {/* HOSPITAL RESOURCE OVERVIEW */}

            <section>

              <div className="mb-4 flex items-center justify-between">

                <div>
                  <h3 className="text-lg font-semibold">
                    Hospital Resource Overview
                  </h3>

                  <p className="mt-1 text-sm text-slate-400">
                    Hospital bed and ICU availability monitoring
                  </p>
                </div>

                <Building2 className="text-blue-400" />

              </div>

              <div className="mb-4 grid gap-4 sm:grid-cols-2">

                <div className="rounded-xl border border-white/10 bg-[#151b29] p-4">

                  <p className="text-sm text-slate-400">
                    Total ICU Beds
                  </p>

                  <p className="mt-2 text-2xl font-bold">
                    {totalICUBeds}
                  </p>

                  <p className="mt-1 text-xs text-emerald-400">
                    {availableICUBeds} ICU beds available
                  </p>

                </div>

                <div className="rounded-xl border border-white/10 bg-[#151b29] p-4">

                  <p className="text-sm text-slate-400">
                    General Beds Available
                  </p>

                  <p className="mt-2 text-2xl font-bold">
                    {availableBeds}
                  </p>

                  <p className="mt-1 text-xs text-slate-400">
                    Across {hospitals.length} hospitals
                  </p>

                </div>

              </div>

              {hospitals.length === 0 ? (

                <div className="rounded-2xl border border-white/10 bg-[#151b29] p-8 text-center text-slate-400">
                  No hospital records found.
                </div>

              ) : (

                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

                  {hospitals.map((hospital) => {

                    const total = Number(hospital.total_beds) || 0
                    const available = Number(hospital.available_beds) || 0
                    const icuTotal = Number(hospital.total_icu_beds) || 0
                    const icuAvailable = Number(hospital.available_icu_beds) || 0

                    const percentage =
                      total > 0
                        ? Math.min((available / total) * 100, 100)
                        : 0

                    return (

                      <div
                        key={hospital.id}
                        className="rounded-2xl border border-white/10 bg-[#151b29] p-5"
                      >

                        <div className="flex items-start justify-between gap-3">

                          <div className="flex items-center gap-3">

                            <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
                              <Building2 size={21} />
                            </div>

                            <div>
                              <h4 className="font-semibold">
                                {hospital.name}
                              </h4>

                              <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                                <MapPin size={12} />
                                {hospital.location}
                              </p>
                            </div>

                          </div>

                          {available > 0 ? (
                            <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-400">
                              Available
                            </span>
                          ) : (
                            <span className="rounded-full bg-red-500/10 px-2 py-1 text-xs text-red-400">
                              Full
                            </span>
                          )}

                        </div>

                        <div className="mt-5 grid grid-cols-3 gap-2">

                          <div className="rounded-lg bg-white/5 p-3">
                            <p className="text-lg font-bold">{total}</p>
                            <p className="text-xs text-slate-500">Total Beds</p>
                          </div>

                          <div className="rounded-lg bg-white/5 p-3">
                            <p className="text-lg font-bold text-emerald-400">
                              {available}
                            </p>
                            <p className="text-xs text-slate-500">Available</p>
                          </div>

                          <div className="rounded-lg bg-white/5 p-3">
                            <p className="text-lg font-bold text-purple-400">
                              {icuAvailable}/{icuTotal}
                            </p>
                            <p className="text-xs text-slate-500">ICU Beds</p>
                          </div>

                        </div>

                        <div className="mt-4">

                          <div className="mb-2 flex justify-between text-xs text-slate-400">
                            <span>Bed availability</span>
                            <span>{Math.round(percentage)}%</span>
                          </div>

                          <div className="h-2 overflow-hidden rounded-full bg-white/10">
                            <div
                              className="h-full rounded-full bg-emerald-500"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>

                        </div>

                        <div className="mt-4 flex flex-wrap gap-2">

                          {hospital.has_emergency && (
                            <span className="rounded-full bg-emerald-500/10 px-2 py-1 text-xs text-emerald-400">
                              Emergency
                            </span>
                          )}

                          {hospital.has_blood_bank && (
                            <span className="rounded-full bg-red-500/10 px-2 py-1 text-xs text-red-400">
                              Blood Bank
                            </span>
                          )}

                          {hospital.has_ambulance && (
                            <span className="rounded-full bg-blue-500/10 px-2 py-1 text-xs text-blue-400">
                              Ambulance
                            </span>
                          )}

                        </div>

                      </div>

                    )
                  })}

                </div>

              )}

            </section>

            {/* NATIONAL REFERRAL MONITORING */}

            <section className="rounded-2xl border border-white/10 bg-[#151b29]">

              <div className="flex flex-col justify-between gap-4 border-b border-white/10 p-5 md:flex-row md:items-center">

                <div>
                  <h3 className="font-semibold">
                    National Referral Monitoring
                  </h3>

                  <p className="mt-1 text-xs text-slate-400">
                    Monitor all patient referral records from backend
                  </p>
                </div>

                <div className="relative">

                  <Search
                    size={17}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-500"
                  />

                  <input
                    type="text"
                    placeholder="Search patient, phone, hospital..."
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-[#0b0f19] py-3 pl-10 pr-4 text-sm text-white outline-none placeholder:text-slate-500 focus:border-emerald-500 md:w-80"
                  />

                </div>

              </div>

              <div className="overflow-x-auto">

                <table className="w-full min-w-[1300px] text-left text-sm">

                  <thead className="bg-white/5 text-xs uppercase text-slate-400">

                    <tr>
                      <th className="px-5 py-4">Patient</th>
                      <th className="px-5 py-4">Phone</th>
                      <th className="px-5 py-4">Specialty</th>
                      <th className="px-5 py-4">Referring Hospital</th>
                      <th className="px-5 py-4">Receiving Hospital</th>
                      <th className="px-5 py-4">Referral Status</th>
                      <th className="px-5 py-4">Submitted</th>
                      <th className="px-5 py-4">Last Updated</th>
                    </tr>

                  </thead>

                  <tbody className="divide-y divide-white/5">

                    {filteredReferrals.map((referral) => (

                      <tr
                        key={referral.id}
                        className="hover:bg-white/[0.03]"
                      >

                        <td className="px-5 py-4 font-medium">
                          {referral.patient_name}
                        </td>

                        <td className="px-5 py-4 text-slate-400">
                          {referral.phone}
                        </td>

                        <td className="px-5 py-4 text-slate-300">
                          {referral.specialty}
                        </td>

                        <td className="px-5 py-4 text-slate-300">
                          {referral.referring_hospital_name || 'Not specified'}
                        </td>

                        <td className="px-5 py-4 text-slate-300">
                          {referral.receiving_hospital_name || 'Not assigned'}
                        </td>

                        <td className="px-5 py-4">
                          <StatusBadge status={referral.status} />
                        </td>

                        <td className="px-5 py-4 text-xs text-slate-400">
                          {formatDateTime(referral.created_at)}
                        </td>

                        <td className="px-5 py-4 text-xs text-slate-400">
                          {formatDateTime(referral.updated_at)}
                        </td>

                      </tr>

                    ))}

                    {filteredReferrals.length === 0 && (

                      <tr>
                        <td
                          colSpan="8"
                          className="px-5 py-10 text-center text-slate-500"
                        >
                          No referral records found.
                        </td>
                      </tr>

                    )}

                  </tbody>

                </table>

              </div>

            </section>

          </>
        )}

        {/* SYSTEM NOTICE */}

        <section className="rounded-2xl border border-emerald-500/20 bg-emerald-500/5 p-5">

          <div className="flex items-start gap-3">

            <Activity
              className="mt-1 shrink-0 text-emerald-400"
              size={21}
            />

            <div>

              <h3 className="font-semibold text-emerald-300">
                Live GPS Monitoring Enabled
              </h3>

              <p className="mt-1 text-sm leading-6 text-slate-400">
                MediRoute retrieves ambulance GPS coordinates from the Django
                backend. The DGHS Control Center refreshes active ambulance
                locations automatically every five seconds. Hospital,
                referral and ambulance assignment information is retrieved
                from the backend.
              </p>

            </div>

          </div>

        </section>

        {/* FOOTER */}

        <footer className="border-t border-white/10 py-5 text-center text-xs text-slate-500">
          MediRoute • DGHS Administration Control Center • Live GPS Monitoring
        </footer>

      </main>

    </div>
  )
}