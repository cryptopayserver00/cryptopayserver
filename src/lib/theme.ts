export type UserTheme = 'auto' | 'light' | 'dark'

export const USER_STORE_STORAGE_KEY = 'cryptopayserver.store.user'

export function resolveIsDark(theme: UserTheme, prefersDark?: boolean): boolean {
  if (theme === 'dark') return true
  if (theme === 'light') return false
  if (typeof prefersDark === 'boolean') return prefersDark
  if (typeof window === 'undefined') return false
  return window.matchMedia('(prefers-color-scheme: dark)').matches
}

export function applyDocumentTheme(theme: UserTheme): boolean {
  if (typeof document === 'undefined') return false
  const isDark = resolveIsDark(theme)
  document.documentElement.classList.toggle('dark', isDark)
  document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
  return isDark
}

/** Inline boot script (needs CSP nonce). Reads zustand persist before paint. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t='auto';var r=localStorage.getItem('${USER_STORE_STORAGE_KEY}');if(r){var p=JSON.parse(r);if(p&&p.state&&p.state.userTheme)t=p.state.userTheme;}var d=t==='dark'||(t==='auto'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.classList.toggle('dark',d);document.documentElement.style.colorScheme=d?'dark':'light';}catch(e){}})();`
