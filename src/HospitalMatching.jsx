
import { useEffect, useState } from 'react'
import {
  Brain, Search, MapPin, BedDouble, HeartPulse,
  CheckCircle2, AlertCircle, Hospital, ArrowRight,
  Activity, ShieldCheck, RefreshCw,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

function HospitalMatching() {
  const [referrals, setReferrals] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [selectedReferral, setSelectedReferral] = useState('')
  const [requiresICU, setRequiresICU] = useState(false)
  const [requiresBloodBank, setRequiresBloodBank] = useState(false)
  const [requiresEmergency, setRequiresEmergency] = useState(false)
  const [results, setResults] = useState([])
  const [excludedHospitals, setExcludedHospitals] = useState([])
  const [hasSearched, setHasSearched] = useState(false)
  const [loading, setLoading] = useState(true)
  const [matching, setMatching] = useState(false)
  const [error, setError] = useState('')

  const getHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('medroute-access')}`,
  })

  // Safely read JSON responses
  const readResponse = async (response) => {
    const text = await response.text()

    try {
      return text ? JSON.parse(text) : {}
    } catch {
      throw new Error(
        `Server returned an invalid response (HTTP ${response.status}). Check Django terminal.`
      )
    }
  }

  const loadData = async () => {
    setLoading(true)
    setError('')

    try {
      const [referralResponse, hospitalResponse] = await Promise.all([
        fetch(`${API_URL}/referrals/`, {
          headers: getHeaders(),
        }),
        fetch(`${API_URL}/hospitals/`, {
          headers: getHeaders(),
        }),
      ])

      if (
        referralResponse.status === 401 ||
        hospitalResponse.status === 401
      ) {
        throw new Error('Session expired. Please log in again.')
      }

      const referralData = await readResponse(referralResponse)
      const hospitalData = await readResponse(hospitalResponse)

      if (!referralResponse.ok) {
        throw new Error(
          referralData.message || referralData.detail || 'Failed to load referrals.'
        )
      }

      if (!hospitalResponse.ok) {
        throw new Error(
          hospitalData.message || hospitalData.detail || 'Failed to load hospitals.'
        )
      }

      setReferrals(
        Array.isArray(referralData)
          ? referralData
          : referralData.referrals || []
      )

      setHospitals(
        Array.isArray(hospitalData)
          ? hospitalData
          : hospitalData.hospitals || []
      )
    } catch (err) {
      setError(err.message || 'Unable to load data.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    loadData()
  }, [])

  const runMatching = async () => {
    if (!selectedReferral) {
      setError('Please select a patient referral first.')
      return
    }

    const referral = referrals.find(
      (item) => String(item.id) === String(selectedReferral)
    )

    if (!referral) {
      setError('Selected referral not found.')
      return
    }

    setMatching(true)
    setError('')
    setResults([])
    setExcludedHospitals([])
    setHasSearched(false)

    try {
      const response = await fetch(
        `${API_URL}/hospital-matching/`,
        {
          method: 'POST',
          headers: getHeaders(),
          body: JSON.stringify({
            specialty: referral.specialty,
            requires_icu: requiresICU,
            requires_blood_bank: requiresBloodBank,
            requires_emergency: requiresEmergency,
          }),
        }
      )

      if (response.status === 401) {
        throw new Error('Session expired. Please log in again.')
      }

      const data = await readResponse(response)

      if (!response.ok) {
        throw new Error(
          data.message || data.detail || 'Hospital matching failed.'
        )
      }

      setResults(data.recommendations || [])
      setExcludedHospitals(data.excluded_hospitals || [])
      setHasSearched(true)
    } catch (err) {
      setError(err.message || 'Unable to find matching hospitals.')
    } finally {
      setMatching(false)
    }
  }

  const selectedPatient = referrals.find(
    (item) => String(item.id) === String(selectedReferral)
  )

  const handleReferralChange = (value) => {
    setSelectedReferral(value)
    setResults([])
    setExcludedHospitals([])
    setHasSearched(false)
    setError('')

    const referral = referrals.find(
      (item) => String(item.id) === String(value)
    )

    setRequiresICU(referral ? referral.requires_icu : false)
  }

  return (
    <div className="min-h-screen bg-slate-50 p-6 md:p-8">
      <div className="mx-auto max-w-7xl">

        <div className="mb-8">
          <div className="mb-3 flex items-center gap-3">
            <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
              <Brain size={27} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-slate-800">
                Intelligent Hospital Matching
              </h1>
              <p className="text-sm text-slate-500">
                Find the most suitable hospital for patient referral.
              </p>
            </div>
          </div>
        </div>

        <div className="mb-7 rounded-2xl border border-blue-100 bg-blue-50 p-4">
          <div className="flex items-start gap-3">
            <Activity className="mt-1 text-blue-600" size={20} />
            <div>
              <h3 className="font-semibold text-blue-900">
                Backend-Powered Hospital Recommendation
              </h3>
              <p className="mt-1 text-sm text-blue-700">
                Django evaluates specialty compatibility, available beds,
                ICU availability, emergency services, blood bank facilities
                and distance when location coordinates are provided.
                Recommendations are generated using a rule-based algorithm.
              </p>
            </div>
          </div>
        </div>

        <div className="mb-8 rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">

          <div className="mb-5 flex items-center justify-between">
            <h2 className="text-lg font-bold text-slate-800">
              Find Best Matching Hospitals
            </h2>

            <button
              onClick={loadData}
              disabled={loading}
              className="flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-sm font-medium text-slate-600 hover:bg-slate-50"
            >
              <RefreshCw size={15} />
              Refresh
            </button>
          </div>

          <label className="mb-2 block text-sm font-semibold text-slate-700">
            Select Patient Referral
          </label>

          <select
            value={selectedReferral}
            onChange={(e) => handleReferralChange(e.target.value)}
            disabled={loading}
            className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 outline-none focus:border-blue-500"
          >
            <option value="">Choose a patient...</option>

            {referrals.map((referral) => (
              <option key={referral.id} value={referral.id}>
                {referral.patient_name} — {referral.specialty} ({referral.priority})
              </option>
            ))}
          </select>

          {selectedPatient && (
            <div className="mt-5 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-3">
              <div>
                <p className="text-xs text-slate-500">Patient</p>
                <p className="font-semibold text-slate-800">
                  {selectedPatient.patient_name}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Required Specialty</p>
                <p className="font-semibold text-slate-800">
                  {selectedPatient.specialty}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-500">Priority</p>
                <p className="font-semibold text-slate-800">
                  {selectedPatient.priority}
                </p>
              </div>
            </div>
          )}

          <div className="mt-5 space-y-3">

            {[
              {
                label: 'Patient requires ICU',
                description: 'Only recommend hospitals with available ICU beds.',
                checked: requiresICU,
                change: setRequiresICU,
              },
              {
                label: 'Blood Bank Required',
                description: 'Prefer hospitals with blood bank facilities.',
                checked: requiresBloodBank,
                change: setRequiresBloodBank,
              },
              {
                label: 'Emergency Service Required',
                description: 'Only recommend hospitals with emergency facilities.',
                checked: requiresEmergency,
                change: setRequiresEmergency,
              },
            ].map((item) => (
              <label
                key={item.label}
                className="flex cursor-pointer items-center gap-3 rounded-xl border border-slate-200 p-4"
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => {
                    item.change(e.target.checked)
                    setResults([])
                    setExcludedHospitals([])
                    setHasSearched(false)
                  }}
                  className="h-5 w-5 accent-blue-600"
                />
                <div>
                  <p className="font-semibold text-slate-800">
                    {item.label}
                  </p>
                  <p className="text-xs text-slate-500">
                    {item.description}
                  </p>
                </div>
              </label>
            ))}

          </div>

          <button
            onClick={runMatching}
            disabled={matching || loading || !selectedReferral}
            className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 font-semibold text-white transition hover:bg-blue-700 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          >
            {matching ? (
              <>
                <RefreshCw size={19} className="animate-spin" />
                Finding Hospitals...
              </>
            ) : (
              <>
                <Search size={19} />
                Find Best Hospitals
                <ArrowRight size={18} />
              </>
            )}
          </button>
        </div>

        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {loading && (
          <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
            <RefreshCw className="mx-auto mb-3 animate-spin text-blue-600" size={30} />
            <p className="font-semibold text-slate-700">
              Loading referrals and hospitals...
            </p>
          </div>
        )}

        {hasSearched && (
          <div>
            <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-xl font-bold text-slate-800">
                  Matching Results
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Hospitals ranked by backend matching score and eligibility.
                </p>
              </div>
              <span className="rounded-full bg-blue-100 px-3 py-1 text-sm font-semibold text-blue-700">
                {results.length} Recommended
              </span>
            </div>

            {results.length === 0 ? (
              <div className="rounded-2xl bg-white p-10 text-center shadow-sm">
                <Hospital className="mx-auto mb-3 text-slate-400" size={40} />
                <p className="font-semibold text-slate-700">
                  No matching hospitals found
                </p>
                <p className="mt-1 text-sm text-slate-500">
                  No hospital currently satisfies the selected requirements.
                </p>
              </div>
            ) : (
              <div className="space-y-4">
                {results.map((recommendation, index) => {
                  const hospital = recommendation.hospital || {}

                  return (
                    <div
                      key={hospital.id || index}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    >
                      <div className="flex flex-col justify-between gap-4 sm:flex-row">
                        <div className="flex gap-4">
                          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                            <Hospital size={25} />
                          </div>
                          <div>
                            <div className="mb-1 flex flex-wrap items-center gap-2">
                              <h3 className="font-bold text-slate-800">
                                {hospital.name || 'Hospital'}
                              </h3>
                              {index === 0 && (
                                <span className="rounded-full bg-green-100 px-2 py-1 text-xs font-bold text-green-700">
                                  BEST MATCH
                                </span>
                              )}
                            </div>
                            <p className="flex items-center gap-1 text-sm text-slate-500">
                              <MapPin size={14} />
                              {hospital.location || 'Location unavailable'}
                            </p>
                          </div>
                        </div>

                        <div className="text-left sm:text-right">
                          <p className="text-3xl font-bold text-blue-600">
                            {Number(recommendation.match_score || 0).toFixed(1)}%
                          </p>
                          <p className="text-xs text-slate-500">
                            Matching Score
                          </p>
                          {recommendation.distance_km != null && (
                            <p className="mt-1 text-xs text-slate-500">
                              Distance: {recommendation.distance_km} km
                            </p>
                          )}
                        </div>
                      </div>

                      <div className="my-5 grid grid-cols-2 gap-3 sm:grid-cols-3">
                        <div className="rounded-xl bg-slate-50 p-3">
                          <BedDouble className="mb-2 text-blue-600" size={20} />
                          <p className="text-xs text-slate-500">Available Beds</p>
                          <p className="font-bold text-slate-800">
                            {hospital.available_beds ?? 'N/A'}
                          </p>
                        </div>

                        <div className="rounded-xl bg-slate-50 p-3">
                          <HeartPulse className="mb-2 text-red-500" size={20} />
                          <p className="text-xs text-slate-500">Available ICU Beds</p>
                          <p className="font-bold text-slate-800">
                            {hospital.available_icu_beds ?? 'N/A'}
                          </p>
                        </div>

                        <div className="col-span-2 rounded-xl bg-slate-50 p-3 sm:col-span-1">
                          <ShieldCheck className="mb-2 text-green-600" size={20} />
                          <p className="text-xs text-slate-500">Hospital Status</p>
                          <p className="font-bold text-green-600">Active</p>
                        </div>
                      </div>

                      <div className="border-t border-slate-100 pt-4">
                        <p className="mb-2 text-sm font-semibold text-slate-700">
                          Matching Analysis
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {(recommendation.reasons || []).map((reason, i) => (
                            <span
                              key={i}
                              className="flex items-center gap-1 rounded-full bg-green-50 px-3 py-1 text-xs text-green-700"
                            >
                              <CheckCircle2 size={13} />
                              {reason}
                            </span>
                          ))}
                        </div>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {excludedHospitals.length > 0 && (
              <div className="mt-7 rounded-2xl border border-amber-200 bg-amber-50 p-5">
                <div className="mb-3 flex items-center gap-2">
                  <AlertCircle className="text-amber-600" size={20} />
                  <h3 className="font-bold text-amber-900">
                    Excluded Hospitals
                  </h3>
                </div>
                <p className="mb-4 text-sm text-amber-800">
                  These hospitals did not satisfy the required matching conditions.
                </p>
                <div className="space-y-3">
                  {excludedHospitals.map((item, index) => (
                    <div
                      key={item.id || index}
                      className="rounded-xl border border-amber-200 bg-white p-3"
                    >
                      <p className="font-semibold text-slate-800">
                        {item.name || item.hospital?.name || 'Hospital'}
                      </p>
                      {(item.reasons || []).map((reason, i) => (
                        <p key={i} className="mt-1 text-xs text-red-600">
                          • {reason}
                        </p>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {!loading && referrals.length === 0 && (
          <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No referrals found. Create a patient referral first from the Referrals section.
          </div>
        )}

        {!loading && hospitals.length === 0 && (
          <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
            No hospitals found. Add hospitals first from the Hospitals section.
          </div>
        )}

      </div>
    </div>
  )
}

export default HospitalMatching
