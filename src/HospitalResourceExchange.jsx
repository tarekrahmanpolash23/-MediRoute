import { useEffect, useMemo, useState } from 'react'

import {
  Plus,
  RefreshCw,
  Search,
  Droplets,
  Wind,
  Stethoscope,
  Wrench,
  Package,
  Edit,
  Trash2,
  X,
  AlertCircle,
  CheckCircle2,
  Building2,
  Boxes,
  Send,
  ClipboardList,
  ArrowDownToLine,
  ArrowUpFromLine,
  Clock,
  Ban,
  Truck,
} from 'lucide-react'

const API_URL = import.meta.env.VITE_API_URL || 'http://127.0.0.1:8000/api'

const resourceTypes = ['Oxygen', 'Blood', 'Specialist', 'Equipment']

const requestStatuses = [
  'Pending',
  'Accepted',
  'Rejected',
  'In Transit',
  'Completed',
  'Cancelled',
]

const getHeaders = () => ({
  'Content-Type': 'application/json',
  Authorization: `Bearer ${localStorage.getItem('medroute-access')}`,
})

const emptyForm = {
  hospital: '',
  resource_type: 'Oxygen',
  resource_name: '',
  available_quantity: '',
  total_quantity: '',
  unit: '',
  is_available: true,
  notes: '',
}

const emptyRequestForm = {
  receiving_hospital: '',
  resource_type: 'Oxygen',
  resource_name: '',
  requested_quantity: '',
  unit: '',
  reason: '',
}

const getResourceIcon = (type) => {
  switch (type) {
    case 'Blood':
      return Droplets
    case 'Oxygen':
      return Wind
    case 'Specialist':
      return Stethoscope
    case 'Equipment':
      return Wrench
    default:
      return Package
  }
}

const getStatusStyle = (status) => {
  switch (status) {
    case 'Accepted':
      return 'bg-blue-500/10 text-blue-400'
    case 'Rejected':
      return 'bg-red-500/10 text-red-400'
    case 'In Transit':
      return 'bg-purple-500/10 text-purple-400'
    case 'Completed':
      return 'bg-emerald-500/10 text-emerald-400'
    case 'Cancelled':
      return 'bg-gray-500/10 text-gray-400'
    default:
      return 'bg-orange-500/10 text-orange-400'
  }
}

function HospitalResourceExchange({ selectedHospitalId = '' }) {
  const [resources, setResources] = useState([])
  const [hospitals, setHospitals] = useState([])
  const [requests, setRequests] = useState([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [requestSaving, setRequestSaving] = useState(false)

  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [search, setSearch] = useState('')
  const [filterType, setFilterType] = useState('All')
  const [requestFilter, setRequestFilter] = useState('All')

  const [activeTab, setActiveTab] = useState('inventory')

  const [showModal, setShowModal] = useState(false)
  const [showRequestModal, setShowRequestModal] = useState(false)

  const [editingResource, setEditingResource] = useState(null)

  const [form, setForm] = useState(emptyForm)
  const [requestForm, setRequestForm] = useState(emptyRequestForm)

  const currentHospitalId = String(selectedHospitalId || '')

  const currentHospital = hospitals.find(
    hospital => String(hospital.id) === currentHospitalId
  )

  const isAdmin = !currentHospitalId

  const fetchResources = async () => {
    try {
      const response = await fetch(`${API_URL}/resources/`, {
        headers: getHeaders(),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || data.message || 'Could not load resources.')
      }

      setResources(data.resources || [])
    } catch (err) {
      setError(err.message)
    }
  }

  const fetchHospitals = async () => {
    try {
      const response = await fetch(`${API_URL}/hospitals/`, {
        headers: getHeaders(),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error('Could not load hospitals.')
      }

      setHospitals(data.hospitals || [])
    } catch (err) {
      console.error('Hospital loading error:', err)
    }
  }

  const fetchRequests = async () => {
    try {
      const response = await fetch(`${API_URL}/resource-requests/`, {
        headers: getHeaders(),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || 'Could not load resource requests.'
        )
      }

      setRequests(data.requests || [])
    } catch (err) {
      setError(err.message)
    }
  }

  const refreshAll = async () => {
    setLoading(true)
    setError('')

    await Promise.all([
      fetchResources(),
      fetchHospitals(),
      fetchRequests(),
    ])

    setLoading(false)
  }

  useEffect(() => {
    refreshAll()
  }, [])

  const visibleResources = useMemo(() => {
    if (!currentHospitalId) return resources

    return resources.filter(
      resource => String(resource.hospital) === currentHospitalId
    )
  }, [resources, currentHospitalId])

  const visibleRequests = useMemo(() => {
    if (!currentHospitalId) return requests

    return requests.filter(
      request =>
        String(request.requester_hospital) === currentHospitalId ||
        String(request.receiving_hospital) === currentHospitalId
    )
  }, [requests, currentHospitalId])

  const filteredResources = visibleResources.filter(resource => {
    const matchesSearch =
      (resource.resource_name || '').toLowerCase().includes(search.toLowerCase()) ||
      (resource.hospital_name || '').toLowerCase().includes(search.toLowerCase())

    const matchesType =
      filterType === 'All' || resource.resource_type === filterType

    return matchesSearch && matchesType
  })

  const filteredRequests = visibleRequests.filter(request => {
    return requestFilter === 'All' || request.status === requestFilter
  })

  const totalResources = visibleResources.length

  const availableResources = visibleResources.filter(
    resource => resource.is_available && resource.available_quantity > 0
  ).length

  const unavailableResources = totalResources - availableResources

  const incomingRequests = visibleRequests.filter(
    request => String(request.receiving_hospital) === currentHospitalId
  )

  const outgoingRequests = visibleRequests.filter(
    request => String(request.requester_hospital) === currentHospitalId
  )

  const pendingRequests = visibleRequests.filter(
    request => request.status === 'Pending'
  ).length

  const openAddModal = () => {
    setEditingResource(null)

    setForm({
      ...emptyForm,
      hospital: currentHospitalId || (
        hospitals.length > 0 ? String(hospitals[0].id) : ''
      ),
    })

    setShowModal(true)
    setError('')
    setSuccess('')
  }

  const openEditModal = (resource) => {
    setEditingResource(resource)

    setForm({
      hospital: String(resource.hospital),
      resource_type: resource.resource_type,
      resource_name: resource.resource_name,
      available_quantity: resource.available_quantity,
      total_quantity: resource.total_quantity,
      unit: resource.unit,
      is_available: resource.is_available,
      notes: resource.notes || '',
    })

    setShowModal(true)
    setError('')
    setSuccess('')
  }

  const handleChange = (e) => {
    const { name, value, type, checked } = e.target

    setForm(previous => ({
      ...previous,
      [name]: type === 'checkbox' ? checked : value,
    }))
  }

  const handleSubmit = async (e) => {
    e.preventDefault()

    try {
      setSaving(true)
      setError('')
      setSuccess('')

      const payload = {
        ...form,
        hospital: Number(form.hospital),
        available_quantity: Number(form.available_quantity),
        total_quantity: Number(form.total_quantity),
      }

      const url = editingResource
        ? `${API_URL}/resources/${editingResource.id}/`
        : `${API_URL}/resources/`

      const response = await fetch(url, {
        method: editingResource ? 'PATCH' : 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || data.message || JSON.stringify(data))
      }

      setSuccess(
        editingResource
          ? 'Resource updated successfully!'
          : 'Resource created successfully!'
      )

      setShowModal(false)
      setForm(emptyForm)

      await fetchResources()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  const handleDelete = async (id) => {
    if (!window.confirm('Are you sure you want to delete this resource?')) {
      return
    }

    try {
      setError('')
      setSuccess('')

      const response = await fetch(`${API_URL}/resources/${id}/`, {
        method: 'DELETE',
        headers: getHeaders(),
      })

      if (!response.ok) {
        const data = await response.json()
        throw new Error(data.detail || data.message || 'Could not delete resource.')
      }

      setSuccess('Resource deleted successfully!')
      await fetchResources()
    } catch (err) {
      setError(err.message)
    }
  }

  const openRequestModal = () => {
    setRequestForm({
      ...emptyRequestForm,
      receiving_hospital: '',
    })

    setShowRequestModal(true)
    setError('')
    setSuccess('')
  }

  const handleRequestChange = (e) => {
    const { name, value } = e.target

    setRequestForm(previous => ({
      ...previous,
      [name]: value,
    }))
  }

  const handleCreateRequest = async (e) => {
    e.preventDefault()

    if (!currentHospitalId) {
      setError('A selected hospital is required to create a resource request.')
      return
    }

    if (!requestForm.receiving_hospital) {
      setError('Please select the hospital you want to request resources from.')
      return
    }

    try {
      setRequestSaving(true)
      setError('')
      setSuccess('')

      const payload = {
        requester_hospital: Number(currentHospitalId),
        receiving_hospital: Number(requestForm.receiving_hospital),
        resource_type: requestForm.resource_type,
        resource_name: requestForm.resource_name.trim(),
        requested_quantity: Number(requestForm.requested_quantity),
        unit: requestForm.unit.trim(),
        reason: requestForm.reason.trim(),
      }

      const response = await fetch(`${API_URL}/resource-requests/`, {
        method: 'POST',
        headers: getHeaders(),
        body: JSON.stringify(payload),
      })

      const data = await response.json()

      if (!response.ok) {
        throw new Error(data.detail || data.message || JSON.stringify(data))
      }

      setShowRequestModal(false)
      setSuccess('Resource request submitted successfully!')

      await fetchRequests()
    } catch (err) {
      setError(err.message)
    } finally {
      setRequestSaving(false)
    }
  }

  const updateRequestStatus = async (request, status) => {
    const message = `Are you sure you want to change this request to "${status}"?`

    if (!window.confirm(message)) return

    try {
      setError('')
      setSuccess('')

      const response = await fetch(
        `${API_URL}/resource-requests/${request.id}/`,
        {
          method: 'PATCH',
          headers: getHeaders(),
          body: JSON.stringify({ status }),
        }
      )

      const data = await response.json()

      if (!response.ok) {
        throw new Error(
          data.detail || data.message || JSON.stringify(data)
        )
      }

      setSuccess(`Request status updated to ${status}.`)

      await Promise.all([
        fetchRequests(),
        fetchResources(),
      ])
    } catch (err) {
      setError(err.message)
    }
  }

  const getHospitalName = (id, fallback) => {
    return (
      fallback ||
      hospitals.find(hospital => String(hospital.id) === String(id))?.name ||
      'Unknown Hospital'
    )
  }

  const renderRequestActions = (request) => {
    const isIncoming =
      String(request.receiving_hospital) === currentHospitalId

    const isOutgoing =
      String(request.requester_hospital) === currentHospitalId

    if (isAdmin) {
      return <span className="text-xs text-gray-500">Admin monitoring</span>
    }

    if (isIncoming && request.status === 'Pending') {
      return (
        <div className="flex flex-wrap gap-2">
          <button
            onClick={() => updateRequestStatus(request, 'Accepted')}
            className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20"
          >
            Accept
          </button>

          <button
            onClick={() => updateRequestStatus(request, 'Rejected')}
            className="rounded-lg bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20"
          >
            Reject
          </button>
        </div>
      )
    }

    if (request.status === 'Accepted' && isIncoming) {
      return (
        <button
          onClick={() => updateRequestStatus(request, 'In Transit')}
          className="rounded-lg bg-purple-500/10 px-3 py-2 text-xs font-medium text-purple-400 hover:bg-purple-500/20"
        >
          Mark In Transit
        </button>
      )
    }

    if (request.status === 'In Transit' && isOutgoing) {
      return (
        <button
          onClick={() => updateRequestStatus(request, 'Completed')}
          className="rounded-lg bg-emerald-500/10 px-3 py-2 text-xs font-medium text-emerald-400 hover:bg-emerald-500/20"
        >
          Mark Completed
        </button>
      )
    }

    if (
      isOutgoing &&
      ['Pending', 'Accepted'].includes(request.status)
    ) {
      return (
        <button
          onClick={() => updateRequestStatus(request, 'Cancelled')}
          className="rounded-lg bg-gray-500/10 px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-500/20"
        >
          Cancel
        </button>
      )
    }

    return <span className="text-xs text-gray-500">No action available</span>
  }

  return (
    <div className="space-y-6">

      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="mb-2 flex items-center gap-2 text-cyan-400">
            <Boxes size={20} />
            <span className="text-sm font-medium">
              Healthcare Resource Network
            </span>
          </div>

          <h1 className="text-2xl font-bold text-white sm:text-3xl">
            Hospital Resource Exchange
          </h1>

          <p className="mt-2 text-sm text-gray-400">
            Manage inventory and coordinate resource sharing between hospitals.
          </p>

          {currentHospital && (
            <p className="mt-2 text-sm text-cyan-400">
              Managing: {currentHospital.name}
            </p>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          <button
            onClick={refreshAll}
            disabled={loading}
            className="flex items-center gap-2 rounded-xl border border-white/10 bg-[#111827] px-4 py-3 text-sm text-gray-300 hover:bg-white/5"
          >
            <RefreshCw size={17} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>

          <button
            onClick={openAddModal}
            className="flex items-center gap-2 rounded-xl bg-cyan-500 px-4 py-3 text-sm font-semibold text-[#07111f] hover:bg-cyan-400"
          >
            <Plus size={18} />
            Add Resource
          </button>

          {!isAdmin && (
            <button
              onClick={openRequestModal}
              className="flex items-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-semibold text-[#07111f] hover:bg-emerald-400"
            >
              <Send size={17} />
              Request Resource
            </button>
          )}
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-300">
          <AlertCircle size={18} className="shrink-0" />
          <span>{error}</span>
          <button onClick={() => setError('')} className="ml-auto">
            <X size={17} />
          </button>
        </div>
      )}

      {success && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-500/20 bg-emerald-500/10 p-4 text-sm text-emerald-300">
          <CheckCircle2 size={18} />
          <span>{success}</span>
          <button onClick={() => setSuccess('')} className="ml-auto">
            <X size={17} />
          </button>
        </div>
      )}

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: 'Total Resources',
            value: totalResources,
            icon: Package,
            color: 'cyan',
          },
          {
            title: 'Available Resources',
            value: availableResources,
            icon: CheckCircle2,
            color: 'emerald',
          },
          {
            title: 'Unavailable Resources',
            value: unavailableResources,
            icon: AlertCircle,
            color: 'orange',
          },
          {
            title: 'Pending Requests',
            value: pendingRequests,
            icon: Clock,
            color: 'purple',
          },
        ].map((item, index) => {
          const Icon = item.icon

          const colors = {
            cyan: 'bg-cyan-500/10 text-cyan-400',
            emerald: 'bg-emerald-500/10 text-emerald-400',
            orange: 'bg-orange-500/10 text-orange-400',
            purple: 'bg-purple-500/10 text-purple-400',
          }

          return (
            <div
              key={index}
              className="rounded-2xl border border-white/10 bg-[#111827] p-5"
            >
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">{item.title}</p>
                  <h2 className="mt-3 text-3xl font-bold text-white">
                    {item.value}
                  </h2>
                </div>

                <div className={`rounded-xl p-3 ${colors[item.color]}`}>
                  <Icon size={24} />
                </div>
              </div>
            </div>
          )
        })}
      </div>

      <div className="flex flex-wrap gap-2 border-b border-white/10">
        <button
          onClick={() => setActiveTab('inventory')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium ${
            activeTab === 'inventory'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <Boxes size={17} />
          Resource Inventory
        </button>

        <button
          onClick={() => setActiveTab('requests')}
          className={`flex items-center gap-2 border-b-2 px-4 py-3 text-sm font-medium ${
            activeTab === 'requests'
              ? 'border-cyan-400 text-cyan-400'
              : 'border-transparent text-gray-400 hover:text-white'
          }`}
        >
          <ClipboardList size={17} />
          Resource Requests
          {pendingRequests > 0 && (
            <span className="rounded-full bg-orange-500/15 px-2 py-0.5 text-xs text-orange-400">
              {pendingRequests}
            </span>
          )}
        </button>
      </div>

      {activeTab === 'inventory' && (
        <>
          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#111827] p-4 sm:flex-row">
            <div className="relative flex-1">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-500"
              />

              <input
                type="text"
                placeholder="Search resource or hospital..."
                value={search}
                onChange={e => setSearch(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-[#0b1120] py-3 pl-10 pr-4 text-sm text-white outline-none focus:border-cyan-500"
              />
            </div>

            <select
              value={filterType}
              onChange={e => setFilterType(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
            >
              <option value="All">All Categories</option>
              {resourceTypes.map(type => (
                <option key={type} value={type}>{type}</option>
              ))}
            </select>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111827]">
            <div className="flex items-center justify-between border-b border-white/10 p-5">
              <div>
                <h2 className="font-semibold text-white">Resource Inventory</h2>
                <p className="mt-1 text-xs text-gray-500">
                  {filteredResources.length} resources found
                </p>
              </div>
              <Building2 size={22} className="text-cyan-400" />
            </div>

            {loading ? (
              <div className="p-12 text-center">
                <RefreshCw size={30} className="mx-auto animate-spin text-cyan-400" />
                <p className="mt-3 text-sm text-gray-400">Loading resources...</p>
              </div>
            ) : filteredResources.length === 0 ? (
              <div className="p-12 text-center">
                <Package size={40} className="mx-auto text-gray-600" />
                <h3 className="mt-4 font-semibold text-gray-300">No Resources Found</h3>
                <p className="mt-2 text-sm text-gray-500">
                  Add a hospital resource to get started.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[850px] text-left">
                  <thead className="bg-white/[0.025] text-xs uppercase text-gray-500">
                    <tr>
                      <th className="px-5 py-4">Resource</th>
                      <th className="px-5 py-4">Hospital</th>
                      <th className="px-5 py-4">Quantity</th>
                      <th className="px-5 py-4">Availability</th>
                      <th className="px-5 py-4">Updated By</th>
                      <th className="px-5 py-4">Actions</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-white/5">
                    {filteredResources.map(resource => {
                      const Icon = getResourceIcon(resource.resource_type)

                      const percentage = resource.total_quantity > 0
                        ? (resource.available_quantity / resource.total_quantity) * 100
                        : 0

                      const available =
                        resource.is_available && resource.available_quantity > 0

                      return (
                        <tr key={resource.id} className="transition hover:bg-white/[0.025]">
                          <td className="px-5 py-4">
                            <div className="flex items-center gap-3">
                              <div className="rounded-xl bg-cyan-500/10 p-3 text-cyan-400">
                                <Icon size={20} />
                              </div>
                              <div>
                                <p className="text-sm font-semibold text-white">
                                  {resource.resource_name}
                                </p>
                                <p className="mt-1 text-xs text-gray-500">
                                  {resource.resource_type}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="px-5 py-4 text-sm text-gray-300">
                            {resource.hospital_name}
                          </td>

                          <td className="px-5 py-4">
                            <p className="text-sm font-semibold text-white">
                              {resource.available_quantity} / {resource.total_quantity}
                            </p>
                            <p className="mt-1 text-xs text-gray-500">{resource.unit}</p>
                            <div className="mt-2 h-1.5 w-24 overflow-hidden rounded-full bg-white/5">
                              <div
                                className="h-full rounded-full bg-cyan-400"
                                style={{ width: `${Math.min(100, percentage)}%` }}
                              />
                            </div>
                          </td>

                          <td className="px-5 py-4">
                            <span className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                              available
                                ? 'bg-emerald-500/10 text-emerald-400'
                                : 'bg-red-500/10 text-red-400'
                            }`}>
                              {available ? 'Available' : 'Unavailable'}
                            </span>
                          </td>

                          <td className="px-5 py-4 text-sm text-gray-400">
                            {resource.updated_by_name || 'Unknown'}
                          </td>

                          <td className="px-5 py-4">
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => openEditModal(resource)}
                                className="rounded-lg border border-white/10 p-2 text-cyan-400 hover:bg-cyan-500/10"
                                title="Edit Resource"
                              >
                                <Edit size={16} />
                              </button>

                              <button
                                onClick={() => handleDelete(resource.id)}
                                className="rounded-lg border border-white/10 p-2 text-red-400 hover:bg-red-500/10"
                                title="Delete Resource"
                              >
                                <Trash2 size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </>
      )}

      {activeTab === 'requests' && (
        <div className="space-y-5">
          {!isAdmin && (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-2xl border border-white/10 bg-[#111827] p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-400">Incoming Requests</p>
                    <h3 className="mt-2 text-2xl font-bold text-white">
                      {incomingRequests.length}
                    </h3>
                  </div>
                  <ArrowDownToLine className="text-cyan-400" size={25} />
                </div>
              </div>

              <div className="rounded-2xl border border-white/10 bg-[#111827] p-5">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm text-gray-400">Outgoing Requests</p>
                    <h3 className="mt-2 text-2xl font-bold text-white">
                      {outgoingRequests.length}
                    </h3>
                  </div>
                  <ArrowUpFromLine className="text-emerald-400" size={25} />
                </div>
              </div>
            </div>
          )}

          <div className="flex flex-col gap-3 rounded-2xl border border-white/10 bg-[#111827] p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-semibold text-white">Resource Request Management</h2>
              <p className="mt-1 text-xs text-gray-500">
                Review and track hospital resource requests.
              </p>
            </div>

            <select
              value={requestFilter}
              onChange={e => setRequestFilter(e.target.value)}
              className="rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
            >
              <option value="All">All Statuses</option>
              {requestStatuses.map(status => (
                <option key={status} value={status}>{status}</option>
              ))}
            </select>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-12 text-center">
              <RefreshCw size={30} className="mx-auto animate-spin text-cyan-400" />
              <p className="mt-3 text-sm text-gray-400">Loading requests...</p>
            </div>
          ) : filteredRequests.length === 0 ? (
            <div className="rounded-2xl border border-white/10 bg-[#111827] p-12 text-center">
              <ClipboardList size={40} className="mx-auto text-gray-600" />
              <h3 className="mt-4 font-semibold text-gray-300">No Requests Found</h3>
              <p className="mt-2 text-sm text-gray-500">
                Resource requests will appear here.
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredRequests.map(request => (
                <div
                  key={request.id}
                  className="rounded-2xl border border-white/10 bg-[#111827] p-5"
                >
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-start">
                    <div className="flex items-start gap-3">
                      <div className="rounded-xl bg-cyan-500/10 p-3 text-cyan-400">
                        {request.resource_type === 'Blood'
                          ? <Droplets size={22} />
                          : request.resource_type === 'Oxygen'
                            ? <Wind size={22} />
                            : <Package size={22} />
                        }
                      </div>

                      <div>
                        <h3 className="font-semibold text-white">
                          {request.resource_name}
                        </h3>
                        <p className="mt-1 text-xs text-gray-400">
                          {request.resource_type}
                        </p>
                        <p className="mt-2 text-sm text-gray-300">
                          Quantity: <strong>{request.requested_quantity} {request.unit}</strong>
                        </p>
                      </div>
                    </div>

                    <span className={`w-fit rounded-lg px-3 py-1.5 text-xs font-medium ${getStatusStyle(request.status)}`}>
                      {request.status}
                    </span>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-3 border-t border-white/5 pt-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs text-gray-500">Requesting Hospital</p>
                      <p className="mt-1 text-sm text-white">
                        {getHospitalName(
                          request.requester_hospital,
                          request.requester_hospital_name
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Requested From</p>
                      <p className="mt-1 text-sm text-white">
                        {getHospitalName(
                          request.receiving_hospital,
                          request.receiving_hospital_name
                        )}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Requested By</p>
                      <p className="mt-1 text-sm text-gray-300">
                        {request.requested_by_name || 'Unknown'}
                      </p>
                    </div>

                    <div>
                      <p className="text-xs text-gray-500">Requested At</p>
                      <p className="mt-1 text-sm text-gray-300">
                        {request.created_at
                          ? new Date(request.created_at).toLocaleString()
                          : 'N/A'}
                      </p>
                    </div>
                  </div>

                  {request.reason && (
                    <div className="mt-4 rounded-xl bg-white/[0.025] p-3">
                      <p className="text-xs text-gray-500">Reason</p>
                      <p className="mt-1 text-sm text-gray-300">{request.reason}</p>
                    </div>
                  )}

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-white/5 pt-4">
                    <div className="flex items-center gap-2 text-xs text-gray-500">
                      {request.status === 'In Transit'
                        ? <Truck size={15} />
                        : request.status === 'Completed'
                          ? <CheckCircle2 size={15} />
                          : request.status === 'Rejected' || request.status === 'Cancelled'
                            ? <Ban size={15} />
                            : <Clock size={15} />
                      }
                      Request #{request.id}
                    </div>

                    {renderRequestActions(request)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {showModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-2xl rounded-2xl border border-white/10 bg-[#111827] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 p-5">
              <div>
                <h2 className="text-lg font-bold text-white">
                  {editingResource ? 'Update Resource' : 'Add New Resource'}
                </h2>
                <p className="mt-1 text-xs text-gray-400">
                  Enter hospital resource information.
                </p>
              </div>

              <button
                onClick={() => setShowModal(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-white/10"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-5 p-5">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm text-gray-300">Hospital</label>
                  <select
                    name="hospital"
                    value={form.hospital}
                    onChange={handleChange}
                    required
                    disabled={!isAdmin}
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500 disabled:opacity-70"
                  >
                    <option value="">Select Hospital</option>
                    {hospitals.map(hospital => (
                      <option key={hospital.id} value={hospital.id}>
                        {hospital.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-300">Resource Type</label>
                  <select
                    name="resource_type"
                    value={form.resource_type}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  >
                    {resourceTypes.map(type => (
                      <option key={type} value={type}>{type}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-300">Resource Name</label>
                  <input
                    name="resource_name"
                    value={form.resource_name}
                    onChange={handleChange}
                    placeholder="e.g. Oxygen Cylinder"
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-300">Available Quantity</label>
                  <input
                    type="number"
                    min="0"
                    name="available_quantity"
                    value={form.available_quantity}
                    onChange={handleChange}
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-300">Total Quantity</label>
                  <input
                    type="number"
                    min="0"
                    name="total_quantity"
                    value={form.total_quantity}
                    onChange={handleChange}
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm text-gray-300">Unit</label>
                  <input
                    name="unit"
                    value={form.unit}
                    onChange={handleChange}
                    placeholder="e.g. Cylinder, Bag, Unit"
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="mb-2 block text-sm text-gray-300">Notes</label>
                  <textarea
                    name="notes"
                    value={form.notes}
                    onChange={handleChange}
                    rows="3"
                    placeholder="Additional information..."
                    className="w-full resize-none rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label className="flex cursor-pointer items-center gap-3 text-sm text-gray-300">
                    <input
                      type="checkbox"
                      name="is_available"
                      checked={form.is_available}
                      onChange={handleChange}
                      className="h-4 w-4 accent-cyan-500"
                    />
                    Resource is currently available
                  </label>
                </div>
              </div>

              <div className="flex justify-end gap-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="flex items-center gap-2 rounded-xl bg-cyan-500 px-5 py-3 text-sm font-semibold text-[#07111f] hover:bg-cyan-400 disabled:opacity-50"
                >
                  {saving && <RefreshCw size={16} className="animate-spin" />}
                  {saving
                    ? 'Saving...'
                    : editingResource
                      ? 'Update Resource'
                      : 'Create Resource'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showRequestModal && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-black/70 p-4">
          <div className="my-auto w-full max-w-xl rounded-2xl border border-white/10 bg-[#111827] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 p-5">
              <div>
                <h2 className="text-lg font-bold text-white">Request Hospital Resource</h2>
                <p className="mt-1 text-xs text-gray-400">
                  Send a resource request to another hospital.
                </p>
              </div>

              <button
                onClick={() => setShowRequestModal(false)}
                className="rounded-lg p-2 text-gray-400 hover:bg-white/10"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateRequest} className="space-y-4 p-5">
              <div>
                <label className="mb-2 block text-sm text-gray-300">Request From Hospital</label>
                <select
                  name="receiving_hospital"
                  value={requestForm.receiving_hospital}
                  onChange={handleRequestChange}
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                >
                  <option value="">Select Hospital</option>
                  {hospitals
                    .filter(hospital => String(hospital.id) !== currentHospitalId)
                    .map(hospital => (
                      <option key={hospital.id} value={hospital.id}>
                        {hospital.name}
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Resource Type</label>
                <select
                  name="resource_type"
                  value={requestForm.resource_type}
                  onChange={handleRequestChange}
                  className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                >
                  {resourceTypes.map(type => (
                    <option key={type} value={type}>{type}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Resource Name</label>
                <input
                  name="resource_name"
                  value={requestForm.resource_name}
                  onChange={handleRequestChange}
                  placeholder="e.g. Oxygen Cylinder"
                  required
                  className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="mb-2 block text-sm text-gray-300">Quantity</label>
                  <input
                    type="number"
                    name="requested_quantity"
                    min="1"
                    value={requestForm.requested_quantity}
                    onChange={handleRequestChange}
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm text-gray-300">Unit</label>
                  <input
                    name="unit"
                    value={requestForm.unit}
                    onChange={handleRequestChange}
                    placeholder="Cylinder / Bag"
                    required
                    className="w-full rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                  />
                </div>
              </div>

              <div>
                <label className="mb-2 block text-sm text-gray-300">Reason</label>
                <textarea
                  name="reason"
                  value={requestForm.reason}
                  onChange={handleRequestChange}
                  rows="3"
                  placeholder="Explain why this resource is needed..."
                  required
                  className="w-full resize-none rounded-xl border border-white/10 bg-[#0b1120] px-4 py-3 text-sm text-white outline-none focus:border-cyan-500"
                />
              </div>

              <div className="flex justify-end gap-3 border-t border-white/10 pt-5">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="rounded-xl border border-white/10 px-5 py-3 text-sm text-gray-300 hover:bg-white/5"
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={requestSaving}
                  className="flex items-center gap-2 rounded-xl bg-emerald-500 px-5 py-3 text-sm font-semibold text-[#07111f] hover:bg-emerald-400 disabled:opacity-50"
                >
                  {requestSaving && <RefreshCw size={16} className="animate-spin" />}
                  {requestSaving ? 'Sending...' : 'Send Request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  )
}

export default HospitalResourceExchange