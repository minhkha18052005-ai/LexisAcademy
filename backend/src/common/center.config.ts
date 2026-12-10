export const LEXIS_CENTER_CONFIG = {
  code: 'LEXIS-01',
  name: 'Lexis Academy – Cơ sở 01',
  simulatedAddress: 'Số 01, đường Mô Phỏng, Thành phố Hồ Chí Minh',
  floors: 3,
  areaPerFloorSqm: 200,
  totalAreaSqm: 600,
  maxClassCapacity: 40,
  defaultClassCapacity: 20,
  tuitionStepVnd: 50_000,
  timezone: 'Asia/Ho_Chi_Minh',
  operatingStartTime: '07:00',
  operatingEndTime: '21:30',
} as const;

export function getEffectiveClassCapacity(
  classCapacity: number,
  roomCapacity?: number | null,
): number {
  const limits = [LEXIS_CENTER_CONFIG.maxClassCapacity, classCapacity];
  if (typeof roomCapacity === 'number' && roomCapacity > 0) {
    limits.push(roomCapacity);
  }
  return Math.max(1, Math.min(...limits));
}
