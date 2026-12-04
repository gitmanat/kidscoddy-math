'use client'

import { useEffect, useMemo, useRef } from 'react'

// =====================================================================
// จับเวลา/พฤติกรรมการตอบของเด็กแต่ละครั้ง (ใช้ในหน้าทำโจทย์)
//  - active_ms  : เวลาที่เด็กอยู่หน้านี้จริง (หยุดนับเมื่อสลับแท็บ/แอป/ล็อกจอ)
//  - hidden_*   : ออกจากหน้าจอกี่ครั้ง/กี่วินาที (สัญญาณใช้เครื่องคิดเลข/ค้นเว็บ)
//  - paste/jump : วางคำตอบ หรือคำตอบโผล่มาทีเดียวทั้งก้อน
// =====================================================================

export type InputSource = 'key' | 'keypad' | 'choice'

export interface AttemptMetrics {
  shown_at: string
  submitted_at: string
  wall_ms: number
  active_ms: number
  first_input_ms: number | null
  typing_ms: number | null
  hidden_count: number
  hidden_ms: number
  keystrokes: number
  keypad_taps: number
  paste_count: number
  max_jump: number
  input_mode: 'native' | 'keypad' | 'choice'
  knowledge_opened: boolean // เปิดอ่านความรู้ในช่วงของครั้งนี้
  knowledge_ms: number // เวลาที่เปิดอ่านในช่วงนี้
}

interface TrackerState {
  problemId: string | null
  shownAt: number
  activeMs: number
  activeSince: number | null
  hiddenSince: number | null
  hiddenMs: number
  hiddenCount: number
  firstInputAt: number | null
  keystrokes: number
  keypadTaps: number
  pasteCount: number
  maxJump: number
  mode: 'native' | 'keypad' | 'choice'
  knowledgeOpenedAt: number | null
  knowledgeMs: number
  knowledgeOpens: number
}

const MIN_AWAY_MS = 1500 // ออกจากหน้าจอสั้นกว่านี้ (เช่น แจ้งเตือนเด้ง) ไม่นับเป็น "ออกไป"

const pageVisible = () => typeof document === 'undefined' || document.visibilityState === 'visible'

function fresh(problemId: string | null): TrackerState {
  const now = Date.now()
  const vis = pageVisible()
  return {
    problemId,
    shownAt: now,
    activeMs: 0,
    activeSince: vis ? now : null,
    hiddenSince: vis ? null : now,
    hiddenMs: 0,
    hiddenCount: 0,
    firstInputAt: null,
    keystrokes: 0,
    keypadTaps: 0,
    pasteCount: 0,
    maxJump: 0,
    mode: 'native',
    knowledgeOpenedAt: null,
    knowledgeMs: 0,
    knowledgeOpens: 0,
  }
}

export function useAttemptTracker() {
  const ref = useRef<TrackerState | null>(null)
  const get = () => (ref.current ??= fresh(null))

  const pause = () => {
    const s = get()
    if (s.activeSince === null) return
    const now = Date.now()
    s.activeMs += now - s.activeSince
    s.activeSince = null
    s.hiddenSince = now
  }

  const resume = () => {
    const s = get()
    if (s.activeSince !== null) return
    const now = Date.now()
    if (s.hiddenSince !== null) {
      const away = now - s.hiddenSince
      s.hiddenMs += away
      if (away >= MIN_AWAY_MS) s.hiddenCount += 1
      s.hiddenSince = null
    }
    s.activeSince = now
  }

  useEffect(() => {
    const onVis = () => (document.visibilityState === 'hidden' ? pause() : resume())
    const onBlur = () => pause()
    const onFocus = () => {
      if (pageVisible()) resume()
    }
    const onPointer = () => {
      if (pageVisible()) resume()
    }
    document.addEventListener('visibilitychange', onVis)
    window.addEventListener('blur', onBlur)
    window.addEventListener('focus', onFocus)
    window.addEventListener('pointerdown', onPointer, true)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      window.removeEventListener('blur', onBlur)
      window.removeEventListener('focus', onFocus)
      window.removeEventListener('pointerdown', onPointer, true)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return useMemo(
    () => ({
      /** เรียกเมื่อเด็กเปิดข้อใหม่ (เริ่มจับเวลาใหม่) */
      start(problemId: string) {
        ref.current = fresh(problemId)
      },

      /** เรียกทุกครั้งที่คำตอบเปลี่ยน */
      noteInput(prev: string, next: string, source: InputSource) {
        const s = get()
        if (next === '') return
        resume()
        if (s.firstInputAt === null) s.firstInputAt = Date.now()
        if (source === 'keypad') {
          s.keypadTaps += 1
          s.mode = 'keypad'
        } else if (source === 'choice') {
          s.keystrokes += 1
          s.mode = 'choice'
        } else {
          s.keystrokes += 1
          if (s.mode !== 'keypad') s.mode = 'native'
          const jump = next.length - prev.length
          if (jump > s.maxJump) s.maxJump = jump
        }
      },

      notePaste() {
        get().pasteCount += 1
      },

      /** 📚 เด็กเปิด popup ความรู้ */
      knowledgeOpen() {
        const s = get()
        if (s.knowledgeOpenedAt === null) {
          s.knowledgeOpenedAt = Date.now()
          s.knowledgeOpens += 1
        }
      },

      /** 📚 เด็กปิด popup ความรู้ */
      knowledgeClose() {
        const s = get()
        if (s.knowledgeOpenedAt !== null) {
          s.knowledgeMs += Date.now() - s.knowledgeOpenedAt
          s.knowledgeOpenedAt = null
        }
      },

      /** เรียกตอนกดส่ง: ถ่ายค่าที่วัดได้ของ "ครั้งนี้" */
      snapshot(): AttemptMetrics {
        const s = get()
        const now = Date.now()
        const active = s.activeMs + (s.activeSince !== null ? now - s.activeSince : 0)
        let hiddenMs = s.hiddenMs
        let hiddenCount = s.hiddenCount
        if (s.hiddenSince !== null) {
          const away = now - s.hiddenSince
          hiddenMs += away
          if (away >= MIN_AWAY_MS) hiddenCount += 1
        }
        return {
          shown_at: new Date(s.shownAt).toISOString(),
          submitted_at: new Date(now).toISOString(),
          wall_ms: now - s.shownAt,
          active_ms: active,
          first_input_ms: s.firstInputAt === null ? null : s.firstInputAt - s.shownAt,
          typing_ms: s.firstInputAt === null ? null : now - s.firstInputAt,
          hidden_count: hiddenCount,
          hidden_ms: hiddenMs,
          keystrokes: s.keystrokes,
          keypad_taps: s.keypadTaps,
          paste_count: s.pasteCount,
          max_jump: s.maxJump,
          input_mode: s.mode,
          knowledge_opened: s.knowledgeOpens > 0,
          knowledge_ms: s.knowledgeMs + (s.knowledgeOpenedAt !== null ? now - s.knowledgeOpenedAt : 0),
        }
      },

      /** หลังส่งแล้ว เริ่มจับเวลาครั้งถัดไป (กรณีตอบผิดแล้วลองใหม่ในข้อเดิม) */
      afterAttempt() {
        ref.current = fresh(get().problemId)
      },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  )
}
