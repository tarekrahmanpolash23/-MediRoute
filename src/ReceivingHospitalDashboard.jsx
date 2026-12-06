import { useEffect, useState } from 'react'
import {
  HeartPulse,
  ClipboardList,
  CheckCircle2,
  XCircle,
  Clock,
  LogOut,
  RefreshCw,
  Search,
  AlertCircle,
  Building2,
  MapPin,
  ChevronDown,
  Bell,
  BellRing,
  Check,
  X,
  Boxes,
} from 'lucide-react'

import HospitalResourceExchange from './HospitalResourceExchange'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

function getToken() {
  return localStorage.getItem('medroute-access')
}

function getHeaders() {
  return {
    'Content-Type': 'application/json',
    Authorization: `Bearer ${getToken()}`,
  }
}

// Bangladesh date and time formatter
function formatBangladeshDateTime(date) {
  if (!date) return 'Date not available'

  const parsedDate = new Date(date)

  if (Number.isNaN(parsedDate.getTime())) {
    return 'Date not available'
  }

  return parsedDate.toLocaleString('en-BD', {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

function ReceivingHospitalDashboard({ user, onLogout }) {
  const selectionKey = `medroute-selected-hospital-${user?.email || 'staff'}`

  const [referrals, setReferrals] = useState([])
  const [hospitals, setHospitals] = useState([])

  const [selectedHospital, setSelectedHospital] = useState(
    () => localStorage.getItem(selectionKey) || ''
  )

  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState('All')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [updatingId, setUpdatingId] = useState(null)

  // Live Bangladesh Date and Time
  const [currentTime, setCurrentTime] = useState(new Date())

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentTime(new Date())
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  // Notification states
  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notificationLoading, setNotificationLoading] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [readingId, setReadingId] = useState(null)

  // Load notifications
  const refreshNotifications = async () => {
    try {
      setNotificationLoading(true)
      setNotificationError('')

      const response = await fetch(`${API_URL}/notifications/`, {
        headers: getHeaders(),
      })

      if (response.status === 401) {
        throw new Error('Session expired. Please login again.')
      }

      if (!response.ok) {
        throw new Error('Could not load notifications.')
      }

      const data = await response.json()

      setNotifications(data.notifications || [])
      setUnreadCount(data.unread_count || 0)

    } catch (err) {
      setNotificationError(err.message)
    } finally {
      setNotificationLoading(false)
    }
  }

  // Mark notification as read
  const markNotificationRead = async (notificationId) => {
    try {
      setReadingId(notificationId)
      setNotificationError('')

      const response = await fetch(
        `${API_URL}/notifications/${notificationId}/read/`,
        {
          method: 'PATCH',
          headers: getHeaders(),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          'Could not mark notification as read.'
        )
      }

      setNotifications(previous =>
        previous.map(notification =>
          notification.id === notificationId
            ? { ...notification, is_read: true }
            : notification
        )
      )

      setUnreadCount(previous => Math.max(0, previous - 1))

    } catch (err) {
      setNotificationError(err.message)
    } finally {
      setReadingId(null)
    }
  }

  // Load hospitals and referrals
  const refreshData = async () => {
    try {
      setLoading(true)
      setError('')

      const [referralResponse, hospitalResponse] = await Promise.all([
        fetch(`${API_URL}/referrals/`, {
          headers: getHeaders(),
        }),
        fetch(`${API_URL}/hospitals/`, {
          headers: getHeaders(),
        }),
      ])

      if (referralResponse.status === 401 || hospitalResponse.status === 401) {
        throw new Error('Session expired. Please logout and login again.')
      }

      if (!referralResponse.ok) {
        throw new Error('Could not load referrals.')
      }

      if (!hospitalResponse.ok) {
        throw new Error('Could not load hospitals.')
      }

      const referralData = await referralResponse.json()
      const hospitalData = await hospitalResponse.json()

      const referralList = Array.isArray(referralData)
        ? referralData
        : referralData.results || referralData.referrals || []

      const hospitalList = Array.isArray(hospitalData)
        ? hospitalData
        : hospitalData.results || hospitalData.hospitals || []

      setReferrals(referralList)

      const activeHospitals = hospitalList.filter(
        hospital => hospital.is_active !== false
      )

      setHospitals(activeHospitals)

      const savedHospital = localStorage.getItem(selectionKey)

      const savedExists = activeHospitals.some(
        hospital => String(hospital.id) === String(savedHospital)
      )

      if (savedExists) {
        setSelectedHospital(String(savedHospital))
      } else if (activeHospitals.length > 0) {
        const firstHospital = String(activeHospitals[0].id)

        setSelectedHospital(firstHospital)
        localStorage.setItem(selectionKey, firstHospital)
      }

    } catch (err) {
      setError(err.message || 'Something went wrong.')
    } finally {
      setLoading(false)
    }
  }

  // Initial loading and automatic notification refresh
  useEffect(() => {
    refreshData()
    refreshNotifications()

    const notificationInterval = setInterval(() => {
      refreshNotifications()
    }, 30000)

    return () => clearInterval(notificationInterval)
  }, [])

  // Current selected hospital
  const currentHospital = hospitals.find(
    hospital => String(hospital.id) === String(selectedHospital)
  )

  // Show all referrals assigned to selected hospital
  // Also show unassigned referrals
  const hospitalReferrals = referrals.filter(referral => {

    const isUnassigned =
      referral.receiving_hospital === null ||
      referral.receiving_hospital === undefined ||
      referral.receiving_hospital === ''

    const isAssignedToSelectedHospital =
      String(referral.receiving_hospital) === String(selectedHospital)

    return isUnassigned || isAssignedToSelectedHospital
  })

  // Update referral status
  const updateReferralStatus = async (referral, newStatus) => {
    if (!currentHospital) {
      setError('Please select a hospital first.')
      return
    }

    try {
      setUpdatingId(referral.id)
      setError('')
      setMessage('')

      const payload = {
        status: newStatus,
      }

      if (newStatus === 'Accepted') {
        payload.receiving_hospital = Number(currentHospital.id)
      }

      const response = await fetch(
        `${API_URL}/referrals/${referral.id}/`,
        {
          method: 'PATCH',
          headers: getHeaders(),
          body: JSON.stringify(payload),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail ||
          data.message ||
          'Could not update referral status.'
        )
      }

      setMessage(
        newStatus === 'Accepted'
          ? 'Referral accepted successfully!'
          : 'Referral declined successfully!'
      )

      await refreshData()
      await refreshNotifications()

    } catch (err) {
      setError(err.message || 'Status update failed.')
    } finally {
      setUpdatingId(null)
    }
  }

  // Reject confirmation
  const handleReject = referral => {
    const confirmed = window.confirm(
      `Are you sure you want to decline the referral for ${referral.patient_name}?`
    )

    if (confirmed) {
      updateReferralStatus(referral, 'Declined')
    }
  }

  // Change hospital
  const handleHospitalChange = event => {
    const hospitalId = event.target.value

    setSelectedHospital(hospitalId)
    localStorage.setItem(selectionKey, hospitalId)

    setSearch('')
    setStatusFilter('All')
    setMessage('')
    setError('')
  }

  // Search and filter
  const filteredReferrals = hospitalReferrals.filter(referral => {
    const searchText = search.toLowerCase()

    const matchesSearch =
      String(referral.patient_name || '').toLowerCase().includes(searchText) ||
      String(referral.diagnosis || '').toLowerCase().includes(searchText) ||
      String(referral.specialty || '').toLowerCase().includes(searchText) ||
      String(referral.phone || '').includes(searchText)

    const matchesStatus =
      statusFilter === 'All' || referral.status === statusFilter

    return matchesSearch && matchesStatus
  })

  // Statistics
  const pendingCount = hospitalReferrals.filter(
    referral => referral.status === 'Pending'
  ).length

  const acceptedCount = hospitalReferrals.filter(
    referral => referral.status === 'Accepted'
  ).length

  const declinedCount = hospitalReferrals.filter(
    referral => referral.status === 'Declined'
  ).length

  // Priority colors
  const priorityClass = priority => {
    switch (priority) {
      case 'Critical':
        return 'bg-red-100 text-red-700'
      case 'High':
        return 'bg-orange-100 text-orange-700'
      case 'Medium':
        return 'bg-yellow-100 text-yellow-700'
      default:
        return 'bg-slate-100 text-slate-600'
    }
  }

  // Status colors
  const statusClass = status => {
    switch (status) {
      case 'Accepted':
        return 'bg-emerald-100 text-emerald-700'
      case 'Declined':
        return 'bg-red-100 text-red-700'
      case 'Completed':
        return 'bg-blue-100 text-blue-700'
      default:
        return 'bg-amber-100 text-amber-700'
    }
  }

  // Notification date formatting
  const formatNotificationDate = date => {
    if (!date) return ''

    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) return ''

    return parsedDate.toLocaleString('en-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  // Referral submission date formatting
  const formatReferralDate = referral => {
    return formatBangladeshDateTime(referral.created_at)
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-800">

      {/* Header */}
      <header className="bg-white border-b border-slate-200 px-5 py-4 relative z-30">
        <div className="max-w-7xl mx-auto flex items-center justify-between gap-4">

          <div className="flex items-center gap-3">
            <div className="bg-blue-600 text-white p-2.5 rounded-xl">
              <HeartPulse size={25} />
            </div>

            <div>
              <h1 className="text-xl font-bold text-slate-900">
                MediRoute
              </h1>
              <p className="text-sm text-slate-500">
                Receiving Hospital Dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">

            {/* Live Date and Time */}
            <div className="hidden md:block text-right border-r border-slate-200 pr-4">
              <p className="text-sm font-bold text-slate-800">
                {currentTime.toLocaleDateString('en-BD', {
                  timeZone: 'Asia/Dhaka',
                  day: 'numeric',
                  month: 'short',
                  year: 'numeric',
                })}
              </p>

              <p className="text-xs font-medium text-blue-600">
                {currentTime.toLocaleTimeString('en-BD', {
                  timeZone: 'Asia/Dhaka',
                  hour: 'numeric',
                  minute: '2-digit',
                  second: '2-digit',
                  hour12: true,
                })}
              </p>
            </div>

            {/* Notification Bell */}
            <div className="relative">

              <button
                onClick={() => {
                  setShowNotifications(!showNotifications)

                  if (!showNotifications) {
                    refreshNotifications()
                  }
                }}
                className="relative flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-blue-50 hover:text-blue-600 transition"
                title="Notifications"
              >
                {unreadCount > 0 ? (
                  <BellRing size={21} />
                ) : (
                  <Bell size={21} />
                )}

                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {/* Notification Panel */}
              {showNotifications && (
                <div className="absolute right-0 top-14 z-50 w-[340px] sm:w-[400px] max-h-[500px] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl">

                  <div className="flex items-center justify-between border-b border-slate-200 p-4">

                    <div>
                      <h3 className="font-bold text-slate-900">
                        Notifications
                      </h3>

                      <p className="mt-1 text-xs text-slate-500">
                        {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">

                      <button
                        onClick={refreshNotifications}
                        disabled={notificationLoading}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                        title="Refresh notifications"
                      >
                        <RefreshCw
                          size={17}
                          className={notificationLoading ? 'animate-spin' : ''}
                        />
                      </button>

                      <button
                        onClick={() => setShowNotifications(false)}
                        className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"
                        title="Close"
                      >
                        <X size={18} />
                      </button>

                    </div>

                  </div>

                  {notificationError && (
                    <div className="m-3 rounded-lg bg-red-50 p-3 text-xs text-red-600">
                      {notificationError}
                    </div>
                  )}

                  <div className="max-h-[380px] overflow-y-auto">

                    {notificationLoading && notifications.length === 0 ? (

                      <div className="p-8 text-center">
                        <RefreshCw
                          size={25}
                          className="mx-auto animate-spin text-blue-600"
                        />
                        <p className="mt-3 text-sm text-slate-500">
                          Loading notifications...
                        </p>
                      </div>

                    ) : notifications.length === 0 ? (

                      <div className="p-8 text-center">
                        <Bell
                          size={35}
                          className="mx-auto text-slate-300"
                        />

                        <p className="mt-3 font-semibold text-slate-700">
                          No notifications yet
                        </p>

                        <p className="mt-1 text-xs text-slate-500">
                          New referral alerts will appear here.
                        </p>
                      </div>

                    ) : (

                      <div className="divide-y divide-slate-100">

                        {notifications.map(notification => (

                          <div
                            key={notification.id}
                            className={`p-4 transition ${
                              notification.is_read
                                ? 'bg-white'
                                : 'bg-blue-50/70'
                            }`}
                          >

                            <div className="flex items-start gap-3">

                              <div className={`mt-1 rounded-full p-2 ${
                                notification.is_read
                                  ? 'bg-slate-100 text-slate-500'
                                  : 'bg-blue-100 text-blue-600'
                              }`}>
                                <BellRing size={17} />
                              </div>

                              <div className="min-w-0 flex-1">

                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-sm font-bold text-slate-800">
                                    {notification.title}
                                  </h4>

                                  {!notification.is_read && (
                                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-blue-600" />
                                  )}
                                </div>

                                <p className="mt-1 text-sm leading-relaxed text-slate-600">
                                  {notification.message}
                                </p>

                                {notification.referral_patient_name && (
                                  <p className="mt-2 text-xs font-semibold text-blue-600">
                                    Patient: {notification.referral_patient_name}
                                  </p>
                                )}

                                <div className="mt-3 flex items-center justify-between gap-2">

                                  <span className="text-[11px] text-slate-400">
                                    {formatNotificationDate(notification.created_at)}
                                  </span>

                                  {!notification.is_read && (
                                    <button
                                      onClick={() => markNotificationRead(notification.id)}
                                      disabled={readingId === notification.id}
                                      className="flex items-center gap-1 rounded-lg bg-blue-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50"
                                    >
                                      <Check size={13} />
                                      {readingId === notification.id
                                        ? 'Updating...'
                                        : 'Mark as Read'}
                                    </button>
                                  )}

                                  {notification.is_read && (
                                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-600">
                                      <CheckCircle2 size={13} />
                                      Read
                                    </span>
                                  )}

                                </div>

                              </div>
                            </div>
                          </div>
                        ))}

                      </div>
                    )}
                  </div>

                  <div className="border-t border-slate-200 bg-slate-50 px-4 py-3">
                    <p className="text-center text-xs text-slate-500">
                      Notifications refresh automatically every 30 seconds.
                    </p>
                  </div>

                </div>
              )}
            </div>

            <div className="hidden sm:block text-right">
              <p className="font-semibold text-sm">
                {user?.username || 'Hospital Staff'}
              </p>
              <p className="text-xs text-slate-500">
                {user?.role || 'Hospital Staff'}
              </p>
            </div>

            <button
              onClick={onLogout}
              className="flex items-center gap-2 rounded-lg bg-red-50 px-4 py-2 text-sm font-semibold text-red-600 hover:bg-red-100"
            >
              <LogOut size={17} />
              Logout
            </button>

          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto p-5 sm:p-8">

        {/* Heading */}
        <div className="mb-7">
          <p className="text-sm font-semibold text-blue-600">
            HOSPITAL OPERATIONS
          </p>

          <h2 className="mt-1 text-3xl font-bold text-slate-900">
            Incoming Referrals
          </h2>

          <p className="mt-2 text-slate-500">
            Manage incoming patient referrals for your hospital.
          </p>
        </div>

        {/* Hospital Selector */}
        <section className="mb-7 rounded-2xl border border-blue-200 bg-white p-5 shadow-sm">

          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">

            <div className="flex items-center gap-3">
              <div className="rounded-xl bg-blue-100 p-3 text-blue-600">
                <Building2 size={24} />
              </div>

              <div>
                <h3 className="font-bold text-slate-900">
                  Hospital Workspace
                </h3>

                <p className="text-sm text-slate-500">
                  Select the hospital you are managing.
                </p>
              </div>
            </div>

            <div className="relative w-full md:w-96">

              <select
                value={selectedHospital}
                onChange={handleHospitalChange}
                disabled={hospitals.length === 0}
                className="w-full appearance-none rounded-xl border border-slate-300 bg-white px-4 py-3 pr-10 text-sm font-semibold text-slate-800 outline-none focus:border-blue-500 disabled:opacity-50"
              >
                {hospitals.length === 0 && (
                  <option value="">No hospitals available</option>
                )}

                {hospitals.map(hospital => (
                  <option key={hospital.id} value={String(hospital.id)}>
                    {hospital.name}
                  </option>
                ))}
              </select>

              <ChevronDown
                size={18}
                className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-slate-500"
              />

            </div>
          </div>

          {currentHospital && (
            <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-slate-100 pt-4 text-sm text-slate-500">

              <span className="flex items-center gap-2 font-semibold text-blue-600">
                <Building2 size={16} />
                {currentHospital.name}
              </span>

              <span className="flex items-center gap-1">
                <MapPin size={15} />
                {currentHospital.location}
              </span>

              <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                Hospital Workspace Active
              </span>

            </div>
          )}
        </section>

        {/* Success Message */}
        {message && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm font-medium text-emerald-700">
            <CheckCircle2 size={18} />
            {message}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="mb-5 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm font-medium text-red-700">
            <AlertCircle size={18} />
            {error}
          </div>
        )}

        {/* Loading */}
        {loading ? (

          <div className="rounded-2xl bg-white p-12 text-center">
            <RefreshCw className="mx-auto mb-3 animate-spin text-blue-600" size={35} />
            <p className="text-slate-600 font-medium">
              Loading hospital data...
            </p>
          </div>

        ) : hospitals.length === 0 ? (

          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-8 text-center">
            <AlertCircle className="mx-auto mb-3 text-amber-500" size={35} />

            <h3 className="font-bold text-slate-800">
              No Hospitals Found
            </h3>

            <p className="mt-2 text-sm text-slate-600">
              Please add hospitals from the backend first.
            </p>
          </div>

        ) : (

          <>

            {/* Statistics */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-7">

              <div className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Pending</p>
                  <Clock className="text-amber-500" size={21} />
                </div>

                <p className="mt-3 text-3xl font-bold">
                  {pendingCount}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Accepted</p>
                  <CheckCircle2 className="text-emerald-500" size={21} />
                </div>

                <p className="mt-3 text-3xl font-bold">
                  {acceptedCount}
                </p>
              </div>

              <div className="rounded-2xl bg-white border border-slate-200 p-5">
                <div className="flex items-center justify-between">
                  <p className="text-sm text-slate-500">Declined</p>
                  <XCircle className="text-red-500" size={21} />
                </div>

                <p className="mt-3 text-3xl font-bold">
                  {declinedCount}
                </p>
              </div>

            </div>

            {/* Referral List */}
            <section className="rounded-2xl bg-white border border-slate-200 overflow-hidden">

              <div className="p-5 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-4">

                <div>
                  <h3 className="font-bold text-lg text-slate-900">
                    Referral Requests
                  </h3>

                  <p className="text-sm text-slate-500 mt-1">
                    {currentHospital?.name} — {hospitalReferrals.length} referrals
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-3">

                  <div className="relative">
                    <Search
                      size={17}
                      className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
                    />

                    <input
                      value={search}
                      onChange={e => setSearch(e.target.value)}
                      placeholder="Search patient or specialty"
                      className="w-full sm:w-64 rounded-lg border border-slate-200 py-2.5 pl-9 pr-3 text-sm outline-none focus:border-blue-500"
                    />
                  </div>

                  <select
                    value={statusFilter}
                    onChange={e => setStatusFilter(e.target.value)}
                    className="rounded-lg border border-slate-200 px-3 py-2.5 text-sm outline-none focus:border-blue-500"
                  >
                    <option value="All">All Statuses</option>
                    <option value="Pending">Pending</option>
                    <option value="Accepted">Accepted</option>
                    <option value="Declined">Declined</option>
                    <option value="Completed">Completed</option>
                  </select>

                  <button
                    onClick={refreshData}
                    disabled={loading}
                    className="flex items-center justify-center gap-2 rounded-lg border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw size={16} />
                    Refresh
                  </button>

                </div>
              </div>

              {/* Empty State */}
              {filteredReferrals.length === 0 ? (

                <div className="p-12 text-center">
                  <ClipboardList
                    size={38}
                    className="mx-auto text-slate-300 mb-3"
                  />

                  <h4 className="font-semibold text-slate-700">
                    No referrals found
                  </h4>

                  <p className="mt-1 text-sm text-slate-500">
                    There are no matching referrals for this hospital.
                  </p>
                </div>

              ) : (

                <div className="divide-y divide-slate-100">

                  {filteredReferrals.map(referral => (

                    <article
                      key={referral.id}
                      className="p-5 hover:bg-slate-50/70 transition"
                    >

                      <div className="flex flex-col xl:flex-row xl:items-start justify-between gap-5">

                        <div className="flex-1">

                          <div className="flex flex-wrap items-center gap-2 mb-3">

                            <h4 className="text-lg font-bold text-slate-900">
                              {referral.patient_name || 'Unnamed Patient'}
                            </h4>

                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${priorityClass(referral.priority)}`}>
                              {referral.priority || 'Normal'} Priority
                            </span>

                            <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClass(referral.status)}`}>
                              {referral.status || 'Pending'}
                            </span>

                            {(
                              referral.receiving_hospital === null ||
                              referral.receiving_hospital === undefined ||
                              referral.receiving_hospital === ''
                            ) && (
                              <span className="rounded-full bg-blue-100 px-3 py-1 text-xs font-semibold text-blue-700">
                                Awaiting Hospital Assignment
                              </span>
                            )}

                          </div>

                          {/* Referral Submission Date and Time */}
                          <div className="mb-4 inline-flex items-center gap-2 rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-semibold text-blue-700">
                            <Clock size={15} />
                            <span>
                              Submitted: {formatReferralDate(referral)}
                            </span>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-x-6 gap-y-3 text-sm">

                            <div>
                              <p className="text-slate-400">Diagnosis</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.diagnosis || 'Not specified'}
                              </p>
                            </div>

                            <div>
                              <p className="text-slate-400">Required Specialty</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.specialty || 'Not specified'}
                              </p>
                            </div>

                            <div>
                              <p className="text-slate-400">Age / Gender</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.age ?? 'N/A'} / {referral.gender || 'N/A'}
                              </p>
                            </div>

                            <div>
                              <p className="text-slate-400">Contact</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.phone || 'Not provided'}
                              </p>
                            </div>

                            <div>
                              <p className="text-slate-400">Referring Hospital</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.referring_hospital_name || 'Not specified'}
                              </p>
                            </div>

                            <div>
                              <p className="text-slate-400">ICU Required</p>
                              <p className="mt-1 font-medium text-slate-700">
                                {referral.requires_icu ? 'Yes' : 'No'}
                              </p>
                            </div>

                            {referral.notes && (
                              <div className="sm:col-span-2 xl:col-span-3">
                                <p className="text-slate-400">Notes</p>
                                <p className="mt-1 font-medium text-slate-700">
                                  {referral.notes}
                                </p>
                              </div>
                            )}

                          </div>
                        </div>

                        {/* Actions */}
                        {referral.status === 'Pending' ? (

                          <div className="flex gap-3 xl:min-w-52">

                            <button
                              onClick={() =>
                                updateReferralStatus(referral, 'Accepted')
                              }
                              disabled={updatingId === referral.id}
                              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                            >
                              <CheckCircle2 size={17} />
                              {updatingId === referral.id ? 'Updating...' : 'Accept'}
                            </button>

                            <button
                              onClick={() => handleReject(referral)}
                              disabled={updatingId === referral.id}
                              className="flex-1 flex items-center justify-center gap-2 rounded-lg bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 hover:bg-red-100 disabled:opacity-50"
                            >
                              <XCircle size={17} />
                              Decline
                            </button>

                          </div>

                        ) : (

                          <div className="flex items-center gap-2 text-sm text-slate-400">
                            {referral.status === 'Accepted' ? (
                              <CheckCircle2 size={17} />
                            ) : referral.status === 'Completed' ? (
                              <CheckCircle2 size={17} />
                            ) : (
                              <AlertCircle size={17} />
                            )}

                            {referral.status === 'Completed'
                              ? 'Transfer completed.'
                              : referral.status === 'Accepted'
                                ? 'Referral accepted.'
                                : 'This referral has been declined.'}
                          </div>

                        )}

                      </div>

                    </article>

                  ))}

                </div>
              )}

            </section>

          </>
        )}

        {/* Backend Notice */}
        <div className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
          <strong>Backend Connected:</strong> Hospital, referral and notification
          information is loaded from the Django database. Accept, Decline and
          Mark as Read actions update data through the backend API.
        </div>

        {/* Hospital Resource Exchange */}
        <section className="mt-10">

          <div className="mb-5 flex items-center gap-3">
            <div className="rounded-xl bg-indigo-100 p-3 text-indigo-600">
              <Boxes size={25} />
            </div>

            <div>
              <p className="text-sm font-semibold text-indigo-600">
                RESOURCE MANAGEMENT
              </p>

              <h2 className="text-2xl font-bold text-slate-900">
                Hospital Resource Exchange
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Manage available blood, oxygen, specialists and medical equipment.
              </p>
            </div>

          </div>

         <HospitalResourceExchange selectedHospitalId={selectedHospital} />

        </section>

      </main>
    </div>
  )
}

export default ReceivingHospitalDashboard

