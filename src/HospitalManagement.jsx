import { useEffect, useState } from 'react'
import {
  Plus,
  Pencil,
  Trash2,
  X,
  Building2,
  MapPin,
  Phone,
  BedDouble,
  Loader2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const emptyForm = {
  name: '',
  location: '',
  phone: '',
  specialties: '',
  total_beds: '',
  available_beds: '',
  total_icu_beds: '',
  available_icu_beds: '',
  has_emergency: true,
  has_blood_bank: false,
  has_ambulance: false,
  latitude: '',
  longitude: '',
}

const specialtyOptions = [
  'Cardiology',
  'Neurology',
  'Orthopedics',
  'General Medicine',
  'Pediatrics',
  'Gynecology',
  'Oncology',
  'Nephrology',
  'Urology',
  'Dermatology',
  'ENT',
  'Emergency Medicine',
  'Surgery',
]

export default function HospitalManagement({ onSaved }) {
  const [hospitals, setHospitals] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editingId, setEditingId] = useState(null)

  const [showForm, setShowForm] = useState(false)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)

  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

  const getHeaders = () => {
    const token = localStorage.getItem('medroute-access')

    return {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    }
  }

  const loadHospitals = async () => {
    setLoading(true)
    setError('')

    try {
      const response = await fetch(`${API_URL}/hospitals/`, {
        headers: getHeaders(),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.message || data.detail || 'Unable to load hospitals.'
        )
      }

      setHospitals(data.hospitals || [])
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadHospitals()
  }, [])

  const updateField = (e) => {
    const { name, value, type, checked } = e.target

    setForm((previous) => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const openAddForm = () => {
    setEditingId(null)
    setForm(emptyForm)
    setError('')
    setMessage('')
    setShowForm(true)
  }

  const openEditForm = (hospital) => {
    setEditingId(hospital.id)

    setForm({
      name: hospital.name || '',
      location: hospital.location || '',
      phone: hospital.phone || '',
      specialties: Array.isArray(hospital.specialties)
        ? hospital.specialties.join(', ')
        : '',
      total_beds: hospital.total_beds ?? '',
      available_beds: hospital.available_beds ?? '',
      total_icu_beds: hospital.total_icu_beds ?? '',
      available_icu_beds: hospital.available_icu_beds ?? '',
      has_emergency: Boolean(hospital.has_emergency),
      has_blood_bank: Boolean(hospital.has_blood_bank),
      has_ambulance: Boolean(hospital.has_ambulance),
      latitude: hospital.latitude ?? '',
      longitude: hospital.longitude ?? '',
    })

    setError('')
    setMessage('')
    setShowForm(true)
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    setError('')
    setMessage('')

    if (
      Number(form.available_beds) > Number(form.total_beds) ||
      Number(form.available_icu_beds) > Number(form.total_icu_beds)
    ) {
      setError('Available beds cannot exceed total beds.')
      return
    }

    const payload = {
      name: form.name.trim(),
      location: form.location.trim(),
      phone: form.phone.trim(),

      specialties: form.specialties
        .split(',')
        .map((item) => item.trim())
        .filter(Boolean),

      total_beds: Number(form.total_beds),
      available_beds: Number(form.available_beds),
      total_icu_beds: Number(form.total_icu_beds),
      available_icu_beds: Number(form.available_icu_beds),

      has_emergency: form.has_emergency,
      has_blood_bank: form.has_blood_bank,
      has_ambulance: form.has_ambulance,

      latitude: form.latitude === '' ? null : Number(form.latitude),
      longitude: form.longitude === '' ? null : Number(form.longitude),
    }

    const token = localStorage.getItem('medroute-access')

    if (!token) {
      setError('Login session expired. Please sign in again.')
      return
    }

    setSaving(true)

    try {
      const url = editingId
        ? `${API_URL}/hospitals/${editingId}/`
        : `${API_URL}/hospitals/`

      const response = await fetch(url, {
        method: editingId ? 'PATCH' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        const detail = data.errors || data.message || data.detail

        throw new Error(
          typeof detail === 'object'
            ? JSON.stringify(detail)
            : detail || 'Unable to save hospital.'
        )
      }

      setMessage(
        editingId
          ? 'Hospital information updated successfully!'
          : 'New hospital added successfully!'
      )

      setShowForm(false)
      setForm(emptyForm)
      setEditingId(null)

      await loadHospitals()

      if (onSaved) {
        await onSaved()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (hospital) => {
    const confirmed = window.confirm(
      `Are you sure you want to delete ${hospital.name}?`
    )

    if (!confirmed) return

    setError('')
    setMessage('')
    setDeleting(hospital.id)

    try {
      const response = await fetch(
        `${API_URL}/hospitals/${hospital.id}/`,
        {
          method: 'DELETE',
          headers: getHeaders(),
        }
      )

      if (!response.ok) {
        const data = await response.json()
        throw new Error(
          data.message || data.detail || 'Unable to delete hospital.'
        )
      }

      setMessage(`${hospital.name} deleted successfully!`)

      await loadHospitals()

      if (onSaved) {
        await onSaved()
      }
    } catch (err) {
      setError(err.message)
    } finally {
      setDeleting(null)
    }
  }

  const inputClass =
    'w-full rounded-xl border border-white/10 bg-[#0b0f19] px-4 py-3 text-sm text-white outline-none focus:border-emerald-500'

  const labelClass =
    'mb-2 block text-sm font-medium text-slate-300'

  return (
    <section className="space-y-5">

      {/* HEADER */}

      <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">

        <div>
          <h3 className="text-xl font-bold">
            Hospital Management
          </h3>

          <p className="mt-1 text-sm text-slate-400">
            Add, update and manage hospitals in the MediRoute network.
          </p>
        </div>

        <div className="flex gap-2">

          <button
            onClick={loadHospitals}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm hover:bg-white/10"
          >
            <RefreshCw
              size={16}
              className={loading ? 'animate-spin' : ''}
            />
            Refresh
          </button>

          <button
            onClick={openAddForm}
            className="flex items-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold hover:bg-emerald-500"
          >
            <Plus size={18} />
            Add Hospital
          </button>

        </div>

      </div>

      {/* SUCCESS */}

      {message && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 size={18} />
          {message}
        </div>
      )}

      {/* ERROR */}

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* HOSPITAL FORM */}

      {showForm && (
        <div className="rounded-2xl border border-emerald-500/20 bg-[#151b29] p-5">

          <div className="mb-5 flex items-center justify-between">

            <div>
              <h4 className="text-lg font-semibold">
                {editingId ? 'Edit Hospital' : 'Register New Hospital'}
              </h4>

              <p className="mt-1 text-xs text-slate-400">
                Enter accurate hospital information and available resources.
              </p>
            </div>

            <button
              onClick={() => setShowForm(false)}
              className="rounded-lg p-2 text-slate-400 hover:bg-white/10 hover:text-white"
            >
              <X size={20} />
            </button>

          </div>

          <form onSubmit={handleSubmit} className="space-y-5">

            {/* BASIC INFORMATION */}

            <div className="grid gap-4 md:grid-cols-2">

              <div>
                <label className={labelClass}>Hospital Name *</label>
                <input
                  required
                  name="name"
                  value={form.name}
                  onChange={updateField}
                  placeholder="e.g. Dhaka Medical College Hospital"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Location / Address *</label>
                <input
                  required
                  name="location"
                  value={form.location}
                  onChange={updateField}
                  placeholder="e.g. Bakshibazar, Dhaka"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Phone Number *</label>
                <input
                  required
                  name="phone"
                  value={form.phone}
                  onChange={updateField}
                  placeholder="Hospital contact number"
                  className={inputClass}
                />
              </div>

              <div>
                <label className={labelClass}>Specialties *</label>
                <input
                  required
                  name="specialties"
                  value={form.specialties}
                  onChange={updateField}
                  placeholder="Cardiology, Neurology, Orthopedics"
                  className={inputClass}
                />
                <p className="mt-1 text-xs text-slate-500">
                  Separate multiple specialties with commas.
                </p>
              </div>

            </div>

            {/* BED INFORMATION */}

            <div>
              <h5 className="mb-3 font-semibold text-emerald-400">
                Hospital Bed Information
              </h5>

              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">

                <div>
                  <label className={labelClass}>Total Beds *</label>
                  <input
                    required
                    min="0"
                    type="number"
                    name="total_beds"
                    value={form.total_beds}
                    onChange={updateField}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Available Beds *</label>
                  <input
                    required
                    min="0"
                    type="number"
                    name="available_beds"
                    value={form.available_beds}
                    onChange={updateField}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Total ICU Beds *</label>
                  <input
                    required
                    min="0"
                    type="number"
                    name="total_icu_beds"
                    value={form.total_icu_beds}
                    onChange={updateField}
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Available ICU Beds *</label>
                  <input
                    required
                    min="0"
                    type="number"
                    name="available_icu_beds"
                    value={form.available_icu_beds}
                    onChange={updateField}
                    className={inputClass}
                  />
                </div>

              </div>
            </div>

            {/* FACILITIES */}

            <div>
              <h5 className="mb-3 font-semibold text-emerald-400">
                Hospital Facilities
              </h5>

              <div className="grid gap-3 sm:grid-cols-3">

                {[
                  ['has_emergency', 'Emergency Facility'],
                  ['has_blood_bank', 'Blood Bank'],
                  ['has_ambulance', 'Ambulance Service'],
                ].map(([name, label]) => (

                  <label
                    key={name}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-white/10 bg-[#0b0f19] p-4"
                  >
                    <input
                      type="checkbox"
                      name={name}
                      checked={form[name]}
                      onChange={updateField}
                      className="h-4 w-4 accent-emerald-500"
                    />

                    <span className="text-sm text-slate-300">
                      {label}
                    </span>
                  </label>

                ))}

              </div>
            </div>

            {/* GPS */}

            <div>
              <h5 className="mb-3 font-semibold text-emerald-400">
                Hospital GPS Coordinates
              </h5>

              <div className="grid gap-4 md:grid-cols-2">

                <div>
                  <label className={labelClass}>Latitude</label>
                  <input
                    type="number"
                    step="any"
                    name="latitude"
                    value={form.latitude}
                    onChange={updateField}
                    placeholder="e.g. 23.725"
                    className={inputClass}
                  />
                </div>

                <div>
                  <label className={labelClass}>Longitude</label>
                  <input
                    type="number"
                    step="any"
                    name="longitude"
                    value={form.longitude}
                    onChange={updateField}
                    placeholder="e.g. 90.398"
                    className={inputClass}
                  />
                </div>

              </div>
            </div>

            {/* ACTIONS */}

            <div className="flex flex-wrap justify-end gap-3 border-t border-white/10 pt-5">

              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-white/10 px-5 py-3 text-sm text-slate-300 hover:bg-white/5"
              >
                Cancel
              </button>

              <button
                type="submit"
                disabled={saving}
                className="flex items-center gap-2 rounded-xl bg-emerald-600 px-6 py-3 text-sm font-semibold hover:bg-emerald-500 disabled:opacity-50"
              >
                {saving ? (
                  <>
                    <Loader2 size={17} className="animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <CheckCircle2 size={17} />
                    {editingId ? 'Update Hospital' : 'Save Hospital'}
                  </>
                )}
              </button>

            </div>

          </form>
        </div>
      )}

      {/* HOSPITAL LIST */}

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-white/10 bg-[#151b29] py-12 text-emerald-400">
          <Loader2 size={23} className="animate-spin" />
          Loading hospitals...
        </div>
      ) : hospitals.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-[#151b29] p-10 text-center">

          <Building2 size={35} className="mx-auto mb-3 text-slate-500" />

          <p className="font-semibold text-slate-300">
            No hospitals registered yet.
          </p>

          <p className="mt-2 text-sm text-slate-500">
            Click Add Hospital to register the first hospital.
          </p>

        </div>
      ) : (

        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">

          {hospitals.map((hospital) => (

            <div
              key={hospital.id}
              className="rounded-2xl border border-white/10 bg-[#151b29] p-5"
            >

              <div className="flex items-start justify-between gap-3">

                <div className="flex items-center gap-3">

                  <div className="rounded-xl bg-blue-500/10 p-3 text-blue-400">
                    <Building2 size={22} />
                  </div>

                  <div>
                    <h4 className="font-semibold text-white">
                      {hospital.name}
                    </h4>

                    <p className="mt-1 text-xs text-slate-500">
                      Hospital ID: #{hospital.id}
                    </p>
                  </div>

                </div>

                <span className={`rounded-full px-2 py-1 text-xs ${
                  Number(hospital.available_beds) > 0
                    ? 'bg-emerald-500/10 text-emerald-400'
                    : 'bg-red-500/10 text-red-400'
                }`}>
                  {Number(hospital.available_beds) > 0 ? 'Available' : 'Full'}
                </span>

              </div>

              <div className="mt-4 space-y-2 text-sm text-slate-400">

                <p className="flex items-center gap-2">
                  <MapPin size={15} />
                  {hospital.location}
                </p>

                <p className="flex items-center gap-2">
                  <Phone size={15} />
                  {hospital.phone || 'Not provided'}
                </p>

              </div>

              <div className="mt-5 grid grid-cols-3 gap-2">

                <div className="rounded-lg bg-white/5 p-3">
                  <p className="text-lg font-bold">
                    {hospital.total_beds}
                  </p>
                  <p className="text-xs text-slate-500">Total Beds</p>
                </div>

                <div className="rounded-lg bg-white/5 p-3">
                  <p className="text-lg font-bold text-emerald-400">
                    {hospital.available_beds}
                  </p>
                  <p className="text-xs text-slate-500">Available</p>
                </div>

                <div className="rounded-lg bg-white/5 p-3">
                  <p className="text-lg font-bold text-purple-400">
                    {hospital.available_icu_beds}/{hospital.total_icu_beds}
                  </p>
                  <p className="text-xs text-slate-500">ICU Beds</p>
                </div>

              </div>

              <div className="mt-4 flex flex-wrap gap-2">

                {(hospital.specialties || []).map((specialty) => (
                  <span
                    key={specialty}
                    className="rounded-full bg-blue-500/10 px-2 py-1 text-xs text-blue-300"
                  >
                    {specialty}
                  </span>
                ))}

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

              <div className="mt-5 flex gap-2 border-t border-white/10 pt-4">

                <button
                  onClick={() => openEditForm(hospital)}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-blue-500/20 bg-blue-500/10 px-3 py-2.5 text-sm text-blue-400 hover:bg-blue-500/20"
                >
                  <Pencil size={15} />
                  Edit
                </button>

                <button
                  onClick={() => handleDelete(hospital)}
                  disabled={deleting === hospital.id}
                  className="flex flex-1 items-center justify-center gap-2 rounded-xl border border-red-500/20 bg-red-500/10 px-3 py-2.5 text-sm text-red-400 hover:bg-red-500/20 disabled:opacity-50"
                >
                  {deleting === hospital.id ? (
                    <Loader2 size={15} className="animate-spin" />
                  ) : (
                    <Trash2 size={15} />
                  )}
                  Delete
                </button>

              </div>

            </div>

          ))}

        </div>
      )}

      <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 p-4 text-xs leading-6 text-slate-400">
        Hospital information is saved in the Django backend database.
        Doctor Hospital Matching uses the registered hospital's specialties,
        bed availability, ICU capacity and facilities.
      </div>

    </section>
  )
}