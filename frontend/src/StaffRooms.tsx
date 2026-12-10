import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { createRoom, getManagedRooms, updateRoom, type RoomOption } from './trainingClasses'
import { inferRoomFloor, LEXIS_CENTER_CONFIG } from './centerConfig'
import { CAMPUS_VISUAL } from './components/ui/courseVisuals'
import { Drawer } from './components/ui/Drawer'
import { Modal } from './components/ui/Modal'
import { EyeIcon, PlusIcon } from './components/ui/Icons'

export default function StaffRooms({ accessToken }: { accessToken: string }) {
  const [rooms, setRooms] = useState<RoomOption[]>([])
  const [capacityDrafts, setCapacityDrafts] = useState<Record<string, string>>({})
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [capacity, setCapacity] = useState(String(LEXIS_CENTER_CONFIG.defaultClassCapacity))
  const [viewMode, setViewMode] = useState<'table' | 'floor'>('floor')
  const [floorFilter, setFloorFilter] = useState<'ALL' | number>('ALL')
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'INACTIVE'>('ALL')
  const [selectedRoom, setSelectedRoom] = useState<RoomOption | null>(null)
  const [isCreateOpen, setIsCreateOpen] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isSaving, setIsSaving] = useState(false)
  const [actionId, setActionId] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    let isActive = true
    getManagedRooms(accessToken)
      .then((result) => {
        if (isActive) {
          setRooms(result)
          setCapacityDrafts(Object.fromEntries(result.map((room) => [room.id, String(room.capacity)])))
        }
      })
      .catch((caughtError: unknown) => {
        if (isActive) {
          setError(caughtError instanceof Error ? caughtError.message : 'Không thể tải phòng học')
        }
      })
      .finally(() => {
        if (isActive) setIsLoading(false)
      })
    return () => {
      isActive = false
    }
  }, [accessToken])

  const filteredRooms = useMemo(() => {
    return rooms.filter((room) => {
      if (statusFilter === 'ACTIVE' && !room.isActive) return false
      if (statusFilter === 'INACTIVE' && room.isActive) return false
      if (floorFilter !== 'ALL' && inferRoomFloor(room.code, room.name) !== floorFilter) return false
      return true
    })
  }, [floorFilter, rooms, statusFilter])

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cap = Number(capacity)
    if (!Number.isInteger(cap) || cap < 1 || cap > LEXIS_CENTER_CONFIG.maxClassCapacity) {
      setError(`Sức chứa phòng phải từ 1 đến ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên.`)
      return
    }
    setIsSaving(true)
    setError('')
    setNotice('')
    try {
      const room = await createRoom(accessToken, { code, name, capacity: cap })
      setRooms((current) => [...current, room].sort((left, right) =>
        left.code.localeCompare(right.code, 'vi'),
      ))
      setCapacityDrafts((current) => ({ ...current, [room.id]: String(room.capacity) }))
      setCode('')
      setName('')
      setCapacity(String(LEXIS_CENTER_CONFIG.defaultClassCapacity))
      setIsCreateOpen(false)
      setNotice('Đã tạo phòng học.')
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể tạo phòng học')
    } finally {
      setIsSaving(false)
    }
  }

  async function handleActiveChange(room: RoomOption) {
    setActionId(room.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateRoom(accessToken, room.id, { isActive: !room.isActive })
      setRooms((current) => current.map((item) => item.id === room.id ? updated : item))
      setSelectedRoom((current) => (current?.id === updated.id ? updated : current))
      setNotice(updated.isActive ? `Đã kích hoạt phòng ${room.name}.` : `Đã tạm ngừng phòng ${room.name}.`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật trạng thái phòng')
    } finally {
      setActionId('')
    }
  }

  async function handleCapacitySave(room: RoomOption) {
    const nextCapacity = Number(capacityDrafts[room.id])
    if (!Number.isInteger(nextCapacity) || nextCapacity < 1 || nextCapacity > LEXIS_CENTER_CONFIG.maxClassCapacity) {
      setError(`Sức chứa phải là số nguyên từ 1 đến ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên.`)
      setNotice('')
      return
    }
    setActionId(room.id)
    setError('')
    setNotice('')
    try {
      const updated = await updateRoom(accessToken, room.id, { capacity: nextCapacity })
      setRooms((current) => current.map((item) => item.id === room.id ? updated : item))
      setCapacityDrafts((current) => ({ ...current, [room.id]: String(updated.capacity) }))
      setSelectedRoom((current) => (current?.id === updated.id ? updated : current))
      setNotice(`Đã cập nhật sức chứa phòng ${room.name}.`)
    } catch (caughtError: unknown) {
      setError(caughtError instanceof Error ? caughtError.message : 'Không thể cập nhật sức chứa phòng')
    } finally {
      setActionId('')
    }
  }

  return (
    <section className="enrollments-panel staff-classes" aria-labelledby="staff-rooms-title">
      <div className="enrollments-heading">
        <div>
          <h2 id="staff-rooms-title">{LEXIS_CENTER_CONFIG.name} ({LEXIS_CENTER_CONFIG.code})</h2>
        </div>
        <button className="v2-btn v2-btn-primary" type="button" onClick={() => setIsCreateOpen(true)}>
          <PlusIcon />
          <span>Thêm phòng</span>
        </button>
      </div>

      <figure className="v2-campus-banner v2-scroll-reveal">
        <div className="v2-campus-media v2-image-mask-reveal">
          <img
            src={CAMPUS_VISUAL.src}
            alt={CAMPUS_VISUAL.alt}
            width={CAMPUS_VISUAL.width}
            height={CAMPUS_VISUAL.height}
            loading="lazy"
            decoding="async"
            className="v2-parallax-media"
          />
        </div>
        <figcaption className="v2-campus-caption">
          <span>{CAMPUS_VISUAL.caption}</span>
          <span>{LEXIS_CENTER_CONFIG.footprint} · {LEXIS_CENTER_CONFIG.floors} tầng · {LEXIS_CENTER_CONFIG.totalAreaSqm} m²</span>
        </figcaption>
      </figure>

      <div className="v2-kv-grid" style={{ marginBottom: 14 }}>
        <div className="v2-kv-item">
          <span>Mô hình cơ sở minh họa</span>
          <strong>{LEXIS_CENTER_CONFIG.footprint} · {LEXIS_CENTER_CONFIG.floors} tầng · {LEXIS_CENTER_CONFIG.totalAreaSqm} m²</strong>
        </div>
        <div className="v2-kv-item">
          <span>Giới hạn sĩ số trung tâm</span>
          <strong>Tối đa {LEXIS_CENTER_CONFIG.maxClassCapacity} học viên / lớp · {rooms.filter((r) => r.isActive).length}/{rooms.length} phòng hoạt động</strong>
        </div>
      </div>

      <div className="v2-subtabs" role="tablist" aria-label="Chế độ xem phòng học">
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'floor'}
          className={`v2-subtab${viewMode === 'floor' ? ' is-active' : ''}`}
          onClick={() => setViewMode('floor')}
        >
          Sơ đồ theo tầng
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={viewMode === 'table'}
          className={`v2-subtab${viewMode === 'table' ? ' is-active' : ''}`}
          onClick={() => setViewMode('table')}
        >
          Bảng danh sách
        </button>
        <select
          aria-label="Lọc theo tầng"
          value={String(floorFilter)}
          onChange={(event) => setFloorFilter(event.target.value === 'ALL' ? 'ALL' : Number(event.target.value))}
          style={{ marginLeft: 'auto', minHeight: 32 }}
        >
          <option value="ALL">Tất cả các tầng</option>
          {LEXIS_CENTER_CONFIG.floorNotes.map((f) => (
            <option key={f.floor} value={f.floor}>{f.label}</option>
          ))}
        </select>
        <select
          aria-label="Lọc theo trạng thái phòng"
          value={statusFilter}
          onChange={(event) => setStatusFilter(event.target.value as 'ALL' | 'ACTIVE' | 'INACTIVE')}
          style={{ minHeight: 32 }}
        >
          <option value="ALL">Tất cả trạng thái</option>
          <option value="ACTIVE">Đang hoạt động</option>
          <option value="INACTIVE">Tạm ngừng / Bảo trì</option>
        </select>
      </div>

      {notice && <p className="success-message" role="status">{notice}</p>}
      {error && <p className="enrollments-error" role="alert">{error}</p>}

      {isLoading ? (
        <p className="enrollments-message">Đang tải phòng học…</p>
      ) : filteredRooms.length === 0 ? (
        <p className="enrollments-message">Không có phòng học phù hợp bộ lọc.</p>
      ) : viewMode === 'floor' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {LEXIS_CENTER_CONFIG.floorNotes
            .filter((f) => floorFilter === 'ALL' || floorFilter === f.floor)
            .map((floorMeta) => {
              const floorRooms = filteredRooms.filter((r) => inferRoomFloor(r.code, r.name) === floorMeta.floor)
              return (
                <div key={floorMeta.floor} className="dashboard-live-panel">
                  <div className="dashboard-live-panel-header">
                    <div>
                      <h3>{floorMeta.label}</h3>
                      <p>{floorMeta.summary}</p>
                    </div>
                    <span className="enrollment-count">{floorRooms.length} phòng</span>
                  </div>
                  {floorRooms.length === 0 ? (
                    <p className="enrollments-message">Chưa có phòng nào thuộc tầng này.</p>
                  ) : (
                    <div className="v2-menu-grid">
                      {floorRooms.map((room) => (
                        <button
                          key={room.id}
                          type="button"
                          className="feature-card"
                          style={{ alignItems: 'flex-start', textAlign: 'left', gap: 6, padding: 14 }}
                          onClick={() => setSelectedRoom(room)}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                            <span className="code-pill">{room.code}</span>
                            <span className={`status-badge ${room.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                              {room.isActive ? 'Hoạt động' : 'Tạm ngừng'}
                            </span>
                          </div>
                          <strong>{room.name}</strong>
                          <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                            Sức chứa: {room.capacity} HV · ~45m²
                          </span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
        </div>
      ) : (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Mã phòng</th>
                <th>Tên phòng</th>
                <th>Tầng</th>
                <th>Sức chứa</th>
                <th>Trạng thái</th>
                <th>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {filteredRooms.map((room) => (
                <tr key={room.id}>
                  <td><code>{room.code}</code></td>
                  <td><strong>{room.name}</strong></td>
                  <td>Tầng {inferRoomFloor(room.code, room.name)}</td>
                  <td>{room.capacity} HV</td>
                  <td>
                    <span className={`status-badge ${room.isActive ? 'status-confirmed' : 'status-cancelled'}`}>
                      {room.isActive ? 'Hoạt động' : 'Tạm ngừng'}
                    </span>
                  </td>
                  <td>
                    <div style={{ display: 'inline-flex', gap: 6 }}>
                      <button
                        className="v2-btn v2-btn-icon v2-btn-secondary"
                        type="button"
                        aria-label={`Chi tiết ${room.name}`}
                        title="Xem & chỉnh sửa"
                        onClick={() => setSelectedRoom(room)}
                      >
                        <EyeIcon />
                      </button>
                      <button
                        className="v2-btn v2-btn-secondary"
                        type="button"
                        disabled={actionId === room.id}
                        onClick={() => void handleActiveChange(room)}
                      >
                        {room.isActive ? 'Tạm ngừng' : 'Kích hoạt'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        open={isCreateOpen}
        title="Thêm phòng học"
        subtitle={`Phòng thuộc ${LEXIS_CENTER_CONFIG.name}. Sức chứa tối đa ${LEXIS_CENTER_CONFIG.maxClassCapacity} học viên.`}
        onClose={() => setIsCreateOpen(false)}
      >
        <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <label htmlFor="room-code">Mã phòng (VD: P.101, P.201)</label>
          <input id="room-code" value={code} onChange={(event) => setCode(event.target.value)} maxLength={30} required />
          <label htmlFor="room-name">Tên phòng</label>
          <input id="room-name" value={name} onChange={(event) => setName(event.target.value)} maxLength={100} required />
          <label htmlFor="room-capacity">Sức chứa (1–{LEXIS_CENTER_CONFIG.maxClassCapacity} học viên)</label>
          <input
            id="room-capacity"
            type="number"
            min={1}
            max={LEXIS_CENTER_CONFIG.maxClassCapacity}
            value={capacity}
            onChange={(event) => setCapacity(event.target.value)}
            required
          />
          <div className="payment-action-row" style={{ justifyContent: 'flex-end' }}>
            <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setIsCreateOpen(false)}>Hủy</button>
            <button className="v2-btn v2-btn-primary" type="submit" disabled={isSaving}>
              {isSaving ? 'Đang lưu…' : 'Thêm phòng'}
            </button>
          </div>
        </form>
      </Modal>

      <Drawer
        open={selectedRoom !== null}
        title={selectedRoom ? `${selectedRoom.name} (${selectedRoom.code})` : 'Chi tiết phòng'}
        subtitle={selectedRoom ? `Tầng ${inferRoomFloor(selectedRoom.code, selectedRoom.name)} · ${LEXIS_CENTER_CONFIG.name}` : undefined}
        onClose={() => setSelectedRoom(null)}
        footer={
          selectedRoom ? (
            <>
              <button className="v2-btn v2-btn-secondary" type="button" onClick={() => setSelectedRoom(null)}>Đóng</button>
              <button
                className={selectedRoom.isActive ? 'v2-btn v2-btn-destructive' : 'v2-btn v2-btn-primary'}
                type="button"
                disabled={actionId === selectedRoom.id}
                onClick={() => void handleActiveChange(selectedRoom)}
              >
                {selectedRoom.isActive ? 'Chuyển sang tạm ngừng' : 'Kích hoạt phòng'}
              </button>
            </>
          ) : null
        }
      >
        {selectedRoom && (
          <>
            <div className="v2-kv-grid">
              <div className="v2-kv-item">
                <span>Mã phòng</span>
                <code>{selectedRoom.code}</code>
              </div>
              <div className="v2-kv-item">
                <span>Vị trí</span>
                <strong>Tầng {inferRoomFloor(selectedRoom.code, selectedRoom.name)} (~45 m²)</strong>
              </div>
              <div className="v2-kv-item">
                <span>Trạng thái quản lý</span>
                <strong>{selectedRoom.isActive ? 'Đang hoạt động' : 'Tạm ngừng / Bảo trì'}</strong>
              </div>
              <div className="v2-kv-item">
                <span>Sức chứa hiện tại</span>
                <strong>{selectedRoom.capacity} học viên</strong>
              </div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <label htmlFor="drawer-room-capacity">Cập nhật sức chứa (1–{LEXIS_CENTER_CONFIG.maxClassCapacity} HV)</label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  id="drawer-room-capacity"
                  type="number"
                  min={1}
                  max={LEXIS_CENTER_CONFIG.maxClassCapacity}
                  value={capacityDrafts[selectedRoom.id] ?? String(selectedRoom.capacity)}
                  onChange={(event) => setCapacityDrafts((prev) => ({ ...prev, [selectedRoom.id]: event.target.value }))}
                />
                <button
                  className="v2-btn v2-btn-primary"
                  type="button"
                  disabled={actionId === selectedRoom.id}
                  onClick={() => void handleCapacitySave(selectedRoom)}
                >
                  Lưu sức chứa
                </button>
              </div>
            </div>
            <p className="vietqr-note">
              Phòng đã phát sinh lịch sử lớp học được giữ nguyên trong cơ sở dữ liệu; không xóa phòng có lịch sử. Phòng tạm ngừng sẽ không thể chọn khi xếp lịch lớp mới.
            </p>
          </>
        )}
      </Drawer>
    </section>
  )
}
