"use client"

import { create } from "zustand"
import { persist, createJSONStorage } from "zustand/middleware"
import type { KonfolioDraft } from "@/components/my-portfolios/editor/editorTypes"

type History = { past: KonfolioDraft[]; future: KonfolioDraft[] }

type PatchOptions = {
  /** false = apply the change without making it an undo step */
  history?: boolean
}

type State = {
  hasHydrated: boolean
  forceHydrate: () => Promise<void>

  draftsById: Record<string, KonfolioDraft>
  /** Undo/redo stacks per portfolio (kept in memory only, not saved to localStorage) */
  historyById: Record<string, History>

  getDraft: (id: string) => KonfolioDraft | undefined
  initDraftIfMissing: (draft: KonfolioDraft) => void
  setDraft: (id: string, draft: KonfolioDraft) => void
  patchDraft: (id: string, patch: Partial<KonfolioDraft>, opts?: PatchOptions) => void
  deleteDraft: (id: string) => void

  undo: (id: string) => void
  redo: (id: string) => void
  clearHistory: (id: string) => void
}

const MAX_HISTORY = 100
// Changes to the same fields within this window count as one step (typing, slider drags)
const COALESCE_MS = 600

// Server-side state, not user edits: changing these never creates an undo step,
// and undo/redo never rolls them back
const NON_HISTORY_KEYS = new Set(["status", "explore_enabled", "thumbnail_url", "updatedAt"])

const EMPTY_HISTORY: History = { past: [], future: [] }

// The last recorded edit, used to merge rapid repeats into one step
let lastEdit: { id: string; sig: string; at: number } | null = null

function safeLocalStorage() {
  if (typeof window === "undefined") return undefined
  return window.localStorage
}

/** Restore a snapshot's content but keep the current server-side fields */
function withServerFields(snapshot: KonfolioDraft, current: KonfolioDraft): KonfolioDraft {
  const cur = current as any
  return {
    ...snapshot,
    status: cur.status,
    explore_enabled: cur.explore_enabled,
    thumbnail_url: cur.thumbnail_url,
    updatedAt: Date.now(),
  } as KonfolioDraft
}

function sameValue(a: unknown, b: unknown) {
  if (a === b) return true
  try {
    return JSON.stringify(a) === JSON.stringify(b)
  } catch {
    return false
  }
}

export const useKonfolioDraftStore = create<State>()(
  persist(
    (set, get) => ({
      hasHydrated: false,

      forceHydrate: async () => {
        await (useKonfolioDraftStore as any).persist?.rehydrate?.()
      },

      draftsById: {},
      historyById: {},

      getDraft: (id) => get().draftsById[id],

      initDraftIfMissing: (draft) => {
        set((s) => {
          if (s.draftsById[draft.id]) return s

          return {
            ...s,
            draftsById: {
              ...s.draftsById,
              [draft.id]: draft,
            },
          }
        })
      },

      // Loading a draft (from the server or a fresh create) starts a clean history
      setDraft: (id, draft) => {
        if (lastEdit?.id === id) lastEdit = null
        set((s) => {
          const { [id]: _drop, ...restHistory } = s.historyById
          return {
            ...s,
            draftsById: {
              ...s.draftsById,
              [id]: draft,
            },
            historyById: restHistory,
          }
        })
      },

      patchDraft: (id, patch, opts) => {
        set((s) => {
          const cur = s.draftsById[id]
          if (!cur) return s

          const keys = Object.keys(patch)

          // Nothing actually changed: skip the update and don't create an undo step
          const changed = keys.some((k) => !sameValue((cur as any)[k], (patch as any)[k]))
          if (!changed) return s

          const next: KonfolioDraft = {
            ...cur,
            ...patch,
            template: cur.template,
            updatedAt: Date.now(),
          }

          let historyById = s.historyById
          const record =
            opts?.history !== false && keys.some((k) => !NON_HISTORY_KEYS.has(k))

          if (record) {
            const h = s.historyById[id] ?? EMPTY_HISTORY
            const now = Date.now()
            const sig = [...keys].sort().join("|")
            const coalesce =
              lastEdit !== null &&
              lastEdit.id === id &&
              lastEdit.sig === sig &&
              now - lastEdit.at < COALESCE_MS

            lastEdit = { id, sig, at: now }

            historyById = {
              ...s.historyById,
              [id]: {
                // Merged edits keep the snapshot from before the burst started
                past: coalesce ? h.past : [...h.past, cur].slice(-MAX_HISTORY),
                future: [],
              },
            }
          }

          return {
            ...s,
            draftsById: {
              ...s.draftsById,
              [id]: next,
            },
            historyById,
          }
        })
      },

      deleteDraft: (id) => {
        if (lastEdit?.id === id) lastEdit = null
        set((s) => {
          const nextDrafts = { ...s.draftsById }
          delete nextDrafts[id]
          const nextHistory = { ...s.historyById }
          delete nextHistory[id]
          return {
            ...s,
            draftsById: nextDrafts,
            historyById: nextHistory,
          }
        })
      },

      undo: (id) => {
        set((s) => {
          const cur = s.draftsById[id]
          const h = s.historyById[id]
          if (!cur || !h || h.past.length === 0) return s

          const prev = h.past[h.past.length - 1]
          lastEdit = null // the next edit always starts a new step

          return {
            ...s,
            draftsById: { ...s.draftsById, [id]: withServerFields(prev, cur) },
            historyById: {
              ...s.historyById,
              [id]: {
                past: h.past.slice(0, -1),
                future: [cur, ...h.future].slice(0, MAX_HISTORY),
              },
            },
          }
        })
      },

      redo: (id) => {
        set((s) => {
          const cur = s.draftsById[id]
          const h = s.historyById[id]
          if (!cur || !h || h.future.length === 0) return s

          const nextDraft = h.future[0]
          lastEdit = null

          return {
            ...s,
            draftsById: { ...s.draftsById, [id]: withServerFields(nextDraft, cur) },
            historyById: {
              ...s.historyById,
              [id]: {
                past: [...h.past, cur].slice(-MAX_HISTORY),
                future: h.future.slice(1),
              },
            },
          }
        })
      },

      clearHistory: (id) => {
        if (lastEdit?.id === id) lastEdit = null
        set((s) => {
          const nextHistory = { ...s.historyById }
          delete nextHistory[id]
          return { ...s, historyById: nextHistory }
        })
      },
    }),
    {
      name: "konfolio_drafts_v1",
      storage: createJSONStorage(() => safeLocalStorage() as Storage),
      // History is session-only; only the drafts are saved
      partialize: (s) => ({ draftsById: s.draftsById }),
      onRehydrateStorage: () => () => {
        useKonfolioDraftStore.setState({ hasHydrated: true })
      },
    }
  )
)

/** For optional undo/redo buttons */
export function useCanUndoRedo(id: string) {
  const canUndo = useKonfolioDraftStore((s) => (s.historyById[id]?.past.length ?? 0) > 0)
  const canRedo = useKonfolioDraftStore((s) => (s.historyById[id]?.future.length ?? 0) > 0)
  return { canUndo, canRedo }
}