export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = Exclude<ThemePreference, 'system'>

export const THEME_STORAGE_KEY = 'kltn.ui-theme'
export const ACCENT_STORAGE_KEY = 'kltn.ui-accent'

export const accentOptions = [
  { value: 'blue', label: 'Xanh dương' },
  { value: 'teal', label: 'Xanh ngọc' },
  { value: 'violet', label: 'Tím' },
] as const

export function normalizeAccent(value: string | null | undefined) {
  return accentOptions.find((option) => option.value === value)?.value ?? 'blue'
}

export function normalizeThemePreference(value: string | null | undefined): ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system' ? value : 'system'
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}

export function nextThemePreference(preference: ThemePreference): ThemePreference {
  if (preference === 'system') return 'light'
  if (preference === 'light') return 'dark'
  return 'system'
}

export function themeLabel(preference: ThemePreference) {
  const labels: Record<ThemePreference, string> = {
    system: 'Hệ thống',
    light: 'Sáng',
    dark: 'Tối',
  }
  return labels[preference]
}
