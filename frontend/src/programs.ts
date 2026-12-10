import { apiFetch } from './api.ts'
export type TrainingProgram = {
  id: string
  code: string
  name: string
  description: string | null
  isActive: boolean
  _count: { courses: number }
}

export type TrainingProgramInput = {
  code: string
  name: string
  description?: string
}

export type UpdateTrainingProgramInput = Partial<TrainingProgramInput> & {
  isActive?: boolean
}

async function readError(response: Response, fallback: string) {
  const payload = (await response.json().catch(() => null)) as
    | { message?: string | string[] }
    | null
  if (Array.isArray(payload?.message)) return payload.message.join(', ')
  return typeof payload?.message === 'string' ? payload.message : fallback
}

export async function getPrograms(accessToken: string): Promise<TrainingProgram[]> {
  const response = await apiFetch('/api/programs', {
    headers: { Authorization: `Bearer ${accessToken}` },
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể tải chương trình đào tạo'))
  }
  const payload: unknown = await response.json().catch(() => null)
  if (!Array.isArray(payload)) {
    throw new Error('Máy chủ trả về danh sách chương trình không hợp lệ')
  }
  return payload as TrainingProgram[]
}

export async function createProgram(
  accessToken: string,
  input: TrainingProgramInput,
): Promise<TrainingProgram> {
  const response = await apiFetch('/api/programs', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể tạo chương trình đào tạo'))
  }
  return (await response.json()) as TrainingProgram
}

export async function updateProgram(
  accessToken: string,
  programId: string,
  input: UpdateTrainingProgramInput,
): Promise<TrainingProgram> {
  const response = await apiFetch(`/api/programs/${encodeURIComponent(programId)}`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(input),
  })
  if (!response.ok) {
    throw new Error(await readError(response, 'Không thể cập nhật chương trình đào tạo'))
  }
  return (await response.json()) as TrainingProgram
}
