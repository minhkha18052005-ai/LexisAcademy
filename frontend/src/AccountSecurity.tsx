import { useState, type FormEvent } from 'react'
import { changePassword, updateMyProfile, type MyProfile } from './account'
import { UserAvatar } from './components/ui/Charts'
import { LockIcon, UserIcon } from './components/ui/Icons'
import { getRoleLabel } from './portalFeatures'
import {
  ACCENT_STORAGE_KEY,
  accentOptions,
  nextThemePreference,
  normalizeAccent,
  themeLabel,
  type ThemePreference,
} from './theme'

type AccountSecurityProps = {
  accessToken: string
  user: MyProfile
  onProfileUpdated: (user: MyProfile) => void
  themePreference: ThemePreference
  onChangeTheme: (preference: ThemePreference) => void
  onLogout: () => void
  section: 'profile' | 'settings'
  onSectionChange: (section: 'profile' | 'settings') => void
}

const THEME_MODES: Array<{ value: ThemePreference; title: string; hint: string }> = [
  { value: 'light', title: 'Sáng', hint: 'Nền trắng sáng, chữ navy đậm' },
  { value: 'dark', title: 'Tối', hint: 'Nền tối dịu mắt ban đêm' },
  { value: 'system', title: 'Theo hệ thống', hint: 'Đồng bộ theo cài đặt thiết bị' },
]

export default function AccountSecurity({
  accessToken,
  user,
  onProfileUpdated,
  themePreference,
  onChangeTheme,
  onLogout,
  section,
  onSectionChange,
}: AccountSecurityProps) {
  const [fullName, setFullName] = useState(user.fullName)
  const [phone, setPhone] = useState(user.phone ?? '')
  const [profileError, setProfileError] = useState('')
  const [profileNotice, setProfileNotice] = useState('')
  const [isSavingProfile, setIsSavingProfile] = useState(false)
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [accent, setAccent] = useState(() => normalizeAccent(document.documentElement.dataset.accent))
  const [notifyUnreadBadge, setNotifyUnreadBadge] = useState(() => {
    try {
      return window.localStorage.getItem('kltn.notify-badge') !== '0'
    } catch {
      return true
    }
  })

  function changeAccent(value: string) {
    const selected = normalizeAccent(value)
    document.documentElement.dataset.accent = selected
    setAccent(selected)
    try {
      localStorage.setItem(ACCENT_STORAGE_KEY, selected)
    } catch {
      // The selected accent still applies while this tab is open.
    }
  }

  function toggleNotifyBadge(checked: boolean) {
    setNotifyUnreadBadge(checked)
    try {
      localStorage.setItem('kltn.notify-badge', checked ? '1' : '0')
    } catch {
      // Ignore storage errors in restricted browsing modes.
    }
  }

  async function handleProfileSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setProfileError('')
    setProfileNotice('')
    const normalizedName = fullName.trim()
    if (!normalizedName) {
      setProfileError('Họ tên không được để trống.')
      return
    }

    setIsSavingProfile(true)
    try {
      const updated = await updateMyProfile(accessToken, {
        fullName: normalizedName,
        phone: phone.trim() || null,
      })
      setFullName(updated.fullName)
      setPhone(updated.phone ?? '')
      onProfileUpdated(updated)
      setProfileNotice('Hồ sơ cá nhân đã được cập nhật.')
    } catch (caughtError) {
      setProfileError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể cập nhật hồ sơ. Vui lòng thử lại.',
      )
    } finally {
      setIsSavingProfile(false)
    }
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')

    if (newPassword !== confirmPassword) {
      setError('Mật khẩu mới và phần xác nhận chưa khớp.')
      return
    }

    setIsSubmitting(true)
    try {
      await changePassword(accessToken, currentPassword, newPassword)
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setNotice('Đổi mật khẩu thành công. Mật khẩu mới có hiệu lực cho lần đăng nhập tiếp theo.')
    } catch (caughtError) {
      setError(
        caughtError instanceof Error
          ? caughtError.message
          : 'Không thể đổi mật khẩu. Vui lòng thử lại.',
      )
    } finally {
      setIsSubmitting(false)
    }
  }

  const nextTheme = nextThemePreference(themePreference)

  return (
    <section className="account-security-panel" aria-labelledby="account-workspace-heading">
      <div className="v2-account-tabs" role="tablist" aria-label="Mục tài khoản và cài đặt">
        <button
          type="button"
          role="tab"
          aria-selected={section === 'profile'}
          className={`v2-subtab${section === 'profile' ? ' is-active' : ''}`}
          onClick={() => onSectionChange('profile')}
        >
          Hồ sơ cá nhân
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={section === 'settings'}
          className={`v2-subtab${section === 'settings' ? ' is-active' : ''}`}
          onClick={() => onSectionChange('settings')}
        >
          Cài đặt
        </button>
      </div>

      {section === 'profile' ? (
        <div className="v2-account-section">
          <div className="v2-profile-banner">
            <UserAvatar name={user.fullName} size="lg" />
            <div className="v2-profile-banner-meta">
              <h2 id="account-workspace-heading">{user.fullName}</h2>
              <p>{user.email} · {getRoleLabel(user.role)}</p>
            </div>
          </div>

          <div className="enrollments-heading">
            <div>
              <p className="eyebrow">HỒ SƠ CÁ NHÂN</p>
              <h3 id="account-profile-title">Thông tin chủ tài khoản</h3>
            </div>
            <span className="feature-card-icon" aria-hidden="true"><UserIcon /></span>
          </div>

          <form
            className="class-form account-security-form"
            aria-labelledby="account-profile-title"
            onSubmit={handleProfileSubmit}
          >
            <label htmlFor="profile-full-name">Họ và tên</label>
            <input
              id="profile-full-name"
              type="text"
              autoComplete="name"
              maxLength={100}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              required
            />
            <label htmlFor="profile-email">Email</label>
            <input id="profile-email" type="email" value={user.email} readOnly />
            <label htmlFor="profile-phone">Số điện thoại</label>
            <input
              id="profile-phone"
              type="tel"
              autoComplete="tel"
              maxLength={30}
              value={phone}
              onChange={(event) => setPhone(event.target.value)}
            />
            {profileError && <p className="error-message" role="alert">{profileError}</p>}
            {profileNotice && <p className="success-message" role="status">{profileNotice}</p>}
            <button className="primary-button" type="submit" disabled={isSavingProfile}>
              {isSavingProfile ? 'Đang lưu…' : 'Lưu hồ sơ'}
            </button>
          </form>
        </div>
      ) : (
        <div className="v2-account-section">
          <section className="class-form account-security-form" aria-labelledby="account-workspace-heading">
            <div className="v2-settings-row-head">
              <div>
                <p className="eyebrow">GIAO DIỆN</p>
                <h2 id="account-workspace-heading">Chế độ sáng / tối & màu nhấn</h2>
              </div>
              <button
                className="theme-toggle"
                type="button"
                onClick={() => onChangeTheme(nextTheme)}
                aria-label={`Giao diện ${themeLabel(themePreference)}. Chuyển sang ${themeLabel(nextTheme)}`}
                title={`Chuyển sang ${themeLabel(nextTheme)}`}
              >
                <span>{themeLabel(themePreference)}</span>
              </button>
            </div>

            <div className="v2-theme-grid" role="group" aria-label="Chọn chế độ giao diện">
              {THEME_MODES.map((modeOption) => {
                const isSelected = themePreference === modeOption.value
                return (
                  <button
                    key={modeOption.value}
                    type="button"
                    className={`v2-theme-card${isSelected ? ' is-selected' : ''}`}
                    aria-pressed={isSelected}
                    onClick={() => onChangeTheme(modeOption.value)}
                  >
                    <span className={`v2-theme-swatch is-${modeOption.value}`} aria-hidden="true" />
                    <strong>{modeOption.title}</strong>
                    <small>{modeOption.hint}</small>
                  </button>
                )
              })}
            </div>

            <label htmlFor="appearance-accent">Màu chủ đạo</label>
            <select id="appearance-accent" value={accent} onChange={(event) => changeAccent(event.target.value)}>
              {accentOptions.map((option) => (
                <option key={option.value} value={option.value}>{option.label}</option>
              ))}
            </select>

            <label className="v2-settings-checkbox" htmlFor="notify-badge-toggle">
              <input
                id="notify-badge-toggle"
                type="checkbox"
                checked={notifyUnreadBadge}
                onChange={(event) => toggleNotifyBadge(event.target.checked)}
              />
              <span>Hiển thị số thông báo chưa đọc trên trình duyệt này</span>
            </label>
          </section>

          <div className="enrollments-heading">
            <div>
              <p className="eyebrow">BẢO MẬT</p>
              <h2 id="account-security-title">Đổi mật khẩu</h2>
            </div>
            <span className="feature-card-icon" aria-hidden="true"><LockIcon /></span>
          </div>
          <p className="enrollments-message">
            Nhập mật khẩu hiện tại để xác nhận, sau đó đặt mật khẩu mới từ 8 đến 100 ký tự.
          </p>

          <form className="class-form account-security-form" onSubmit={handleSubmit}>
            <label htmlFor="current-password">Mật khẩu hiện tại</label>
            <input
              id="current-password"
              type="password"
              autoComplete="current-password"
              minLength={8}
              maxLength={100}
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              required
            />

            <label htmlFor="new-password">Mật khẩu mới</label>
            <input
              id="new-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={100}
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
            />

            <label htmlFor="confirm-password">Nhập lại mật khẩu mới</label>
            <input
              id="confirm-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              maxLength={100}
              value={confirmPassword}
              onChange={(event) => setConfirmPassword(event.target.value)}
              required
            />

            {error && <p className="error-message" role="alert">{error}</p>}
            {notice && <p className="success-message" role="status">{notice}</p>}

            <button className="primary-button" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Đang cập nhật…' : 'Đổi mật khẩu'}
            </button>
          </form>

          <section className="class-form account-security-form v2-logout-section" aria-labelledby="logout-section-title">
            <div className="v2-settings-row-head">
              <div>
                <p className="eyebrow">PHIÊN LÀM VIỆC</p>
                <h2 id="logout-section-title">Đăng xuất khỏi tài khoản</h2>
                <p className="enrollments-message">Kết thúc phiên hiện tại trên trình duyệt này và quay về trang đăng nhập.</p>
              </div>
              <button className="logout-button" type="button" onClick={onLogout}>
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M10 17l5-5-5-5m5 5H3" /><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6" />
                </svg>
                <span>Đăng xuất</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </section>
  )
}
