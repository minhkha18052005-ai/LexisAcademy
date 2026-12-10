import { apiFetch } from './api.ts'

export type AdmissionLeadStatus = 'NEW' | 'CONTACTED' | 'TRIAL_SCHEDULED' | 'TRIAL_COMPLETED' | 'PLACEMENT_ASSESSED' | 'ENROLLMENT_PENDING' | 'ENROLLED' | 'LOST'
export type AdmissionActivityType = 'CONSULTATION' | 'TRIAL_SCHEDULED' | 'TRIAL_COMPLETED' | 'PLACEMENT_ASSESSED' | 'NOTE' | 'ENROLLMENT_LINKED'

export type AdmissionCatalog = {
  courses: Array<{ id: string; code: string; name: string; level: string }>
  trialClasses: Array<{
    id: string; code: string; name: string; startDate: string; endDate: string
    capacity: number; availableSeats: number
    course: { id: string; code: string; name: string; level: string }
  }>
}

export type AdmissionLead = {
  id: string; fullName: string; email: string | null; phone: string | null
  guardianName: string | null; guardianPhone: string | null; source: string | null
  desiredLevel: string | null; status: AdmissionLeadStatus; consultationAt: string | null
  trialAt: string | null; trialClassId: string | null; placementLevel: string | null
  placementNotes: string | null; closedReason: string | null; interestCourseId: string | null
  linkedEnrollmentId: string | null; createdAt: string; updatedAt: string
  interestCourse: { id: string; code: string; name: string; level: string } | null
  trialClass: { id: string; code: string; name: string } | null
  linkedEnrollment?: { id: string; status: string; trainingClass: { id: string; code: string; name: string; course: { id: string; code: string; name: string } } } | null
  _count?: { activities: number }
  activities?: AdmissionActivity[]
}

export type AdmissionActivity = {
  id: string; type: AdmissionActivityType; details: string; scheduledAt: string | null
  createdAt: string; actor?: { fullName: string; role: string }
}

export type AdmissionLeadInput = {
  fullName: string; email?: string; phone?: string; guardianName?: string
  guardianPhone?: string; source?: string; desiredLevel?: string; interestCourseId?: string
}

export type AdmissionActivityInput = {
  type: AdmissionActivityType; details: string; scheduledAt?: string
  trialClassId?: string; placementLevel?: string
}

export type AdmissionEnrollmentCandidate = {
  id: string; status: string; student: { fullName: string; email: string; phone: string | null }
  trainingClass: { id: string; code: string; name: string; course: { code: string; name: string } }
}

async function request<T>(path: string, accessToken: string, init: RequestInit = {}): Promise<T> {
  const response = await apiFetch(`/api/admissions${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${accessToken}`,
      ...(init.body && { 'Content-Type': 'application/json' }),
      ...init.headers,
    },
  })
  if (!response.ok) {
    const payload = await response.json().catch(() => null) as { message?: string | string[] } | null
    const message = Array.isArray(payload?.message) ? payload.message.join(', ') : payload?.message
    throw new Error(message || 'Không thể xử lý hồ sơ tuyển sinh')
  }
  return await response.json() as T
}

export function getAdmissionCatalog(token: string) { return request<AdmissionCatalog>('/catalog', token) }
export function getAdmissionLeads(token: string, query: { status?: string; search?: string; page?: number } = {}) {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) if (value) params.set(key, String(value))
  return request<{ items: AdmissionLead[]; total: number; page: number; pageSize: number; totalPages: number }>(`/leads${params.size ? `?${params}` : ''}`, token)
}
export function getAdmissionLead(token: string, leadId: string) { return request<AdmissionLead>(`/leads/${encodeURIComponent(leadId)}`, token) }
export function createAdmissionLead(token: string, input: AdmissionLeadInput) {
  return request<AdmissionLead>('/leads', token, { method: 'POST', body: JSON.stringify(input) })
}
export function addAdmissionActivity(token: string, leadId: string, input: AdmissionActivityInput) {
  return request<{ lead: AdmissionLead; activity: AdmissionActivity }>(`/leads/${encodeURIComponent(leadId)}/activities`, token, { method: 'POST', body: JSON.stringify(input) })
}
export function closeAdmissionLead(token: string, leadId: string, reason: string) {
  return request<AdmissionLead>(`/leads/${encodeURIComponent(leadId)}/close`, token, { method: 'PATCH', body: JSON.stringify({ reason }) })
}
export function getAdmissionEnrollmentCandidates(token: string, leadId: string) {
  return request<AdmissionEnrollmentCandidate[]>(`/leads/${encodeURIComponent(leadId)}/enrollment-candidates`, token)
}
export function linkAdmissionEnrollment(token: string, leadId: string, enrollmentId: string) {
  return request<AdmissionLead>(`/leads/${encodeURIComponent(leadId)}/link-enrollment`, token, { method: 'POST', body: JSON.stringify({ enrollmentId }) })
}
