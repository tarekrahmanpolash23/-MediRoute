import { useEffect, useState } from 'react'
import {
  Plus,
  Search,
  Filter,
  ClipboardList,
  Clock,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  X,
  User,
  Phone,
  Activity,
  Building2,
  Stethoscope,
  FileText,
  ChevronDown,
  RefreshCw,
  Sparkles,
  MapPin,
  BedDouble,
  HeartPulse,
  ShieldCheck,
  Hospital,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const emptyForm = {
  patient_name: '',
  age: '',
  gender: 'Male',
  phone: '',
  diagnosis: '',
  specialty: 'Cardiology',
  priority: 'Medium',
  receiving_hospital: '',
  requires_icu: false,
  requires_blood_bank: false,
  requires_emergency: true,
  notes: '',
}

const specialties = [
  'Cardiology',
  'Neurology',
  'Pulmonology',
  'Orthopedics',
  'Oncology',
  'Emergency',
  'ICU',
  'Nephrology',
  'General Medicine',
]

const statusStyles = {
  Pending: 'bg-yellow-500/10 text-yellow-400 border-yellow-500/20',
  Accepted: 'bg-green-500/10 text-green-400 border-green-500/20',
  Declined: 'bg-red-500/10 text-red-400 border-red-500/20',
  'Ambulance Assigned': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  'Picked Up': 'bg-blue-500/10 text-blue-400 border-blue-500/20',
  'In Transit': 'bg-purple-500/10 text-purple-400 border-purple-500/20',
  Completed: 'bg-emerald-500/10 text-emerald-400 border-emerald-500/20',
  Cancelled: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
}

function formatDate(date) {
  if (!date) return 'N/A'

  return new Date(date).toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Dhaka',
  })
}

function getErrorMessage(data) {
  if (data?.message) return data.message
  if (data?.detail) return data.detail

  const errors = data?.errors || data

  if (typeof errors === 'object' && errors !== null) {
    return Object.entries(errors)
      .map(([key, value]) => {
        const message = Array.isArray(value)
          ? value.join(', ')
          : typeof value === 'object'
            ? JSON.stringify(value)
            : value

        return `${key}: ${message}`
      })
      .join('\n')
  }

  return 'Something went wrong.'
}

function Referrals() {
  const [referrals, setReferrals] = useState([])
  const [hospitals, setHospitals] = useState([])

  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [matchingLoading, setMatchingLoading] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')

  const [showModal, setShowModal] = useState(false)
  const [form, setForm] = useState(emptyForm)

  // Hospital matching states
  const [recommendations, setRecommendations] = useState([])
  const [excludedHospitals, setExcludedHospitals] = useState([])
  const [matchingDone, setMatchingDone] = useState(false)
  const [matchingError, setMatchingError] = useState('')

  const getHeaders = () => {
    const token = localStorage.getItem('medroute-access')

    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }
  }

  // LOAD REFERRALS AND HOSPITALS

  const fetchData = async () => {
    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setError('Login information not found. Please login again.')
      setLoading(false)
      return
    }

    setLoading(true)
    setError('')

    try {
      const [referralResponse, hospitalResponse] = await Promise.all([
        fetch(`${API_URL}/referrals/`, {
          method: 'GET',
          headers: getHeaders(),
        }),

        fetch(`${API_URL}/hospitals/`, {
          method: 'GET',
          headers: getHeaders(),
        }),
      ])

      const referralData = await referralResponse.json()
      const hospitalData = await hospitalResponse.json()

      if (!referralResponse.ok) {
        throw new Error(getErrorMessage(referralData))
      }

      if (!hospitalResponse.ok) {
        throw new Error(getErrorMessage(hospitalData))
      }

      const referralList = Array.isArray(referralData)
        ? referralData
        : referralData.referrals || referralData.results || []

      const hospitalList = Array.isArray(hospitalData)
        ? hospitalData
        : hospitalData.hospitals || hospitalData.results || []

      setReferrals(referralList)

      setHospitals(
        hospitalList.filter(
          (hospital) => hospital.is_active !== false
        )
      )
    } catch (err) {
      setError(err.message || 'Unable to connect to the server.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    fetchData()
  }, [])

  // FORM HANDLING

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))

    // Requirements change hole old matching result reset
    if (
      ['specialty', 'requires_icu', 'requires_blood_bank', 'requires_emergency'].includes(name)
    ) {
      setMatchingDone(false)
      setRecommendations([])
      setExcludedHospitals([])
      setMatchingError('')
      setForm((previous) => ({
        ...previous,
        receiving_hospital: '',
      }))
    }
  }

  const openModal = () => {
    setError('')
    setSuccess('')
    setMatchingError('')
    setRecommendations([])
    setExcludedHospitals([])
    setMatchingDone(false)
    setForm(emptyForm)
    setShowModal(true)
  }

  const closeModal = () => {
    if (submitting || matchingLoading) return
    setShowModal(false)
  }

  // FIND BEST MATCHING HOSPITALS

  const findBestHospitals = async () => {
    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setMatchingError('Please login again.')
      return
    }

    if (!form.specialty) {
      setMatchingError('Please select a required specialty.')
      return
    }

    setMatchingLoading(true)
    setMatchingError('')
    setRecommendations([])
    setExcludedHospitals([])
    setMatchingDone(false)

    // Old selection clear
    setForm((previous) => ({
      ...previous,
      receiving_hospital: '',
    }))

    const payload = {
      specialty: form.specialty,
      requires_icu: form.requires_icu,
      requires_blood_bank: form.requires_blood_bank,
      requires_emergency: form.requires_emergency,
    }

    try {
      const response = await fetch(`${API_URL}/hospital-matching/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(getErrorMessage(data))
      }

      const matchedHospitals = data.recommendations || []

      setRecommendations(matchedHospitals)
      setExcludedHospitals(data.excluded_hospitals || [])
      setMatchingDone(true)

      if (matchedHospitals.length === 0) {
        setMatchingError(
          'No suitable hospitals found for the selected requirements. Try changing the requirements.'
        )
      }
    } catch (err) {
      setMatchingError(
        err.message || 'Hospital matching failed. Please try again.'
      )
    } finally {
      setMatchingLoading(false)
    }
  }

  // SELECT RECOMMENDED HOSPITAL

  const selectHospital = (hospitalId) => {
    setForm((previous) => ({
      ...previous,
      receiving_hospital: String(hospitalId),
    }))

    setMatchingError('')
  }

  // CREATE REFERRAL

  const createReferral = async (e) => {
    e.preventDefault()

    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setError('Please login again.')
      return
    }

    if (!form.receiving_hospital) {
      setMatchingError('Please find and select a receiving hospital first.')
      return
    }

    if (
      Number(form.age) < 0 ||
      Number(form.age) > 120
    ) {
      setError('Patient age must be between 0 and 120.')
      return
    }

    if (form.phone.trim().length < 6) {
      setError('Please enter a valid patient phone number.')
      return
    }

    setSubmitting(true)
    setError('')
    setSuccess('')

    const payload = {
      patient_name: form.patient_name.trim(),
      age: Number(form.age),
      gender: form.gender,
      phone: form.phone.trim(),
      diagnosis: form.diagnosis.trim(),
      specialty: form.specialty,
      priority: form.priority,
      requires_icu: form.requires_icu,
      notes: form.notes.trim(),
      receiving_hospital: Number(form.receiving_hospital),
    }

    try {
      const response = await fetch(`${API_URL}/referrals/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(getErrorMessage(data))
      }

      setSuccess(
        data.message || 'Referral created successfully!'
      )

      setForm(emptyForm)
      setRecommendations([])
      setExcludedHospitals([])
      setMatchingDone(false)
      setShowModal(false)

      await fetchData()
    } catch (err) {
      setError(err.message || 'Failed to create referral.')
    } finally {
      setSubmitting(false)
    }
  }

  // SEARCH AND FILTER

  const filteredReferrals = referrals.filter((referral) => {
    const search = searchTerm.toLowerCase()

    const matchesSearch =
      (referral.patient_name || '').toLowerCase().includes(search) ||
      (referral.diagnosis || '').toLowerCase().includes(search) ||
      (referral.receiving_hospital_name || '').toLowerCase().includes(search) ||
      (referral.specialty || '').toLowerCase().includes(search)

    const matchesStatus =
      statusFilter === 'All' ||
      referral.status === statusFilter

    return matchesSearch && matchesStatus
  })

  // STATISTICS

  const totalReferrals = referrals.length

  const pendingReferrals = referrals.filter(
    (item) => item.status === 'Pending'
  ).length

  const acceptedReferrals = referrals.filter(
    (item) => item.status === 'Accepted'
  ).length

  const declinedReferrals = referrals.filter(
    (item) => item.status === 'Declined'
  ).length

  const statCards = [
    {
      title: 'Total Referrals',
      value: totalReferrals,
      icon: ClipboardList,
      color: 'text-blue-400',
      bg: 'bg-blue-500/10',
    },
    {
      title: 'Pending',
      value: pendingReferrals,
      icon: Clock,
      color: 'text-yellow-400',
      bg: 'bg-yellow-500/10',
    },
    {
      title: 'Accepted',
      value: acceptedReferrals,
      icon: CheckCircle2,
      color: 'text-green-400',
      bg: 'bg-green-500/10',
    },
    {
      title: 'Declined',
      value: declinedReferrals,
      icon: XCircle,
      color: 'text-red-400',
      bg: 'bg-red-500/10',
    },
  ]

  return (
    <div className="space-y-6 text-white">

      {/* HEADER */}

      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold">
            Referral Management
          </h1>

          <p className="mt-1 text-sm text-gray-400">
            Create and monitor patient referrals.
          </p>
        </div>

        <div className="flex gap-2">

          <button
            onClick={fetchData}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-gray-700 px-4 py-3 text-sm hover:bg-gray-800 disabled:opacity-50"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openModal}
            className="flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-3 text-sm font-semibold hover:bg-blue-700"
          >
            <Plus size={18} />
            New Referral
          </button>

        </div>
      </div>

      {/* ERROR */}

      {error && (
        <div className="flex items-start gap-3 whitespace-pre-line rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-400">
          <AlertTriangle size={18} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* SUCCESS */}

      {success && (
        <div className="flex items-center gap-3 rounded-xl border border-green-500/20 bg-green-500/10 p-4 text-sm text-green-400">
          <CheckCircle2 size={18} />
          {success}
        </div>
      )}

      {/* STATISTICS */}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {statCards.map((stat) => {
          const Icon = stat.icon

          return (
            <div
              key={stat.title}
              className="rounded-2xl border border-gray-800 bg-[#111827] p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">
                    {stat.title}
                  </p>

                  <h2 className="mt-2 text-3xl font-bold">
                    {stat.value}
                  </h2>
                </div>

                <div className={`rounded-xl p-3 ${stat.bg}`}>
                  <Icon size={22} className={stat.color} />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* SEARCH AND FILTER */}

      <div className="flex flex-col gap-3 rounded-2xl border border-gray-800 bg-[#111827] p-4 md:flex-row">

        <div className="relative flex-1">
          <Search
            size={18}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
          />

          <input
            type="text"
            placeholder="Search patient, diagnosis, hospital..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="w-full rounded-xl border border-gray-700 bg-[#0B1220] py-3 pl-10 pr-4 text-sm outline-none focus:border-blue-500"
          />
        </div>

        <div className="relative">
          <Filter
            size={16}
            className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
          />

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full appearance-none rounded-xl border border-gray-700 bg-[#0B1220] py-3 pl-10 pr-10 text-sm outline-none focus:border-blue-500 md:w-48"
          >
            <option value="All">All Status</option>
            <option value="Pending">Pending</option>
            <option value="Accepted">Accepted</option>
            <option value="Declined">Declined</option>
            <option value="Ambulance Assigned">Ambulance Assigned</option>
            <option value="Picked Up">Picked Up</option>
            <option value="In Transit">In Transit</option>
            <option value="Completed">Completed</option>
            <option value="Cancelled">Cancelled</option>
          </select>

          <ChevronDown
            size={16}
            className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
          />
        </div>

      </div>

      {/* REFERRAL TABLE */}

      <div className="overflow-hidden rounded-2xl border border-gray-800 bg-[#111827]">

        <div className="border-b border-gray-800 p-5">
          <h2 className="font-semibold">
            Patient Referrals
          </h2>

          <p className="mt-1 text-xs text-gray-400">
            {filteredReferrals.length} referral(s) found
          </p>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-3 p-12 text-gray-400">
            <RefreshCw size={20} className="animate-spin" />
            Loading referrals...
          </div>
        ) : filteredReferrals.length === 0 ? (
          <div className="p-12 text-center">
            <ClipboardList
              size={42}
              className="mx-auto mb-3 text-gray-600"
            />

            <p className="font-medium text-gray-300">
              No referrals found
            </p>

            <p className="mt-1 text-sm text-gray-500">
              Create a new referral to get started.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-left text-sm">

              <thead className="bg-[#0B1220] text-xs uppercase text-gray-400">
                <tr>
                  <th className="px-5 py-4">Patient</th>
                  <th className="px-5 py-4">Diagnosis</th>
                  <th className="px-5 py-4">Specialty</th>
                  <th className="px-5 py-4">Referring Hospital</th>
                  <th className="px-5 py-4">Receiving Hospital</th>
                  <th className="px-5 py-4">Priority</th>
                  <th className="px-5 py-4">Status</th>
                  <th className="px-5 py-4">Date</th>
                </tr>
              </thead>

              <tbody className="divide-y divide-gray-800">
                {filteredReferrals.map((referral) => (
                  <tr
                    key={referral.id}
                    className="transition hover:bg-gray-800/40"
                  >
                    <td className="px-5 py-4">
                      <p className="font-medium">
                        {referral.patient_name}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {referral.age} years · {referral.gender}
                      </p>

                      <p className="mt-1 text-xs text-gray-500">
                        {referral.phone}
                      </p>
                    </td>

                    <td className="max-w-[200px] px-5 py-4 text-gray-300">
                      {referral.diagnosis}
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {referral.specialty}

                      {referral.requires_icu && (
                        <span className="mt-1 block text-xs text-red-400">
                          ICU Required
                        </span>
                      )}
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {referral.referring_hospital_name || 'N/A'}
                    </td>

                    <td className="px-5 py-4 text-gray-300">
                      {referral.receiving_hospital_name || 'N/A'}
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`rounded-lg px-2.5 py-1 text-xs font-medium ${
                          referral.priority === 'Critical'
                            ? 'bg-red-500/10 text-red-400'
                            : referral.priority === 'High'
                              ? 'bg-orange-500/10 text-orange-400'
                              : referral.priority === 'Medium'
                                ? 'bg-yellow-500/10 text-yellow-400'
                                : 'bg-gray-500/10 text-gray-400'
                        }`}
                      >
                        {referral.priority}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span
                        className={`whitespace-nowrap rounded-lg border px-2.5 py-1 text-xs font-medium ${
                          statusStyles[referral.status] ||
                          'border-gray-700 bg-gray-500/10 text-gray-400'
                        }`}
                      >
                        {referral.status}
                      </span>
                    </td>

                    <td className="whitespace-nowrap px-5 py-4 text-gray-400">
                      {formatDate(referral.created_at)}
                    </td>
                  </tr>
                ))}
              </tbody>

            </table>
          </div>
        )}

      </div>

      {/* CREATE REFERRAL MODAL */}

      {showModal && (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4">

          <div className="my-0 w-full max-w-3xl max-h-[calc(100vh-2rem)] overflow-y-auto rounded-2xl border border-gray-700 bg-[#111827] shadow-2xl">

            {/* MODAL HEADER */}

            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-800 bg-[#111827] p-5">
              <div>
                <h2 className="text-lg font-bold">
                  Create New Referral
                </h2>

                <p className="mt-1 text-xs text-gray-400">
                  Enter patient information and find the most suitable hospital.
                </p>
              </div>

              <button
                type="button"
                onClick={closeModal}
                disabled={submitting || matchingLoading}
                className="rounded-lg p-2 text-gray-400 hover:bg-gray-800 hover:text-white"
              >
                <X size={20} />
              </button>
            </div>

            {/* FORM */}

            <form
              onSubmit={createReferral}
              className="space-y-5 p-5"
            >

              {/* PATIENT INFORMATION */}

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-blue-400">
                  <User size={17} />
                  Patient Information
                </h3>

                <div className="grid gap-4 sm:grid-cols-2">

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs text-gray-400">
                      Patient Full Name *
                    </label>

                    <input
                      required
                      type="text"
                      name="patient_name"
                      value={form.patient_name}
                      onChange={handleChange}
                      placeholder="Enter patient full name"
                      className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs text-gray-400">
                      Age *
                    </label>

                    <input
                      required
                      type="number"
                      min="0"
                      max="120"
                      name="age"
                      value={form.age}
                      onChange={handleChange}
                      placeholder="Patient age"
                      className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div>
                    <label className="mb-2 block text-xs text-gray-400">
                      Gender *
                    </label>

                    <select
                      name="gender"
                      value={form.gender}
                      onChange={handleChange}
                      className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    >
                      <option value="Male">Male</option>
                      <option value="Female">Female</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>

                  <div className="sm:col-span-2">
                    <label className="mb-2 block text-xs text-gray-400">
                      <span className="inline-flex items-center gap-2">
                        <Phone size={14} />
                        Patient Phone *
                      </span>
                    </label>

                    <input
                      required
                      type="tel"
                      name="phone"
                      value={form.phone}
                      onChange={handleChange}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>

                </div>
              </div>

              <div className="border-t border-gray-800" />

              {/* MEDICAL INFORMATION */}

              <div>
                <h3 className="mb-3 flex items-center gap-2 text-sm font-semibold text-purple-400">
                  <Activity size={17} />
                  Medical Information
                </h3>

                <div className="space-y-4">

                  <div>
                    <label className="mb-2 block text-xs text-gray-400">
                      Diagnosis *
                    </label>

                    <textarea
                      required
                      rows="3"
                      name="diagnosis"
                      value={form.diagnosis}
                      onChange={handleChange}
                      placeholder="Describe patient's medical condition"
                      className="w-full resize-none rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                    />
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">

                    <div>
                      <label className="mb-2 block text-xs text-gray-400">
                        <span className="inline-flex items-center gap-2">
                          <Stethoscope size={14} />
                          Required Specialty *
                        </span>
                      </label>

                      <select
                        name="specialty"
                        value={form.specialty}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                      >
                        {specialties.map((specialty) => (
                          <option key={specialty} value={specialty}>
                            {specialty}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label className="mb-2 block text-xs text-gray-400">
                        Priority *
                      </label>

                      <select
                        name="priority"
                        value={form.priority}
                        onChange={handleChange}
                        className="w-full rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                      >
                        <option value="Low">Low</option>
                        <option value="Medium">Medium</option>
                        <option value="High">High</option>
                        <option value="Critical">Critical</option>
                      </select>
                    </div>

                  </div>

                  {/* MEDICAL REQUIREMENTS */}

                  <div className="space-y-3">

                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-700 bg-[#0B1220] p-4">
                      <input
                        type="checkbox"
                        name="requires_icu"
                        checked={form.requires_icu}
                        onChange={handleChange}
                        className="h-4 w-4 accent-blue-500"
                      />

                      <div>
                        <p className="text-sm font-medium">
                          ICU Bed Required
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          Patient requires intensive care facilities.
                        </p>
                      </div>
                    </label>

                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-700 bg-[#0B1220] p-4">
                      <input
                        type="checkbox"
                        name="requires_blood_bank"
                        checked={form.requires_blood_bank}
                        onChange={handleChange}
                        className="h-4 w-4 accent-blue-500"
                      />

                      <div>
                        <p className="text-sm font-medium">
                          Blood Bank Required
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          Hospital must have blood bank facilities.
                        </p>
                      </div>
                    </label>

                    <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-700 bg-[#0B1220] p-4">
                      <input
                        type="checkbox"
                        name="requires_emergency"
                        checked={form.requires_emergency}
                        onChange={handleChange}
                        className="h-4 w-4 accent-blue-500"
                      />

                      <div>
                        <p className="text-sm font-medium">
                          Emergency Facility Required
                        </p>

                        <p className="mt-1 text-xs text-gray-500">
                          Hospital must provide emergency services.
                        </p>
                      </div>
                    </label>

                  </div>
                </div>
              </div>

              <div className="border-t border-gray-800" />

              {/* AI HOSPITAL MATCHING */}

              <div>
                <div className="mb-4">
                  <h3 className="flex items-center gap-2 text-sm font-semibold text-green-400">
                    <Sparkles size={18} />
                    Intelligent Hospital Matching
                  </h3>

                  <p className="mt-2 text-xs leading-relaxed text-gray-400">
                    Find suitable hospitals based on specialty, available beds,
                    ICU, emergency and blood bank requirements.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={findBestHospitals}
                  disabled={matchingLoading}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-5 py-3.5 text-sm font-semibold transition hover:from-blue-700 hover:to-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {matchingLoading ? (
                    <>
                      <RefreshCw size={17} className="animate-spin" />
                      Finding Best Hospitals...
                    </>
                  ) : (
                    <>
                      <Sparkles size={17} />
                      Find Best Hospitals
                    </>
                  )}
                </button>

                {matchingError && (
                  <div className="mt-4 flex items-start gap-2 rounded-xl border border-yellow-500/20 bg-yellow-500/10 p-3 text-sm text-yellow-400">
                    <AlertTriangle size={17} className="mt-0.5 shrink-0" />
                    <span>{matchingError}</span>
                  </div>
                )}

                {/* MATCHING RESULTS */}

                {matchingDone && recommendations.length > 0 && (
                  <div className="mt-5 space-y-4">

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <h4 className="font-semibold text-white">
                          Recommended Hospitals
                        </h4>

                        <p className="mt-1 text-xs text-gray-400">
                          {recommendations.length} suitable hospital(s) found
                        </p>
                      </div>

                      <span className="flex items-center gap-1 rounded-full bg-green-500/10 px-3 py-1.5 text-xs font-medium text-green-400">
                        <ShieldCheck size={14} />
                        Matching Complete
                      </span>
                    </div>

                    {recommendations.map((item, index) => {
                      const hospital = item.hospital || {}
                      const hospitalId = hospital.id
                      const isSelected =
                        String(form.receiving_hospital) === String(hospitalId)

                      const score = Number(item.match_score || 0)

                      return (
                        <div
                          key={hospitalId || index}
                          className={`rounded-xl border p-4 transition ${
                            isSelected
                              ? 'border-green-500 bg-green-500/10'
                              : 'border-gray-700 bg-[#0B1220] hover:border-blue-500/50'
                          }`}
                        >

                          <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">

                            <div className="flex gap-3">
                              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-blue-500/10">
                                <Hospital size={22} className="text-blue-400" />
                              </div>

                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <h4 className="font-semibold text-white">
                                    {hospital.name || 'Hospital'}
                                  </h4>

                                  {index === 0 && (
                                    <span className="rounded-md bg-green-500/10 px-2 py-1 text-[10px] font-bold uppercase text-green-400">
                                      Best Match
                                    </span>
                                  )}
                                </div>

                                <p className="mt-1 flex items-center gap-1 text-xs text-gray-400">
                                  <MapPin size={13} />
                                  {hospital.location || 'Location unavailable'}
                                </p>
                              </div>
                            </div>

                            <div className="sm:text-right">
                              <p className="text-2xl font-bold text-green-400">
                                {score.toFixed(1)}%
                              </p>

                              <p className="text-[10px] uppercase tracking-wider text-gray-500">
                                Match Score
                              </p>
                            </div>

                          </div>

                          {/* HOSPITAL CAPACITY */}

                          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">

                            <div className="rounded-lg bg-gray-800/60 p-3">
                              <BedDouble size={16} className="mb-2 text-blue-400" />
                              <p className="text-lg font-bold">
                                {hospital.available_beds ?? 'N/A'}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                Available Beds
                              </p>
                            </div>

                            <div className="rounded-lg bg-gray-800/60 p-3">
                              <HeartPulse size={16} className="mb-2 text-red-400" />
                              <p className="text-lg font-bold">
                                {hospital.available_icu_beds ?? 'N/A'}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                ICU Beds
                              </p>
                            </div>

                            <div className="rounded-lg bg-gray-800/60 p-3">
                              <Activity size={16} className="mb-2 text-green-400" />
                              <p className="text-sm font-semibold">
                                {hospital.has_emergency ? 'Available' : 'No'}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                Emergency
                              </p>
                            </div>

                            <div className="rounded-lg bg-gray-800/60 p-3">
                              <ShieldCheck size={16} className="mb-2 text-purple-400" />
                              <p className="text-sm font-semibold">
                                {hospital.has_blood_bank ? 'Available' : 'No'}
                              </p>
                              <p className="text-[10px] text-gray-400">
                                Blood Bank
                              </p>
                            </div>

                          </div>

                          {/* MATCH REASONS */}

                          {Array.isArray(item.reasons) && item.reasons.length > 0 && (
                            <div className="mt-4">
                              <p className="mb-2 text-xs font-semibold text-gray-300">
                                Why this hospital?
                              </p>

                              <div className="flex flex-wrap gap-2">
                                {item.reasons.map((reason, reasonIndex) => (
                                  <span
                                    key={reasonIndex}
                                    className="rounded-lg border border-gray-700 bg-gray-800/50 px-2.5 py-1.5 text-[10px] text-gray-300"
                                  >
                                    ✓ {reason}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}

                          {item.distance_km !== null &&
                            item.distance_km !== undefined && (
                              <p className="mt-3 text-xs text-gray-400">
                                Distance: {Number(item.distance_km).toFixed(2)} km
                              </p>
                            )}

                          {/* SELECT BUTTON */}

                          <button
                            type="button"
                            onClick={() => selectHospital(hospitalId)}
                            className={`mt-4 flex w-full items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm font-semibold transition ${
                              isSelected
                                ? 'bg-green-600 text-white'
                                : 'border border-blue-500/40 bg-blue-500/10 text-blue-400 hover:bg-blue-500 hover:text-white'
                            }`}
                          >
                            {isSelected ? (
                              <>
                                <CheckCircle2 size={17} />
                                Selected for Referral
                              </>
                            ) : (
                              <>
                                <Building2 size={17} />
                                Select This Hospital
                              </>
                            )}
                          </button>

                        </div>
                      )
                    })}

                    {/* EXCLUDED HOSPITALS */}

                    {excludedHospitals.length > 0 && (
                      <details className="rounded-xl border border-gray-700 bg-[#0B1220] p-4">
                        <summary className="cursor-pointer text-sm font-medium text-gray-400">
                          {excludedHospitals.length} hospital(s) excluded from matching
                        </summary>

                        <div className="mt-3 space-y-2">
                          {excludedHospitals.map((item, index) => (
                            <div
                              key={index}
                              className="rounded-lg bg-gray-800/50 p-3"
                            >
                              <p className="text-sm font-medium text-gray-300">
                                {item.hospital_name}
                              </p>

                              <p className="mt-1 text-xs text-red-400">
                                {item.reason}
                              </p>
                            </div>
                          ))}
                        </div>
                      </details>
                    )}

                  </div>
                )}

                {/* SELECTED HOSPITAL SUMMARY */}

                {form.receiving_hospital && (
                  <div className="mt-4 flex items-center gap-3 rounded-xl border border-green-500/30 bg-green-500/10 p-4">
                    <CheckCircle2 size={20} className="shrink-0 text-green-400" />

                    <div>
                      <p className="text-xs text-green-400">
                        Receiving Hospital Selected
                      </p>

                      <p className="mt-1 text-sm font-semibold text-white">
                        {hospitals.find(
                          (hospital) =>
                            String(hospital.id) === String(form.receiving_hospital)
                        )?.name || 'Selected Hospital'}
                      </p>
                    </div>
                  </div>
                )}

              </div>

              <div className="border-t border-gray-800" />

              {/* ADDITIONAL NOTES */}

              <div>
                <label className="mb-2 flex items-center gap-2 text-xs text-gray-400">
                  <FileText size={14} />
                  Additional Notes
                </label>

                <textarea
                  rows="3"
                  name="notes"
                  value={form.notes}
                  onChange={handleChange}
                  placeholder="Additional medical notes..."
                  className="w-full resize-none rounded-xl border border-gray-700 bg-[#0B1220] px-4 py-3 text-sm text-white outline-none focus:border-blue-500"
                />
              </div>

              {/* FORM BUTTONS */}

              <div className="flex flex-col-reverse gap-3 border-t border-gray-800 pt-5 sm:flex-row sm:justify-end">

                <button
                  type="button"
                  onClick={closeModal}
                  disabled={submitting || matchingLoading}
                  className="rounded-xl border border-gray-700 px-5 py-3 text-sm font-medium hover:bg-gray-800 disabled:opacity-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={
                    submitting ||
                    matchingLoading ||
                    !form.receiving_hospital
                  }
                  className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {submitting ? (
                    <>
                      <RefreshCw size={16} className="animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus size={17} />
                      Create Referral
                    </>
                  )}
                </button>

              </div>

            </form>
          </div>
        </div>
      )}

    </div>
  )
}

export default Referrals