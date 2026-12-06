import { useState } from 'react'

import Login from './Dashboard'
import MainDashboard from './MainDashboard'
import ReceivingHospitalDashboard from './ReceivingHospitalDashboard'
import AmbulanceCrewDashboard from './AmbulanceCrewDashboard'
import PatientAttendantDashboard from './PatientAttendantDashboard'
import DGHSAdminDashboard from './DGHSAdminDashboard'

function App() {
  const [user, setUser] = useState(null)

  // Login
  const handleLogin = (userData) => {
    setUser(userData)
  }

  // Logout
  const handleLogout = () => {
    setUser(null)
  }

  // Show Login if user is not authenticated
  if (!user) {
    return <Login onLogin={handleLogin} />
  }

  // Doctor Dashboard
  if (user.role === 'Doctor') {
    return (
      <MainDashboard
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  // Hospital Staff Dashboard
  if (user.role === 'Hospital Staff') {
    return (
      <ReceivingHospitalDashboard
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  // Ambulance Crew Dashboard
  if (user.role === 'Ambulance Crew') {
    return (
      <AmbulanceCrewDashboard
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  // Patient / Attendant Dashboard
  if (user.role === 'Patient / Attendant') {
    return (
      <PatientAttendantDashboard
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  // DGHS Admin Dashboard
  if (user.role === 'DGHS Admin') {
    return (
      <DGHSAdminDashboard
        user={user}
        onLogout={handleLogout}
      />
    )
  }

  // Fallback for unknown roles
  return (
    <div className="flex min-h-screen items-center justify-center bg-[#0b0f19] p-6 text-white">
      <div className="w-full max-w-md rounded-2xl border border-white/10 bg-[#151b29] p-8 text-center">
        <h1 className="text-2xl font-bold">
          MediRoute
        </h1>

        <p className="mt-4 text-slate-400">
          No dashboard is available for this role.
        </p>

        <button
          onClick={handleLogout}
          className="mt-6 rounded-xl bg-emerald-500 px-6 py-3 font-semibold text-white transition hover:bg-emerald-600"
        >
          Back to Login
        </button>
      </div>
    </div>
  )
}

export default App