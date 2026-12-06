import { useEffect, useState } from 'react'
import {
  Plus,
  Search,
  X,
  Pencil,
  Trash2,
  Building2,
  BedDouble,
  HeartPulse,
  MapPin,
  Phone,
  Hospital,
  RefreshCw,
  AlertCircle,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const emptyForm = {
  name: '',
  location: '',
  phone: '',
  specialties: '',
  totalBeds: '',
  availableBeds: '',
  icuBeds: '',
  availableICUBeds: '',
  hasEmergency: false,
  hasBloodBank: false,
  hasAmbulance: false,
}

function Hospitals() {
  const [hospitals, setHospitals] = useState([])
  const [search, setSearch] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingId, setEditingId] = useState(null)
  const [form, setForm] = useState(emptyForm)

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('medroute-access')}`,
  })

  // Load hospitals from Django
  const loadHospitals = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_URL}/hospitals/`, {
        headers: getHeaders(),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || 'Unable to load hospitals.')
      }

      setHospitals(
        (data.hospitals || []).map((hospital) => ({
          ...hospital,
          specialties: Array.isArray(hospital.specialties)
            ? hospital.specialties.join(', ')
            : hospital.specialties || '',
        }))
      )
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHospitals()
  }, [])

  const openAddModal = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setShowModal(true)
  }

  const openEditModal = (hospital) => {
    setEditingId(hospital.id)

    setForm({
      name: hospital.name || '',
      location: hospital.location || '',
      phone: hospital.phone || '',
      specialties: hospital.specialties || '',
      totalBeds: String(hospital.total_beds ?? ''),
      availableBeds: String(hospital.available_beds ?? ''),
      icuBeds: String(hospital.icu_beds ?? ''),
      availableICUBeds: String(hospital.available_icu_beds ?? ''),
      hasEmergency: hospital.has_emergency || false,
      hasBloodBank: hospital.has_blood_bank || false,
      hasAmbulance: hospital.has_ambulance || false,
    })

    setError('')
    setShowModal(true)
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  // Add or update hospital
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')
    setSuccess('')

    const totalBeds = Number(form.totalBeds)
    const availableBeds = Number(form.availableBeds)
    const icuBeds = Number(form.icuBeds)
    const availableICUBeds = Number(form.availableICUBeds)

    if (
      !Number.isInteger(totalBeds) ||
      !Number.isInteger(availableBeds) ||
      !Number.isInteger(icuBeds) ||
      !Number.isInteger(availableICUBeds) ||
      totalBeds < 1 ||
      availableBeds < 0 ||
      icuBeds < 0 ||
      availableICUBeds < 0 ||
      availableBeds > totalBeds ||
      icuBeds > totalBeds ||
      availableICUBeds > icuBeds
    ) {
      setError('Please enter valid bed numbers. Available beds cannot exceed total beds, and available ICU beds cannot exceed total ICU beds.')
      return
    }

    const hospitalData = {
      name: form.name.trim(),
      location: form.location.trim(),
      phone: form.phone.trim(),
      specialties: form.specialties
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),
      total_beds: totalBeds,
      available_beds: availableBeds,
      icu_beds: icuBeds,
      available_icu_beds: availableICUBeds,
      has_emergency: form.hasEmergency,
      has_blood_bank: form.hasBloodBank,
      has_ambulance: form.hasAmbulance,
    }

    setSaving(true)

    try {
      const url = editingId
        ? `${API_URL}/hospitals/${editingId}/`
        : `${API_URL}/hospitals/`

      const response = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(hospitalData),
      })

      const data = await response.json()

      if (!response.ok) {
        const message =
          typeof data === 'object'
            ? Object.entries(data)
                .map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`)
                .join('\n')
            : 'Unable to save hospital.'

        throw new Error(message)
      }

      setShowModal(false)
      setForm(emptyForm)
      setEditingId(null)

      setSuccess(
        editingId
          ? 'Hospital updated successfully!'
          : 'Hospital added successfully!'
      )

      await loadHospitals()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  // Delete hospital
  const deleteHospital = async (id) => {
    const confirmDelete = window.confirm(
      'Are you sure you want to delete this hospital?'
    )

    if (!confirmDelete) return

    setError('')
    setSuccess('')

    try {
      const response = await fetch(`${API_URL}/hospitals/${id}/`, {
        method: 'DELETE',
        headers: getHeaders(),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || 'Unable to delete hospital.')
      }

      setSuccess('Hospital deleted successfully!')
      await loadHospitals()
    } catch (err) {
      setError(err.message)
    }
  }

  const filteredHospitals = hospitals.filter((hospital) => {
    const keyword = search.toLowerCase()

    return (
      hospital.name.toLowerCase().includes(keyword) ||
      hospital.location.toLowerCase().includes(keyword) ||
      hospital.specialties.toLowerCase().includes(keyword)
    )
  })

  const totalBeds = hospitals.reduce(
    (sum, hospital) => sum + Number(hospital.total_beds || 0),
    0
  )

  const availableBeds = hospitals.reduce(
    (sum, hospital) => sum + Number(hospital.available_beds || 0),
    0
  )

  const totalICU = hospitals.reduce(
    (sum, hospital) => sum + Number(hospital.available_icu_beds || 0),
    0
  )

  return (
    <div className="min-h-screen bg-slate-50 p-4 text-slate-800 sm:p-6 lg:p-8">

      {/* Header */}
      <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm font-medium text-blue-600">
            <Hospital size={17} />
            MediRoute / Hospitals
          </div>

          <h1 className="text-3xl font-bold tracking-tight text-slate-900">
            Hospital Management
          </h1>

          <p className="mt-2 text-sm text-slate-500">
            Manage hospitals, beds and available medical resources.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            onClick={loadHospitals}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 font-semibold text-slate-600 hover:bg-slate-50"
          >
            <RefreshCw size={17} />
            Refresh
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white shadow-lg shadow-blue-200 transition hover:bg-blue-700"
          >
            <Plus size={19} />
            Add Hospital
          </button>
        </div>
      </div>

      {/* Error and Success */}
      {error && !showModal && (
        <div className="mb-5 flex items-center gap-2 whitespace-pre-line rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          <AlertCircle size={18} className="shrink-0" />
          {error}
        </div>
      )}

      {success && (
        <div className="mb-5 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Statistics */}
      <div className="mb-8 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">

        <StatCard
          title="Total Hospitals"
          value={hospitals.length}
          icon={<Building2 size={22} />}
          color="blue"
        />

        <StatCard
          title="Total Beds"
          value={totalBeds.toLocaleString()}
          icon={<BedDouble size={22} />}
          color="purple"
        />

        <StatCard
          title="Available Beds"
          value={availableBeds.toLocaleString()}
          icon={<HeartPulse size={22} />}
          color="green"
        />

        <StatCard
          title="Available ICU Beds"
          value={totalICU.toLocaleString()}
          icon={<HeartPulse size={22} />}
          color="orange"
        />

      </div>

      {/* Search */}
      <div className="mb-6 flex items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-sm">
        <Search size={20} className="text-slate-400" />

        <input
          type="text"
          placeholder="Search by hospital, location or specialty..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="w-full bg-transparent text-sm outline-none placeholder:text-slate-400"
        />
      </div>

      {/* Loading */}
      {loading && (
        <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
          <RefreshCw className="mx-auto mb-3 animate-spin text-blue-600" size={30} />
          <p className="font-semibold text-slate-600">
            Loading hospitals from database...
          </p>
        </div>
      )}

      {/* Hospital Cards */}
      {!loading && (
        <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">

          {filteredHospitals.map((hospital) => (
            <div
              key={hospital.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-1 hover:shadow-lg"
            >

              <div className="mb-5 flex items-start justify-between">
                <div className="flex gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Building2 size={24} />
                  </div>

                  <div>
                    <h3 className="text-lg font-bold text-slate-900">
                      {hospital.name}
                    </h3>

                    <p className="mt-1 flex items-center gap-1 text-sm text-slate-500">
                      <MapPin size={14} />
                      {hospital.location}
                    </p>
                  </div>
                </div>

                <span className={`rounded-full px-3 py-1 text-xs font-semibold ${
                  hospital.is_active
                    ? 'bg-green-50 text-green-700'
                    : 'bg-red-50 text-red-700'
                }`}>
                  {hospital.is_active ? 'Active' : 'Inactive'}
                </span>
              </div>

              <div className="mb-4 flex items-center gap-2 text-sm text-slate-500">
                <Phone size={15} />
                {hospital.phone}
              </div>

              <div className="mb-5 rounded-xl bg-slate-50 p-3">
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">
                  Specialties
                </p>

                <p className="text-sm font-medium text-slate-700">
                  {hospital.specialties || 'Not specified'}
                </p>
              </div>

              {/* Facilities */}
              <div className="mb-5 flex flex-wrap gap-2">
                {hospital.has_emergency && (
                  <FacilityBadge label="Emergency" />
                )}
                {hospital.has_blood_bank && (
                  <FacilityBadge label="Blood Bank" />
                )}
                {hospital.has_ambulance && (
                  <FacilityBadge label="Ambulance" />
                )}
              </div>

              {/* Bed Information */}
              <div className="grid grid-cols-3 gap-3">

                <ResourceBox
                  label="Total Beds"
                  value={hospital.total_beds}
                />

                <ResourceBox
                  label="Available"
                  value={hospital.available_beds}
                  green
                />

                <ResourceBox
                  label="Available ICU"
                  value={hospital.available_icu_beds}
                  purple
                />

              </div>

              {/* Bed Availability */}
              <div className="mt-5">
                <div className="mb-2 flex justify-between text-xs">
                  <span className="font-medium text-slate-500">
                    Bed Availability
                  </span>

                  <span className="font-bold text-blue-600">
                    {hospital.total_beds > 0
                      ? Math.round(
                          (hospital.available_beds / hospital.total_beds) * 100
                        )
                      : 0}%
                  </span>
                </div>

                <div className="h-2 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-500"
                    style={{
                      width: `${
                        hospital.total_beds > 0
                          ? Math.min(
                              100,
                              (hospital.available_beds / hospital.total_beds) * 100
                            )
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>

              {/* Actions */}
              <div className="mt-5 flex justify-end gap-2 border-t border-slate-100 pt-4">

                <button
                  onClick={() => openEditModal(hospital)}
                  className="flex items-center gap-2 rounded-lg border border-slate-200 px-4 py-2 text-sm font-medium text-slate-600 transition hover:bg-blue-50 hover:text-blue-600"
                >
                  <Pencil size={15} />
                  Edit
                </button>

                <button
                  onClick={() => deleteHospital(hospital.id)}
                  className="flex items-center gap-2 rounded-lg border border-red-100 px-4 py-2 text-sm font-medium text-red-500 transition hover:bg-red-50"
                >
                  <Trash2 size={15} />
                  Delete
                </button>

              </div>

            </div>
          ))}

        </div>
      )}

      {!loading && filteredHospitals.length === 0 && (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <Building2 className="mx-auto mb-3 text-slate-300" size={40} />

          <h3 className="font-bold text-slate-700">
            No hospitals found
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            Try another search or add a new hospital.
          </p>
        </div>
      )}

      {/* Add / Edit Modal */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/60 p-4 backdrop-blur-sm">

          <div className="my-8 w-full max-w-2xl rounded-2xl bg-white shadow-2xl">

            <div className="flex items-center justify-between border-b border-slate-100 p-5">
              <div>
                <h2 className="text-xl font-bold text-slate-900">
                  {editingId ? 'Edit Hospital' : 'Add New Hospital'}
                </h2>

                <p className="mt-1 text-sm text-slate-500">
                  Enter hospital information and available resources.
                </p>
              </div>

              <button
                onClick={() => {
                  setShowModal(false)
                  setError('')
                }}
                className="rounded-lg p-2 text-slate-400 hover:bg-slate-100"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 p-5">

              {error && showModal && (
                <div className="whitespace-pre-line rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {error}
                </div>
              )}

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Hospital Name
                </label>

                <input
                  name="name"
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Enter hospital name"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid gap-4 sm:grid-cols-2">

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Location
                  </label>

                  <input
                    name="location"
                    value={form.location}
                    onChange={handleChange}
                    placeholder="Hospital location"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Contact Number
                  </label>

                  <input
                    name="phone"
                    value={form.phone}
                    onChange={handleChange}
                    placeholder="Contact number"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

              </div>

              <div>
                <label className="mb-1 block text-sm font-semibold text-slate-700">
                  Medical Specialties
                </label>

                <input
                  name="specialties"
                  value={form.specialties}
                  onChange={handleChange}
                  placeholder="e.g. Cardiology, Neurology, ICU"
                  className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                  required
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Total Beds
                  </label>

                  <input
                    type="number"
                    min="1"
                    name="totalBeds"
                    value={form.totalBeds}
                    onChange={handleChange}
                    placeholder="500"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Available Beds
                  </label>

                  <input
                    type="number"
                    min="0"
                    name="availableBeds"
                    value={form.availableBeds}
                    onChange={handleChange}
                    placeholder="50"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Total ICU Beds
                  </label>

                  <input
                    type="number"
                    min="0"
                    name="icuBeds"
                    value={form.icuBeds}
                    onChange={handleChange}
                    placeholder="20"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

                <div>
                  <label className="mb-1 block text-sm font-semibold text-slate-700">
                    Available ICU Beds
                  </label>

                  <input
                    type="number"
                    min="0"
                    name="availableICUBeds"
                    value={form.availableICUBeds}
                    onChange={handleChange}
                    placeholder="5"
                    className="w-full rounded-xl border border-slate-200 px-4 py-3 text-sm outline-none focus:border-blue-500"
                    required
                  />
                </div>

              </div>

              {/* Facilities */}
              <div className="rounded-xl border border-slate-200 p-4">
                <p className="mb-3 text-sm font-semibold text-slate-700">
                  Available Facilities
                </p>

                <div className="grid gap-3 sm:grid-cols-3">

                  <FacilityCheckbox
                    label="Emergency"
                    name="hasEmergency"
                    checked={form.hasEmergency}
                    onChange={handleChange}
                  />

                  <FacilityCheckbox
                    label="Blood Bank"
                    name="hasBloodBank"
                    checked={form.hasBloodBank}
                    onChange={handleChange}
                  />

                  <FacilityCheckbox
                    label="Ambulance"
                    name="hasAmbulance"
                    checked={form.hasAmbulance}
                    onChange={handleChange}
                  />

                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-slate-100 pt-5">

                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false)
                    setError('')
                  }}
                  className="rounded-xl border border-slate-200 px-5 py-3 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-xl bg-blue-600 px-6 py-3 text-sm font-semibold text-white hover:bg-blue-700 disabled:opacity-60"
                >
                  {saving && <RefreshCw size={16} className="animate-spin" />}

                  {saving
                    ? 'Saving...'
                    : editingId
                      ? 'Save Changes'
                      : 'Add Hospital'}
                </button>

              </div>

            </form>

          </div>

        </div>
      )}

    </div>
  )
}

function StatCard({ title, value, icon, color }) {
  const colors = {
    blue: 'bg-blue-50 text-blue-600',
    purple: 'bg-purple-50 text-purple-600',
    green: 'bg-green-50 text-green-600',
    orange: 'bg-orange-50 text-orange-600',
  }

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-medium text-slate-500">{title}</p>

        <div className={`rounded-xl p-3 ${colors[color]}`}>
          {icon}
        </div>
      </div>

      <h2 className="mt-4 text-3xl font-bold text-slate-900">
        {value}
      </h2>
    </div>
  )
}

function ResourceBox({ label, value, green, purple }) {
  let color = 'text-slate-800'

  if (green) color = 'text-green-600'
  if (purple) color = 'text-purple-600'

  return (
    <div className="rounded-xl bg-slate-50 p-3 text-center">
      <p className="text-xs text-slate-400">{label}</p>

      <p className={`mt-1 text-xl font-bold ${color}`}>
        {value ?? 0}
      </p>
    </div>
  )
}

function FacilityBadge({ label }) {
  return (
    <span className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-700">
      {label}
    </span>
  )
}

function FacilityCheckbox({ label, name, checked, onChange }) {
  return (
    <label className="flex cursor-pointer items-center gap-2 text-sm text-slate-600">
      <input
        type="checkbox"
        name={name}
        checked={checked}
        onChange={onChange}
        className="h-4 w-4 accent-blue-600"
      />
      {label}
    </label>
  )
}

export default Hospitals