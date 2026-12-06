
import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'

import {
  LayoutDashboard,
  Building2,
  ClipboardList,
  Users,
  Ambulance,
  Settings,
  LogOut,
  Menu,
  X,
  Bell,
  BellRing,
  Search,
  BedDouble,
  HeartPulse,
  Activity,
  Clock,
  ArrowUpRight,
  ArrowDownRight,
  MoreHorizontal,
  UserRound,
  Brain,
  Boxes,
  Check,
  CheckCircle2,
  RefreshCw,
  AlertCircle,
  Map,
} from 'lucide-react'

import {
  ResponsiveContainer,
  AreaChart,
  Area,
  CartesianGrid,
  XAxis,
  YAxis,
  Tooltip,
} from 'recharts'

import Hospitals from './Hospitals'
import Referrals from './Referrals'
import HospitalMatching from './HospitalMatching'
import HospitalResourceExchange from './HospitalResourceExchange'
import HospitalMap from './HospitalMap'
import AmbulanceAvailability from './AmbulanceAvailability'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const navigation = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Hospitals', icon: Building2 },
  { name: 'Hospital Map', icon: Map },
  { name: 'Referrals', icon: ClipboardList },
  { name: 'Hospital Matching', icon: Brain },
  { name: 'Resource Exchange', icon: Boxes },
  { name: 'Patients', icon: Users },
  { name: 'Ambulances', icon: Ambulance },
]

const chartData = [
  { day: 'Mon', referrals: 18, transfers: 12 },
  { day: 'Tue', referrals: 25, transfers: 17 },
  { day: 'Wed', referrals: 20, transfers: 14 },
  { day: 'Thu', referrals: 32, transfers: 23 },
  { day: 'Fri', referrals: 28, transfers: 19 },
  { day: 'Sat', referrals: 38, transfers: 29 },
  { day: 'Sun', referrals: 30, transfers: 22 },
]

const recentReferrals = [
  {
    id: 'MR-1024',
    patient: 'Rahim Ahmed',
    condition: 'Cardiac Emergency',
    hospital: 'Dhaka Medical College',
    priority: 'Critical',
    status: 'Pending',
  },
  {
    id: 'MR-1023',
    patient: 'Nusrat Jahan',
    condition: 'Respiratory Distress',
    hospital: 'Square Hospitals',
    priority: 'High',
    status: 'Accepted',
  },
  {
    id: 'MR-1022',
    patient: 'Karim Uddin',
    condition: 'Fracture Injury',
    hospital: 'Evercare Hospital',
    priority: 'Medium',
    status: 'Completed',
  },
  {
    id: 'MR-1021',
    patient: 'Fatema Begum',
    condition: 'Neurological Issue',
    hospital: 'United Hospital',
    priority: 'High',
    status: 'Pending',
  },
]

function MainDashboard({ user, onLogout }) {
  const [activePage, setActivePage] = useState('Overview')
  const [sidebarOpen, setSidebarOpen] = useState(false)

  const [notifications, setNotifications] = useState([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [showNotifications, setShowNotifications] = useState(false)
  const [notificationLoading, setNotificationLoading] = useState(false)
  const [notificationError, setNotificationError] = useState('')
  const [readingId, setReadingId] = useState(null)

  const [currentDateTime, setCurrentDateTime] = useState(new Date())

  const getNotificationHeaders = () => ({
    'Content-Type': 'application/json',
    Authorization: `Bearer ${localStorage.getItem('medroute-access')}`,
  })

  const refreshNotifications = async () => {
    try {
      setNotificationLoading(true)
      setNotificationError('')

      const response = await fetch(`${API_URL}/notifications/`, {
        headers: getNotificationHeaders(),
      })

      if (!response.ok) {
        throw new Error('Could not load notifications.')
      }

      const data = await response.json()

      setNotifications(data.notifications || [])
      setUnreadCount(data.unread_count || 0)

    } catch (error) {
      setNotificationError(error.message)
    } finally {
      setNotificationLoading(false)
    }
  }

  const markNotificationRead = async (notificationId) => {
    try {
      setReadingId(notificationId)
      setNotificationError('')

      const response = await fetch(
        `${API_URL}/notifications/${notificationId}/read/`,
        {
          method: 'PATCH',
          headers: getNotificationHeaders(),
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

    } catch (error) {
      setNotificationError(error.message)
    } finally {
      setReadingId(null)
    }
  }

  useEffect(() => {
    refreshNotifications()

    const notificationInterval = setInterval(() => {
      refreshNotifications()
    }, 30000)

    return () => clearInterval(notificationInterval)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentDateTime(new Date())
    }, 1000)

    return () => clearInterval(timer)
  }, [])

  const liveDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    timeZone: 'Asia/Dhaka',
  }).format(currentDateTime)

  const liveTime = new Intl.DateTimeFormat('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
    timeZone: 'Asia/Dhaka',
  }).format(currentDateTime)

  const formatNotificationDate = date => {
    if (!date) return ''

    return new Date(date).toLocaleString('en-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'short',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    })
  }

  const stats = [
    {
      title: 'Total Referrals',
      value: '248',
      change: '+12.5%',
      icon: ClipboardList,
      color: 'cyan',
      positive: true,
    },
    {
      title: 'Available Beds',
      value: '186',
      change: '+8.2%',
      icon: BedDouble,
      color: 'green',
      positive: true,
    },
    {
      title: 'Available ICU',
      value: '32',
      change: '-2.4%',
      icon: HeartPulse,
      color: 'purple',
      positive: false,
    },
    {
      title: 'Pending Requests',
      value: '18',
      change: '+4.6%',
      icon: Clock,
      color: 'orange',
      positive: false,
    },
  ]

  const priorityStyle = {
    Critical: 'bg-red-500/10 text-red-400',
    High: 'bg-orange-500/10 text-orange-400',
    Medium: 'bg-amber-500/10 text-amber-400',
  }

  const statusStyle = {
    Pending: 'bg-amber-500/10 text-amber-400',
    Accepted: 'bg-emerald-500/10 text-emerald-400',
    Completed: 'bg-blue-500/10 text-blue-400',
  }

  const renderOverview = () => (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <p className="mb-2 text-sm text-cyan-400">{liveDate}</p>

          <div className="mb-2 flex items-center gap-2 text-sm text-emerald-400">
            <Clock size={15} />
            <span>{liveTime}</span>
            <span className="text-xs text-gray-500">
              (Bangladesh Time)
            </span>
          </div>

          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Welcome back, {user?.username || 'Doctor'}!
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Here's what's happening across your hospital network today.
          </p>
        </div>

        <button
          onClick={() => setActivePage('Referrals')}
          className="flex items-center justify-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-[#07111f] transition hover:bg-cyan-400"
        >
          <ClipboardList size={18} />
          View Referrals
        </button>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((stat, index) => {
          const Icon = stat.icon

          const iconColors = {
            cyan: 'bg-cyan-500/10 text-cyan-400',
            green: 'bg-emerald-500/10 text-emerald-400',
            purple: 'bg-purple-500/10 text-purple-400',
            orange: 'bg-orange-500/10 text-orange-400',
          }

          return (
            <motion.div
              key={stat.title}
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: index * 0.08 }}
              className="rounded-2xl border border-white/10 bg-[#111827] p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{stat.title}</p>
                  <h2 className="mt-3 text-3xl font-bold text-white">
                    {stat.value}
                  </h2>
                </div>

                <div className={`rounded-xl p-3 ${iconColors[stat.color]}`}>
                  <Icon size={23} />
                </div>
              </div>

              <div className="mt-4 flex items-center gap-2 text-xs">
                {stat.positive ? (
                  <ArrowUpRight size={15} className="text-emerald-400" />
                ) : (
                  <ArrowDownRight size={15} className="text-orange-400" />
                )}

                <span className={stat.positive ? 'text-emerald-400' : 'text-orange-400'}>
                  {stat.change}
                </span>

                <span className="text-gray-500">from last week</span>
              </div>
            </motion.div>
          )
        })}
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5 xl:col-span-2">
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-white">Referral Activity</h2>
              <p className="mt-1 text-xs text-gray-500">
                Weekly patient referral overview
              </p>
            </div>

            <button className="rounded-lg p-2 text-gray-400 hover:bg-white/5">
              <MoreHorizontal size={20} />
            </button>
          </div>

          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="referralGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#06b6d4" stopOpacity={0.3} />
                    <stop offset="100%" stopColor="#06b6d4" stopOpacity={0} />
                  </linearGradient>
                </defs>

                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="#263244"
                  vertical={false}
                />

                <XAxis dataKey="day" stroke="#64748b" tickLine={false} axisLine={false} />
                <YAxis stroke="#64748b" tickLine={false} axisLine={false} />

                <Tooltip
                  contentStyle={{
                    backgroundColor: '#111827',
                    border: '1px solid #334155',
                    borderRadius: '12px',
                    color: '#fff',
                  }}
                />

                <Area
                  type="monotone"
                  dataKey="referrals"
                  stroke="#06b6d4"
                  strokeWidth={3}
                  fill="url(#referralGradient)"
                />

                <Area
                  type="monotone"
                  dataKey="transfers"
                  stroke="#8b5cf6"
                  strokeWidth={2}
                  fill="transparent"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>

          <div className="mt-4 flex gap-6 text-xs">
            <div className="flex items-center gap-2 text-gray-400">
              <span className="h-2 w-2 rounded-full bg-cyan-400" />
              Referrals
            </div>

            <div className="flex items-center gap-2 text-gray-400">
              <span className="h-2 w-2 rounded-full bg-purple-400" />
              Transfers
            </div>
          </div>
        </div>

        <div className="rounded-2xl border border-white/10 bg-[#111827] p-5">
          <div className="mb-6">
            <h2 className="font-semibold text-white">Resource Availability</h2>
            <p className="mt-1 text-xs text-gray-500">
              Hospital network resources
            </p>
          </div>

          {[
            { name: 'General Beds', available: 186, total: 300, color: 'bg-cyan-400' },
            { name: 'ICU Beds', available: 32, total: 60, color: 'bg-purple-400' },
            { name: 'Ventilators', available: 24, total: 40, color: 'bg-emerald-400' },
            { name: 'Ambulances', available: 18, total: 30, color: 'bg-orange-400' },
          ].map(item => (
            <div key={item.name} className="mb-6 last:mb-0">
              <div className="mb-2 flex justify-between text-sm">
                <span className="text-gray-300">{item.name}</span>
                <span className="text-gray-400">
                  {item.available}/{item.total}
                </span>
              </div>

              <div className="h-2 overflow-hidden rounded-full bg-white/5">
                <div
                  className={`h-full rounded-full ${item.color}`}
                  style={{
                    width: `${(item.available / item.total) * 100}%`,
                  }}
                />
              </div>
            </div>
          ))}

          <button
            onClick={() => setActivePage('Hospitals')}
            className="mt-6 w-full rounded-xl border border-white/10 py-3 text-sm text-cyan-400 transition hover:bg-white/5"
          >
            Manage Hospitals
          </button>
        </div>
      </div>

      <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
        <div className="flex items-center justify-between border-b border-white/10 p-5">
          <div>
            <h2 className="font-semibold text-white">Recent Referrals</h2>
            <p className="mt-1 text-xs text-gray-500">
              Latest patient transfer requests
            </p>
          </div>

          <button
            onClick={() => setActivePage('Referrals')}
            className="text-sm text-cyan-400 hover:text-cyan-300"
          >
            View All
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left">
            <thead className="bg-white/[0.025] text-xs uppercase text-gray-500">
              <tr>
                <th className="px-5 py-4">Patient</th>
                <th className="px-5 py-4">Condition</th>
                <th className="px-5 py-4">Hospital</th>
                <th className="px-5 py-4">Priority</th>
                <th className="px-5 py-4">Status</th>
              </tr>
            </thead>

            <tbody className="divide-y divide-white/5">
              {recentReferrals.map(item => (
                <tr key={item.id} className="hover:bg-white/[0.025]">
                  <td className="px-5 py-4">
                    <p className="text-sm font-medium text-white">{item.patient}</p>
                    <p className="mt-1 text-xs text-gray-500">{item.id}</p>
                  </td>

                  <td className="px-5 py-4 text-sm text-gray-300">
                    {item.condition}
                  </td>

                  <td className="px-5 py-4 text-sm text-gray-300">
                    {item.hospital}
                  </td>

                  <td className="px-5 py-4">
                    <span className={`rounded-lg px-2.5 py-1.5 text-xs ${priorityStyle[item.priority]}`}>
                      {item.priority}
                    </span>
                  </td>

                  <td className="px-5 py-4">
                    <span className={`rounded-lg px-2.5 py-1.5 text-xs ${statusStyle[item.status]}`}>
                      {item.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="flex items-start gap-3 rounded-xl border border-cyan-500/20 bg-cyan-500/5 p-4">
        <Activity size={18} className="mt-0.5 shrink-0 text-cyan-400" />

        <div>
          <p className="text-sm font-medium text-cyan-300">
            MediRoute Network Overview
          </p>
          <p className="mt-1 text-xs text-gray-400">
            Dashboard statistics and charts currently display sample demonstration data.
          </p>
        </div>
      </div>
    </motion.div>
  )

  const renderPlaceholder = (page) => {
    const pageInfo = {
      Patients: {
        icon: Users,
        description: 'Manage patient profiles and admission information.',
      },
      Settings: {
        icon: Settings,
        description: 'Manage your account and application preferences.',
      },
    }

    const info = pageInfo[page]
    const Icon = info.icon

    return (
      <div className="flex min-h-[400px] flex-col items-center justify-center rounded-2xl border border-white/10 bg-[#111827] p-8 text-center">
        <div className="mb-5 rounded-2xl bg-cyan-500/10 p-5 text-cyan-400">
          <Icon size={35} />
        </div>

        <h2 className="text-2xl font-bold text-white">
          {page} Management
        </h2>

        <p className="mt-3 max-w-md text-sm text-gray-400">
          {info.description}
        </p>

        <span className="mt-6 rounded-full border border-amber-500/20 bg-amber-500/10 px-4 py-2 text-xs text-amber-400">
          Coming Soon
        </span>
      </div>
    )
  }

  const renderContent = () => {
    switch (activePage) {
      case 'Overview':
        return renderOverview()

      case 'Hospitals':
        return <Hospitals />

      case 'Hospital Map':
        return <HospitalMap />

      case 'Referrals':
        return <Referrals />

      case 'Hospital Matching':
        return <HospitalMatching />

      case 'Resource Exchange':
        return <HospitalResourceExchange />

      case 'Ambulances':
        return <AmbulanceAvailability />

      case 'Patients':
      case 'Settings':
        return renderPlaceholder(activePage)

      default:
        return renderOverview()
    }
  }

  const changePage = (page) => {
    setActivePage(page)
    setSidebarOpen(false)
  }

  return (
    <div className="min-h-screen bg-[#0b1120] text-white">
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-black/60 lg:hidden"
        />
      )}

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-[260px] flex-col border-r border-white/10 bg-[#0d1525] transition-transform duration-300 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full'
        } lg:translate-x-0`}
      >
        <div className="flex h-20 items-center justify-between border-b border-white/10 px-6">
          <div className="flex items-center gap-3">
            <div className="rounded-xl bg-cyan-500 p-2.5 text-[#07111f]">
              <HeartPulse size={25} />
            </div>

            <div>
              <h1 className="text-xl font-bold tracking-wide">
                Medi<span className="text-cyan-400">Route</span>
              </h1>
              <p className="text-[10px] tracking-widest text-gray-500">
                SMART HEALTHCARE NETWORK
              </p>
            </div>
          </div>

          <button
            onClick={() => setSidebarOpen(false)}
            className="rounded-lg p-2 text-gray-400 hover:bg-white/5 lg:hidden"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-7">
          <p className="mb-4 px-3 text-[11px] font-semibold tracking-[2px] text-gray-500">
            MAIN MENU
          </p>

          <nav className="space-y-2">
            {navigation.map(item => {
              const Icon = item.icon
              const active = activePage === item.name

              return (
                <button
                  key={item.name}
                  onClick={() => changePage(item.name)}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
                    active
                      ? 'bg-cyan-500/10 font-semibold text-cyan-400'
                      : 'text-gray-400 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon size={19} />
                  <span>{item.name}</span>

                  {active && (
                    <span className="ml-auto h-2 w-2 rounded-full bg-cyan-400" />
                  )}
                </button>
              )
            })}
          </nav>

          <p className="mb-4 mt-10 px-3 text-[11px] font-semibold tracking-[2px] text-gray-500">
            PREFERENCES
          </p>

          <button
            onClick={() => changePage('Settings')}
            className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm transition ${
              activePage === 'Settings'
                ? 'bg-cyan-500/10 font-semibold text-cyan-400'
                : 'text-gray-400 hover:bg-white/5 hover:text-white'
            }`}
          >
            <Settings size={19} />
            Settings
          </button>
        </div>

        <div className="border-t border-white/10 p-4">
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-white/[0.03] p-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-cyan-500/10 text-cyan-400">
              <UserRound size={21} />
            </div>

            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-white">
                {user?.username || 'Doctor'}
              </p>
              <p className="text-xs text-gray-500">Doctor Account</p>
            </div>
          </div>

          <button
            onClick={onLogout}
            className="flex w-full items-center gap-3 rounded-xl px-4 py-3 text-sm text-red-400 transition hover:bg-red-500/10"
          >
            <LogOut size={18} />
            Sign Out
          </button>
        </div>
      </aside>

      <div className="min-h-screen lg:ml-[260px]">
        <header className="sticky top-0 z-30 flex h-20 items-center justify-between border-b border-white/10 bg-[#0b1120]/95 px-4 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setSidebarOpen(true)}
              className="rounded-lg p-2 text-gray-400 hover:bg-white/5 lg:hidden"
            >
              <Menu size={22} />
            </button>

            <div>
              <p className="text-xs text-gray-500">Healthcare Network</p>
              <h2 className="text-sm font-semibold text-white sm:text-base">
                {activePage}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden items-center gap-2 rounded-xl border border-white/10 bg-[#111827] px-3 py-2 text-xs text-gray-400 sm:flex">
              <Search size={15} />
              <span>Search...</span>
              <span className="rounded bg-white/5 px-1.5 py-0.5 text-[10px]">
                Ctrl K
              </span>
            </div>

            <div className="relative">
              <button
                onClick={() => {
                  const willOpen = !showNotifications
                  setShowNotifications(willOpen)

                  if (willOpen) refreshNotifications()
                }}
                className="relative rounded-xl border border-white/10 bg-[#111827] p-2.5 text-gray-400 transition hover:bg-white/5 hover:text-cyan-400"
                title="Notifications"
              >
                {unreadCount > 0 ? (
                  <BellRing size={19} />
                ) : (
                  <Bell size={19} />
                )}

                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white">
                    {unreadCount > 99 ? '99+' : unreadCount}
                  </span>
                )}
              </button>

              {showNotifications && (
                <div className="absolute right-0 top-14 z-50 w-[340px] overflow-hidden rounded-2xl border border-white/10 bg-[#111827] shadow-2xl sm:w-[400px]">
                  <div className="flex items-center justify-between border-b border-white/10 p-4">
                    <div>
                      <h3 className="font-bold text-white">Notifications</h3>
                      <p className="mt-1 text-xs text-gray-400">
                        {unreadCount} unread notification{unreadCount !== 1 ? 's' : ''}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={refreshNotifications}
                        disabled={notificationLoading}
                        className="rounded-lg p-2 text-gray-400 hover:bg-white/10"
                        title="Refresh"
                      >
                        <RefreshCw
                          size={17}
                          className={notificationLoading ? 'animate-spin' : ''}
                        />
                      </button>

                      <button
                        onClick={() => setShowNotifications(false)}
                        className="rounded-lg p-2 text-gray-400 hover:bg-white/10"
                        title="Close"
                      >
                        <X size={18} />
                      </button>
                    </div>
                  </div>

                  {notificationError && (
                    <div className="m-3 flex items-start gap-2 rounded-lg border border-red-500/20 bg-red-500/10 p-3 text-xs text-red-300">
                      <AlertCircle size={15} className="mt-0.5 shrink-0" />
                      {notificationError}
                    </div>
                  )}

                  <div className="max-h-[380px] overflow-y-auto">
                    {notificationLoading && notifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <RefreshCw size={25} className="mx-auto animate-spin text-cyan-400" />
                        <p className="mt-3 text-sm text-gray-400">
                          Loading notifications...
                        </p>
                      </div>
                    ) : notifications.length === 0 ? (
                      <div className="p-8 text-center">
                        <Bell size={35} className="mx-auto text-gray-600" />
                        <p className="mt-3 font-semibold text-gray-300">
                          No notifications yet
                        </p>
                        <p className="mt-1 text-xs text-gray-500">
                          Referral updates will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="divide-y divide-white/5">
                        {notifications.map(notification => (
                          <div
                            key={notification.id}
                            className={`p-4 transition ${
                              notification.is_read
                                ? 'bg-[#111827]'
                                : 'bg-cyan-500/[0.06]'
                            }`}
                          >
                            <div className="flex items-start gap-3">
                              <div className={`mt-1 rounded-full p-2 ${
                                notification.is_read
                                  ? 'bg-white/5 text-gray-400'
                                  : 'bg-cyan-500/10 text-cyan-400'
                              }`}>
                                <BellRing size={17} />
                              </div>

                              <div className="min-w-0 flex-1">
                                <div className="flex items-start justify-between gap-2">
                                  <h4 className="text-sm font-bold text-white">
                                    {notification.title}
                                  </h4>

                                  {!notification.is_read && (
                                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-cyan-400" />
                                  )}
                                </div>

                                <p className="mt-1 text-sm leading-relaxed text-gray-400">
                                  {notification.message}
                                </p>

                                {notification.referral_patient_name && (
                                  <p className="mt-2 text-xs font-semibold text-cyan-400">
                                    Patient: {notification.referral_patient_name}
                                  </p>
                                )}

                                <div className="mt-3 flex items-center justify-between gap-2">
                                  <span className="text-[11px] text-gray-500">
                                    {formatNotificationDate(notification.created_at)}
                                  </span>

                                  {!notification.is_read && (
                                    <button
                                      onClick={() => markNotificationRead(notification.id)}
                                      disabled={readingId === notification.id}
                                      className="flex items-center gap-1 rounded-lg bg-cyan-500 px-2.5 py-1.5 text-xs font-semibold text-[#07111f] hover:bg-cyan-400 disabled:opacity-50"
                                    >
                                      <Check size={13} />
                                      {readingId === notification.id
                                        ? 'Updating...'
                                        : 'Mark as Read'}
                                    </button>
                                  )}

                                  {notification.is_read && (
                                    <span className="flex items-center gap-1 text-xs font-medium text-emerald-400">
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

                  <div className="border-t border-white/10 bg-white/[0.02] px-4 py-3">
                    <p className="text-center text-xs text-gray-500">
                      Notifications refresh automatically every 30 seconds.
                    </p>
                  </div>
                </div>
              )}
            </div>

            <div className="hidden h-9 w-9 items-center justify-center rounded-full bg-cyan-500/10 text-sm font-bold text-cyan-400 sm:flex">
              {(user?.username || 'D').charAt(0).toUpperCase()}
            </div>
          </div>
        </header>

        <main className="p-4 sm:p-6 lg:p-8">
          {renderContent()}
        </main>

        <footer className="border-t border-white/10 px-6 py-5 text-center text-xs text-gray-500">
          © 2026 MediRoute. Intelligent Patient Referral & Transfer System.
        </footer>
      </div>
    </div>
  )
}

export default MainDashboard
