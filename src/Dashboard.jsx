
import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

import {
  HeartPulse,
  Activity,
  ShieldCheck,
  Eye,
  EyeOff,
  ArrowRight,
  Mail,
  LockKeyhole,
  User,
  Stethoscope,
  Hospital,
  Ambulance,
  UserRound,
  CheckCircle2,
  Shield,
  Phone,
  Loader2,
  Truck,
  MapPin,
} from 'lucide-react'

const API_URL =
  import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

function Login({ onLogin }) {
  const [isLogin, setIsLogin] = useState(true)
  const [showPassword, setShowPassword] = useState(false)
  const [role, setRole] = useState('Doctor')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [hospitals, setHospitals] = useState([])
  const [hospitalLoading, setHospitalLoading] = useState(false)
  const [hospitalId, setHospitalId] = useState('')

  const [form, setForm] = useState({
    username: '',
    email: '',
    password: '',
    first_name: '',
    last_name: '',
    phone: '',
    ambulance_vehicle_number: '',
  })

  const roles = [
    { name: 'Doctor', icon: Stethoscope },
    { name: 'Hospital Staff', icon: Hospital },
    { name: 'Ambulance Crew', icon: Ambulance },
    { name: 'Patient / Attendant', icon: UserRound },
    { name: 'DGHS Admin', icon: Shield },
  ]

  // CHECK WHETHER SELECTED ROLE NEEDS HOSPITAL
  const requiresHospital =
    role === 'Hospital Staff' ||
    role === 'Ambulance Crew'

  // FETCH HOSPITALS
  useEffect(() => {
    if (isLogin || !requiresHospital) {
      return
    }

    const controller = new AbortController()

    const fetchHospitals = async () => {
      setHospitalLoading(true)
      setError('')

      try {
        const response = await fetch(`${API_URL}/hospitals/`, {
          method: 'GET',
          headers: {
            'Content-Type': 'application/json',
          },
          signal: controller.signal,
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            data.detail || 'Unable to load hospitals.'
          )
        }

        const hospitalList = Array.isArray(data)
          ? data
          : data.hospitals || data.results || []

        setHospitals(hospitalList)

      } catch (err) {
        if (err.name !== 'AbortError') {
          setError(
            err.message || 'Failed to load hospitals.'
          )
        }
      } finally {
        if (!controller.signal.aborted) {
          setHospitalLoading(false)
        }
      }
    }

    fetchHospitals()

    return () => controller.abort()
  }, [isLogin, requiresHospital])

  // FORMAT BACKEND ERROR
  const formatError = (value) => {
    if (typeof value === 'string') {
      return value
    }

    if (Array.isArray(value)) {
      return value.map(formatError).join(' ')
    }

    if (value && typeof value === 'object') {
      return Object.entries(value)
        .map(([key, val]) => `${key}: ${formatError(val)}`)
        .join(' | ')
    }

    return String(value ?? '')
  }

  // LOGIN AND REGISTRATION
  const handleSubmit = async (e) => {
    e.preventDefault()

    setError('')
    setLoading(true)

    try {
      // LOGIN
      if (isLogin) {
        const response = await fetch(`${API_URL}/login/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            username: form.username.trim(),
            password: form.password,
          }),
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            formatError(data.detail || data)
          )
        }

        if (!data.access || !data.user || !data.user.role) {
          throw new Error(
            'Invalid login response from server.'
          )
        }

        if (data.user.role !== role) {
          throw new Error(
            `This account belongs to ${data.user.role}. Please select the correct role.`
          )
        }

        localStorage.setItem(
          'medroute-access',
          data.access
        )

        localStorage.setItem(
          'medroute-refresh',
          data.refresh
        )

        onLogin({
          ...data.user,
          access: data.access,
          refresh: data.refresh,
        })
      }

      // REGISTRATION
      else {
        if (requiresHospital && !hospitalId) {
          throw new Error(
            'Please select your hospital.'
          )
        }

        if (
          role === 'Ambulance Crew' &&
          !form.ambulance_vehicle_number.trim()
        ) {
          throw new Error(
            'Ambulance vehicle registration number is required.'
          )
        }

        if (role === 'DGHS Admin') {
          throw new Error(
            'DGHS Admin accounts cannot be created through public registration.'
          )
        }

        const registrationData = {
          username: form.username.trim(),
          email: form.email.trim(),
          password: form.password,
          first_name: form.first_name.trim(),
          last_name: form.last_name.trim(),
          role: role,
          phone: form.phone.trim(),

          ...(requiresHospital && {
            hospital: Number(hospitalId),
          }),

          ...(role === 'Ambulance Crew' && {
            ambulance_vehicle_number:
              form.ambulance_vehicle_number.trim(),
          }),
        }

        const response = await fetch(`${API_URL}/register/`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(registrationData),
        })

        const data = await response.json()

        if (!response.ok) {
          throw new Error(
            formatError(data.errors || data.detail || data)
          )
        }

        alert(
          'Registration successful! Please sign in.'
        )

        setIsLogin(true)

        setForm({
          username: form.username,
          email: '',
          password: '',
          first_name: '',
          last_name: '',
          phone: '',
          ambulance_vehicle_number: '',
        })

        setHospitalId('')
        setError('')
      }

    } catch (err) {
      setError(
        err.message ||
        'Something went wrong. Please try again.'
      )
    } finally {
      setLoading(false)
    }
  }

  // SWITCH LOGIN / REGISTER
  const changeMode = (loginMode) => {
    setIsLogin(loginMode)
    setError('')
    setHospitalId('')
  }

  // CHANGE ROLE
  const changeRole = (newRole) => {
    setRole(newRole)
    setHospitalId('')

    setForm(prev => ({
      ...prev,
      ambulance_vehicle_number: '',
    }))

    setError('')
  }

  return (
    <div className="min-h-screen bg-[#f4f7fc] flex items-center justify-center p-4 sm:p-8">

      <div className="w-full max-w-6xl min-h-[680px] bg-white rounded-3xl shadow-2xl overflow-hidden grid lg:grid-cols-2">

        {/* LEFT PANEL */}

        <div className="relative hidden lg:flex flex-col justify-between bg-[#102d59] p-12 text-white overflow-hidden">

          <div className="absolute w-96 h-96 rounded-full border border-blue-300/10 -top-32 -left-32" />

          <div className="absolute w-[500px] h-[500px] rounded-full border border-blue-300/10 -bottom-52 -right-32" />

          <div className="relative z-10 flex items-center gap-3">

            <div className="bg-white/10 p-3 rounded-xl">
              <HeartPulse size={30} />
            </div>

            <div>
              <h1 className="text-2xl font-bold">
                MediRoute
              </h1>

              <p className="text-blue-200 text-xs tracking-widest">
                SMART HEALTHCARE NETWORK
              </p>
            </div>

          </div>

          <div className="relative z-10">

            <div className="inline-flex items-center gap-2 bg-white/10 rounded-full px-4 py-2 text-sm mb-8">
              <Activity size={16} />
              Intelligent Patient Referral System
            </div>

            <h2 className="text-5xl font-bold leading-tight">
              Connecting Hospitals.
              <br />

              <span className="text-blue-300">
                Saving Lives.
              </span>
            </h2>

            <p className="text-blue-100/80 leading-7 mt-6 max-w-md">
              Connect doctors, hospitals and emergency services
              through one intelligent healthcare platform.
            </p>

            <div className="mt-10 space-y-5">

              {[
                'Intelligent hospital recommendations',
                'Healthcare resource coordination',
                'Seamless patient referral tracking',
                'Multi-role healthcare management',
              ].map(item => (
                <div
                  key={item}
                  className="flex items-center gap-3 text-blue-100"
                >
                  <CheckCircle2
                    size={19}
                    className="text-emerald-300"
                  />

                  {item}
                </div>
              ))}

            </div>

          </div>

          <div className="relative z-10 text-xs text-blue-200/70">
            © 2026 MediRoute. All rights reserved.
          </div>

        </div>

        {/* RIGHT PANEL */}

        <div className="flex flex-col justify-center p-7 sm:p-12 lg:p-14">

          {/* MOBILE LOGO */}

          <div className="lg:hidden flex items-center gap-3 mb-8">

            <HeartPulse
              size={30}
              className="text-blue-600"
            />

            <h1 className="text-2xl font-bold text-[#102d59]">
              MediRoute
            </h1>

          </div>

          <div className="max-w-md w-full mx-auto">

            <p className="text-blue-600 font-semibold text-sm mb-3">
              WELCOME TO MEDIROUTE
            </p>

            <h2 className="text-3xl font-bold text-slate-900">
              {isLogin ? 'Welcome back!' : 'Create an account'}
            </h2>

            <p className="text-slate-500 mt-2 mb-8">
              {isLogin
                ? 'Select your role and sign in to MediRoute.'
                : 'Join the MediRoute healthcare network.'}
            </p>

            {/* LOGIN / REGISTER TABS */}

            <div className="flex bg-slate-100 rounded-xl p-1 mb-7">

              <button
                type="button"
                onClick={() => changeMode(true)}
                className={`w-1/2 py-3 rounded-lg font-semibold text-sm ${
                  isLogin
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Sign In
              </button>

              <button
                type="button"
                onClick={() => changeMode(false)}
                className={`w-1/2 py-3 rounded-lg font-semibold text-sm ${
                  !isLogin
                    ? 'bg-white text-blue-700 shadow-sm'
                    : 'text-slate-500'
                }`}
              >
                Register
              </button>

            </div>

            <motion.form
              key={isLogin ? 'login' : 'register'}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onSubmit={handleSubmit}
              className="space-y-5"
            >

              {/* USERNAME */}

              <div>

                <label className="block text-sm font-semibold mb-2">
                  Username
                </label>

                <div className="relative">

                  <User
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={19}
                  />

                  <input
                    required
                    value={form.username}
                    onChange={e =>
                      setForm({
                        ...form,
                        username: e.target.value,
                      })
                    }
                    placeholder="Enter your username"
                    className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                  />

                </div>

              </div>

              {/* REGISTRATION FIELDS */}

              {!isLogin && (
                <>

                  {/* FIRST NAME */}

                  <div>

                    <label className="block text-sm font-semibold mb-2">
                      First Name
                    </label>

                    <input
                      required
                      type="text"
                      value={form.first_name}
                      onChange={e =>
                        setForm({
                          ...form,
                          first_name: e.target.value,
                        })
                      }
                      placeholder="Enter first name"
                      className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                    />

                  </div>

                  {/* LAST NAME */}

                  <div>

                    <label className="block text-sm font-semibold mb-2">
                      Last Name
                    </label>

                    <input
                      required
                      type="text"
                      value={form.last_name}
                      onChange={e =>
                        setForm({
                          ...form,
                          last_name: e.target.value,
                        })
                      }
                      placeholder="Enter last name"
                      className="w-full px-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                    />

                  </div>

                  {/* EMAIL */}

                  <div>

                    <label className="block text-sm font-semibold mb-2">
                      Email Address
                    </label>

                    <div className="relative">

                      <Mail
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        size={19}
                      />

                      <input
                        required
                        type="email"
                        value={form.email}
                        onChange={e =>
                          setForm({
                            ...form,
                            email: e.target.value,
                          })
                        }
                        placeholder="you@example.com"
                        className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                      />

                    </div>

                  </div>

                  {/* PHONE */}

                  <div>

                    <label className="block text-sm font-semibold mb-2">
                      Phone Number
                    </label>

                    <div className="relative">

                      <Phone
                        className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                        size={19}
                      />

                      <input
                        required
                        type="tel"
                        value={form.phone}
                        onChange={e =>
                          setForm({
                            ...form,
                            phone: e.target.value,
                          })
                        }
                        placeholder="01XXXXXXXXX"
                        className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                      />

                    </div>

                  </div>

                  {/* HOSPITAL SELECTION */}

                  {requiresHospital && (

                    <div>

                      <label className="block text-sm font-semibold mb-2">
                        Select Your Hospital
                        <span className="text-red-500 ml-1">*</span>
                      </label>

                      <div className="relative">

                        <MapPin
                          className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                          size={19}
                        />

                        <select
                          required
                          value={hospitalId}
                          onChange={e =>
                            setHospitalId(e.target.value)
                          }
                          disabled={hospitalLoading}
                          className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500 disabled:opacity-60"
                        >

                          <option value="">
                            {hospitalLoading
                              ? 'Loading hospitals...'
                              : 'Choose your hospital'}
                          </option>

                          {hospitals.map(hospital => (
                            <option
                              key={hospital.id}
                              value={hospital.id}
                            >
                              {hospital.name}
                              {hospital.location
                                ? ` - ${hospital.location}`
                                : ''}
                            </option>
                          ))}

                        </select>

                      </div>

                      {!hospitalLoading &&
                        hospitals.length === 0 && (
                          <p className="text-xs text-red-500 mt-2">
                            No hospitals available. Please try again.
                          </p>
                        )}

                    </div>

                  )}

                  {/* AMBULANCE VEHICLE NUMBER */}

                  {role === 'Ambulance Crew' && (

                    <div>

                      <label className="block text-sm font-semibold mb-2">
                        Ambulance Vehicle Registration Number
                        <span className="text-red-500 ml-1">*</span>
                      </label>

                      <div className="relative">

                        <Truck
                          className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                          size={19}
                        />

                        <input
                          required
                          type="text"
                          value={form.ambulance_vehicle_number}
                          onChange={e =>
                            setForm({
                              ...form,
                              ambulance_vehicle_number:
                                e.target.value.toUpperCase(),
                            })
                          }
                          placeholder="e.g. DHAKA METRO-CHA-123456"
                          className="w-full pl-12 pr-4 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                        />

                      </div>

                      <p className="text-xs text-slate-400 mt-2">
                        Enter the official registration number of your ambulance.
                      </p>

                    </div>

                  )}

                </>
              )}

              {/* PASSWORD */}

              <div>

                <label className="block text-sm font-semibold mb-2">
                  Password
                </label>

                <div className="relative">

                  <LockKeyhole
                    className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                    size={19}
                  />

                  <input
                    required
                    minLength={8}
                    type={showPassword ? 'text' : 'password'}
                    value={form.password}
                    onChange={e =>
                      setForm({
                        ...form,
                        password: e.target.value,
                      })
                    }
                    placeholder="Enter your password"
                    className="w-full pl-12 pr-12 py-3.5 rounded-xl border border-slate-200 bg-slate-50 outline-none focus:border-blue-500"
                  />

                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400"
                  >
                    {showPassword
                      ? <EyeOff size={19} />
                      : <Eye size={19} />
                    }
                  </button>

                </div>

              </div>

              {/* ROLE SELECTION */}

              <div>

                <label className="block text-sm font-semibold mb-3">
                  Select Your Role
                </label>

                <div className="grid grid-cols-2 gap-3">

                  {(isLogin
                    ? roles
                    : roles.filter(item => item.name !== 'DGHS Admin')
                  ).map(({ name, icon: Icon }) => (

                    <button
                      type="button"
                      key={name}
                      onClick={() => changeRole(name)}
                      className={`flex items-center gap-2 p-3 rounded-xl border text-xs font-semibold transition ${
                        role === name
                          ? 'border-blue-500 bg-blue-50 text-blue-700 ring-2 ring-blue-100'
                          : 'border-slate-200 text-slate-600 hover:border-blue-300'
                      }`}
                    >

                      <Icon size={17} />

                      {name}

                    </button>

                  ))}

                </div>

              </div>

              {/* ERROR */}

              {error && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 text-sm text-red-600">
                  {error}
                </div>
              )}

              {/* SUBMIT */}

              <button
                type="submit"
                disabled={
                  loading ||
                  (!isLogin && requiresHospital &&
                    (hospitalLoading || hospitals.length === 0))
                }
                className="w-full flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold py-4 rounded-xl shadow-lg shadow-blue-600/20 transition"
              >

                {loading ? (
                  <>
                    <Loader2
                      size={19}
                      className="animate-spin"
                    />

                    Please wait...
                  </>
                ) : (
                  <>
                    {isLogin
                      ? 'Sign In to MediRoute'
                      : 'Create Account'}

                    <ArrowRight size={19} />
                  </>
                )}

              </button>

            </motion.form>

            {/* FOOTER */}

            <div className="mt-8 flex items-center justify-center gap-2 text-xs text-slate-400">

              <ShieldCheck size={16} />

              Secure healthcare coordination platform

            </div>

            <p className="mt-4 text-center text-[11px] text-slate-400">
              Connected to MediRoute Django Backend.
            </p>

          </div>

        </div>

      </div>

    </div>
  )
}

export default Login
