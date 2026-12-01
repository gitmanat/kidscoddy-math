'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { playDing } from '@/lib/chat'

// =====================================================================
// 👥 ตัวช่วยกลางของแชทเด็กกับเด็ก (ในห้องเกม) และคำชวนเล่นเกม
// =====================================================================

export type KidChatMode = 'off' | 'quick' | 'free'

export type RoomMsg = {
  id: string
  sender_id: string
  sender_name: string
  kind: 'quick' | 'text'
  body: string | null // null = ถูกซ่อน
  hidden: boolean
  created_at: string
}

export type GameInvite = {
  id: string
  from_id: string
  from_name: string
  code: string
  mode: 'versus' | 'coop'
  label: string | null
  created_at: string
}

export type KidChatSettings = {
  mode: KidChatMode
  invites_enabled: boolean
  muted: boolean
  phrases: string[]
  emojis: string[]
}

export const kidChatErrorText = (code?: string) => {
  switch (code) {
    case 'chat_off':
      return 'ตอนนี้ครูปิดแชทเพื่อนไว้ก่อนนะ'
    case 'muted':
      return 'ครูพักแชทของหนูไว้ชั่วคราว ลองถามครูได้นะ'
    case 'text_not_allowed':
    case 'bad_phrase':
      return 'ตอนนี้ใช้ได้เฉพาะข้อความสำเร็จรูปนะ'
    case 'too_fast':
      return 'ส่งเร็วไปนิดนึง รอสักครู่นะ ⏳'
    case 'too_long':
      return 'ข้อความยาวไป ลองพิมพ์ให้สั้นลงนะ'
    case 'personal_info':
      return 'เพื่อความปลอดภัย ห้ามส่งเบอร์โทร ลิงก์ หรือไอดีไลน์นะ 💛'
    case 'blocked_word':
      return 'ข้อความนี้มีคำที่ไม่สุภาพ ลองพิมพ์ใหม่นะ 🌈'
    case 'not_in_room':
      return 'หนูไม่ได้อยู่ในห้องนี้แล้ว'
    case 'invites_off':
      return 'ตอนนี้ครูปิดการส่งคำชวนไว้ก่อนนะ'
    case 'no_targets':
      return 'เลือกเพื่อนที่จะชวนก่อนนะ'
    case 'too_many':
      return 'ชวนได้ครั้งละไม่เกิน 20 คนนะ'
    case 'bad_code':
      return 'รหัสห้องไม่ถูกต้อง'
    default:
      return 'ทำรายการไม่สำเร็จ ลองใหม่อีกครั้งนะ'
  }
}

// อีโมจิล้วน (ไม่มีตัวอักษร) ให้แสดงตัวใหญ่แบบรีแอคชั่น
export const isEmojiOnly = (s: string | null) => !!s && s.length <= 4 && !/[A-Za-zก-๙0-9]/.test(s)

// ตั้งค่าแชทเพื่อน + รายการข้อความสำเร็จรูป (ดึงจากฐานข้อมูล แหล่งเดียว)
// ถ้าโหลดไม่สำเร็จจะคืน error เป็นข้อความ เพื่อให้หน้าจอบอกสาเหตุ (ไม่ซ่อนตัวเงียบๆ)
export function useKidChatSettings(me: any) {
  const [settings, setSettings] = useState<KidChatSettings | null>(null)
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)

  useEffect(() => {
    if (!me?.id || me.role === 'admin') return
    let cancelled = false
    const load = async () => {
      const { data, error: err } = await supabase.rpc('kidchat_get_settings', { p_user_id: me.id })
      if (cancelled) return
      if (err || !data || data.error) {
        console.error('[kidchat] kidchat_get_settings ไม่สำเร็จ:', err ? { message: err.message, code: (err as any).code, details: (err as any).details, hint: (err as any).hint } : data)
        setError(String(err?.message || data?.error || 'ไม่มีข้อมูลตอบกลับ'))
        return
      }
      setError('')
      setSettings({
        mode: data.mode,
        invites_enabled: !!data.invites_enabled,
        muted: !!data.muted,
        phrases: data.phrases || [],
        emojis: data.emojis || [],
      })
    }
    load()
    const t = setInterval(load, 60_000)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [me?.id, me?.role, tick])

  const reload = useCallback(() => setTick((n) => n + 1), [])
  return { settings, error, reload }
}

// คำชวนที่ส่งมาถึงเรา: ดึงเป็นระยะ มีเสียงติ๊งเมื่อมีคำชวนใหม่
export function useGameInvites(me: any, enabled: boolean, intervalMs = 4000) {
  const [invites, setInvites] = useState<GameInvite[]>([])
  const knownRef = useRef<Set<string> | null>(null)
  const uid: string | null = me?.id && me.role !== 'admin' ? me.id : null

  useEffect(() => {
    if (!uid || !enabled) return
    let cancelled = false
    const load = async () => {
      if (document.visibilityState !== 'visible') return
      const { data } = await supabase.rpc('kidchat_my_invites', { p_user_id: uid })
      if (cancelled || !data || data.error) return
      const list: GameInvite[] = data.invites || []
      if (knownRef.current && list.some((i) => !knownRef.current!.has(i.id))) playDing()
      knownRef.current = new Set(list.map((i) => i.id))
      setInvites(list)
    }
    load()
    const t = setInterval(load, intervalMs)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [uid, enabled, intervalMs])

  const dismiss = useCallback(
    (id: string) => {
      setInvites((prev) => prev.filter((i) => i.id !== id))
      if (!uid) return
      // supabase.rpc() เป็น lazy ต้องมี .then() ถึงจะยิงจริง
      supabase.rpc('kidchat_dismiss_invite', { p_user_id: uid, p_invite_id: id }).then(
        () => {},
        () => {}
      )
    },
    [uid]
  )

  return { invites, dismiss }
}
