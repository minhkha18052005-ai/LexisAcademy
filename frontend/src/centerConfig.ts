export type SimulatedRoomSpec = {
  code: string
  name: string
  floor: number
  areaSqm: number
  capacity: number
  zone: string
}

export const LEXIS_CENTER_CONFIG = {
  code: 'LEXIS-HCM',
  name: 'Lexis Academy – Cơ sở TP.HCM',
  simulatedAddress: '268 Lý Thường Kiệt, Phường 14, Quận 10, TP. Hồ Chí Minh',
  hotline: '(028) 3868 2468',
  email: 'tuyensinh@lexis.edu.vn',
  isSimulatedModel: false,
  footprint: '10m × 20m',
  floors: 3,
  areaPerFloorSqm: 200,
  totalAreaSqm: 600,
  maxClassCapacity: 40,
  defaultClassCapacity: 20,
  tuitionStepVnd: 50_000,
  timezone: 'Asia/Ho_Chi_Minh',
  operatingHours: { start: '07:30', end: '21:30' },
  floorNotes: [
    { floor: 1, label: 'Tầng 1', summary: 'Khu lễ tân, tư vấn tuyển sinh & 2 phòng học (P.101, P.102)' },
    { floor: 2, label: 'Tầng 2', summary: 'Khu học liệu, tự học & 2 phòng học (P.201, P.202)' },
    { floor: 3, label: 'Tầng 3', summary: 'Khu giáo viên, phụ trợ & 2 phòng học (P.301, P.302)' },
  ],
  standardRooms: [
    { code: 'P.101', name: 'Phòng P.101 – Cambridge Kids', floor: 1, areaSqm: 45, capacity: 16, zone: 'Tầng 1' },
    { code: 'P.102', name: 'Phòng P.102 – Giao tiếp', floor: 1, areaSqm: 45, capacity: 18, zone: 'Tầng 1' },
    { code: 'P.201', name: 'Phòng P.201 – IELTS Studio', floor: 2, areaSqm: 45, capacity: 20, zone: 'Tầng 2' },
    { code: 'P.202', name: 'Phòng P.202 – TOEIC Lab', floor: 2, areaSqm: 45, capacity: 24, zone: 'Tầng 2' },
    { code: 'P.301', name: 'Phòng P.301 – Học thuật', floor: 3, areaSqm: 45, capacity: 20, zone: 'Tầng 3' },
    { code: 'P.302', name: 'Phòng P.302 – Hội thảo', floor: 3, areaSqm: 45, capacity: 30, zone: 'Tầng 3' },
  ] satisfies SimulatedRoomSpec[],
} as const

export function effectiveClassCapacity(
  classCapacity: number,
  roomCapacity?: number | null,
): number {
  const candidates = [LEXIS_CENTER_CONFIG.maxClassCapacity, classCapacity]
  if (typeof roomCapacity === 'number' && roomCapacity > 0) {
    candidates.push(roomCapacity)
  }
  return Math.max(1, Math.min(...candidates))
}

export function inferRoomFloor(code: string, name: string): number {
  const normalized = `${code} ${name}`
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/đ/gi, 'd')
  const match = normalized.match(/(?:P[.\-\s]?|PHONG\s*(?:HOC\s*)?|TANG\s*|R[.\-\s]?)(\d)/i)
  if (match) {
    const floor = Number(match[1])
    if (floor >= 1 && floor <= LEXIS_CENTER_CONFIG.floors) return floor
  }
  return 1
}

export function formatVndInput(value: string | number): string {
  const digits = String(value).replace(/[^\d]/g, '')
  if (!digits) return ''
  return new Intl.NumberFormat('vi-VN').format(Number(digits))
}

export function parseVndInput(formatted: string): number {
  const digits = formatted.replace(/[^\d]/g, '')
  return digits ? Number(digits) : 0
}
