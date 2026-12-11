import { vi } from 'vitest'
import { db } from './db.ts'

// Prefs live in localStorage, which node lacks.
export function stubLocalStorage(): void {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => void store.clear(),
  })
}

export const clearDatabase = () =>
  Promise.all([db.activities.clear(), db.entries.clear(), db.completions.clear()])
