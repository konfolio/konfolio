"use client"

import { useEffect } from "react"
import { useKonfolioDraftStore } from "@/stores/konfolioDraftStore"

const NON_TEXT_INPUT_TYPES = new Set([
  "checkbox", "radio", "range", "button", "submit", "reset", "file", "color", "image",
])

/** True when the key press belongs to a text field, which keeps the browser's own text undo */
function isTextEditingTarget(target: EventTarget | null) {
  const el = target as HTMLElement | null
  if (!el) return false
  if (el.isContentEditable) return true
  if (el.tagName === "TEXTAREA") return true
  if (el.tagName === "INPUT") {
    return !NON_TEXT_INPUT_TYPES.has((el as HTMLInputElement).type)
  }
  return false
}

/**
 * ⌘Z / Ctrl+Z → undo
 * ⌘⇧Z / Ctrl+Shift+Z / Ctrl+Y → redo
 */
export default function useUndoRedoHotkeys(draftId: string, enabled = true) {
  useEffect(() => {
    if (!enabled) return

    const onKeyDown = (e: KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey
      if (!mod || e.altKey) return

      const key = e.key.toLowerCase()
      const isUndo = key === "z" && !e.shiftKey
      const isRedo = (key === "z" && e.shiftKey) || (key === "y" && e.ctrlKey && !e.metaKey)
      if (!isUndo && !isRedo) return

      // Inside a text box, let the browser undo the typing itself
      if (isTextEditingTarget(e.target)) return

      e.preventDefault()
      const store = useKonfolioDraftStore.getState()
      if (isUndo) store.undo(draftId)
      else store.redo(draftId)
    }

    window.addEventListener("keydown", onKeyDown)
    return () => window.removeEventListener("keydown", onKeyDown)
  }, [draftId, enabled])
}