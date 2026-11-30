'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'

// =====================================================================
// 💬 ตัวช่วยกลางของระบบแชทครู-นักเรียน
// =====================================================================

export type ProblemMeta = {
  sos_id: string
  set_id: string
  problem_id: string
  problem_no?: number | null
  set_title?: string | null
  question_text?: string | null
}

export type ChatMsg = {
  id: string
  sender_id: string
  sender_role: 'student' | 'admin'
  body: string
  created_at: string
  kind?: 'text' | 'problem'
  meta?: ProblemMeta | null
  sos_status?: 'pending' | 'resolved' | null // เฉพาะการ์ดโจทย์
  resolved_sos_ids?: string[] // มากับข้อความที่ครูส่ง: เคส SOS ที่ถูกปิดอัตโนมัติ
}

export type PresenceUser = {
  id: string
  role: 'student' | 'admin'
  name: string
  status: 'online' | 'busy'
}

export type TeacherStatus = 'online' | 'busy' | 'offline'

export const ADMIN_INBOX_TOPIC = 'admin-inbox'
export const roomTopic = (roomKey: string) => `room:${roomKey}`
const STATUS_KEY = 'kidscoddy_chat_status'

// ข้อความด่วน (เด็กที่ไม่กล้าพิมพ์กดส่งได้เลย)
export const STUDENT_QUICK_REPLIES = [
  'หนูไม่เข้าใจข้อนี้ 😵',
  'ขอคำใบ้หน่อย 💡',
  'หนูทำได้แล้ว! 🎉',
  'ขอบคุณครูนะ 🙏',
]

export const TEACHER_QUICK_REPLIES = [
  'ครูมาแล้วจ้า 👋',
  'เก่งมาก! 👏',
  'ลองอ่านโจทย์อีกรอบนะ 📖',
  'ลองวาดรูปช่วยคิดดูไหม ✏️',
]

export const chatErrorText = (code?: string) => {
  switch (code) {
    case 'personal_info':
      return 'เพื่อความปลอดภัย ห้ามส่งเบอร์โทร ลิงก์ หรือไอดีไลน์ในแชทนะ 💛'
    case 'blocked_word':
      return 'ข้อความนี้มีคำที่ไม่สุภาพ ลองพิมพ์ใหม่นะ 🌈'
    case 'too_fast':
      return 'ส่งเร็วไปนิดนึง รอสักครู่แล้วส่งใหม่นะ ⏳'
    case 'too_long':
      return 'ข้อความยาวเกินไป ลองแบ่งส่งเป็นหลายข้อความนะ ✂️'
    case 'empty':
      return 'พิมพ์ข้อความก่อนนะ'
    case 'already_pending':
      return 'ข้อนี้ส่งให้ครูแล้ว ครูกำลังจะมาดูนะ 💛'
    case 'no_problem':
    case 'students_only':
      return 'ส่งโจทย์ข้อนี้ให้ครูไม่ได้ ลองรีเฟรชหน้านี้แล้วส่งใหม่นะ'
    default:
      return 'ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะ'
  }
}

// รวมข้อความใหม่เข้ากับของเดิม โดยกันซ้ำด้วย id และเรียงตามเวลา
export const mergeMessages = (prev: ChatMsg[], incoming: ChatMsg[]) => {
  const map = new Map<string, ChatMsg>()
  prev.forEach((m) => map.set(m.id, m))
  incoming.forEach((m) => map.set(m.id, m))
  return Array.from(map.values()).sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime()
  )
}

// ครูตอบแล้ว → การ์ดโจทย์ที่ถูกปิดอัตโนมัติเปลี่ยนเป็น "ตอบแล้ว" ทันที
export const applyResolvedSos = (prev: ChatMsg[], ids?: string[]) => {
  if (!ids || ids.length === 0) return prev
  return prev.map((m) =>
    m.kind === 'problem' && m.meta?.sos_id && ids.includes(String(m.meta.sos_id)) ? { ...m, sos_status: 'resolved' as const } : m
  )
}

// เสียง "ติ๊ง" สั้นๆ ไม่ต้องใช้ไฟล์เสียง (เบราว์เซอร์อาจบล็อกถ้ายังไม่เคยแตะหน้าจอ ก็แค่เงียบ)
export const playDing = () => {
  try {
    const AC = window.AudioContext || (window as any).webkitAudioContext
    if (!AC) return
    const ctx = new AC()
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = 'sine'
    osc.frequency.setValueAtTime(880, ctx.currentTime)
    osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12)
    gain.gain.setValueAtTime(0.0001, ctx.currentTime)
    gain.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + 0.02)
    gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.4)
    osc.connect(gain).connect(ctx.destination)
    osc.start()
    osc.stop(ctx.currentTime + 0.42)
    osc.onended = () => ctx.close()
  } catch {
    /* เงียบไว้ */
  }
}

export const getTeacherStatus = (users: PresenceUser[]): TeacherStatus => {
  const admins = users.filter((u) => u.role === 'admin')
  if (admins.some((a) => a.status === 'online')) return 'online'
  if (admins.length > 0) return 'busy'
  return 'offline'
}

// =====================================================================
// 🟢 Presence: ใครออนไลน์อยู่ตอนนี้ (เรียลไทม์ หายเองเมื่อปิดแท็บ)
//   ใช้ 1 ครั้งต่อ 1 หน้า (อย่าเรียกซ้ำในหน้าเดียวกัน)
//   ครูตั้งสถานะ "รับแชท / พักก่อน" ได้ จำไว้ใน localStorage
// =====================================================================
export function useClassroomPresence(me: any) {
  const [users, setUsers] = useState<PresenceUser[]>([])
  const [ready, setReady] = useState(false) // true เมื่อรับสถานะออนไลน์ครั้งแรกแล้ว (กันป้าย "ครูไม่อยู่" กะพริบ)
  const [myStatus, setMyStatusState] = useState<'online' | 'busy'>('online')
  const chRef = useRef<any>(null)
  const metaRef = useRef<any>(null)

  useEffect(() => {
    if (!me?.id) return
    const isAdmin = me.role === 'admin'
    const saved = isAdmin ? localStorage.getItem(STATUS_KEY) : null
    const initial: 'online' | 'busy' = saved === 'busy' ? 'busy' : 'online'
    setMyStatusState(initial)
    metaRef.current = { role: isAdmin ? 'admin' : 'student', name: me.display_name || '', status: initial }

    const ch = supabase.channel('classroom', { config: { presence: { key: me.id } } })
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState() as Record<string, any[]>
      setUsers(
        Object.entries(state).map(([id, metas]) => ({ id, ...(metas[metas.length - 1] as any) }))
      )
      setReady(true)
    }).subscribe(async (s: string) => {
      if (s === 'SUBSCRIBED') await ch.track(metaRef.current)
    })
    chRef.current = ch

    return () => {
      chRef.current = null
      supabase.removeChannel(ch)
    }
  }, [me?.id, me?.role, me?.display_name])

  const setMyStatus = useCallback((s: 'online' | 'busy') => {
    localStorage.setItem(STATUS_KEY, s)
    setMyStatusState(s)
    if (metaRef.current) {
      metaRef.current = { ...metaRef.current, status: s }
      chRef.current?.track(metaRef.current)
    }
  }, [])

  return { users, ready, myStatus, setMyStatus }
}

// =====================================================================
// 🔔 Badge ข้อความที่ยังไม่อ่าน (สำหรับ Dashboard)
//   - เด็ก: ฟังห้องของตัวเอง ครูส่งมาปุ๊บ badge ขึ้นปั๊บ + เสียงติ๊ง
//   - ครู: ฟัง admin-inbox (เด็กส่งมาจะ ping)
//   - สำรอง: ดึงใหม่ทุก 60 วินาที เผื่อ Realtime หลุด
// =====================================================================
export function useChatBadge(me: any) {
  const [unread, setUnread] = useState(0)
  const prevRef = useRef(0)

  useEffect(() => {
    if (!me?.id) return
    const isAdmin = me.role === 'admin'
    let ch: any = null
    let subscribedTopic: string | null = null
    let cancelled = false

    const load = async (ring: boolean) => {
      const { data } = await supabase.rpc('chat_unread', { p_user_id: me.id })
      if (cancelled || !data || data.error) return
      const count = data.count || 0
      setUnread(count)
      if (ring && count > prevRef.current) playDing()
      prevRef.current = count

      const topic = isAdmin ? ADMIN_INBOX_TOPIC : data.room_key ? roomTopic(data.room_key) : null
      if (topic && topic !== subscribedTopic) {
        if (ch) supabase.removeChannel(ch)
        subscribedTopic = topic
        ch = supabase.channel(topic)
        ch.on('broadcast', { event: isAdmin ? 'ping' : 'msg' }, () => load(true)).subscribe()
      }
    }

    load(false)
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') load(true)
    }, 60_000)

    return () => {
      cancelled = true
      clearInterval(timer)
      if (ch) supabase.removeChannel(ch)
    }
  }, [me?.id, me?.role])

  return { unread }
}
