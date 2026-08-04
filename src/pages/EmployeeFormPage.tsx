import { Navigate, useParams } from 'react-router-dom'

export default function EmployeeFormPage() {
  const { id } = useParams<{ id: string }>()
  if (id) {
    return <Navigate to="/employees" replace state={{ editEmployeeId: id }} />
  }
  return <Navigate to="/employees" replace state={{ openCreateForm: true }} />
}
