'use client'

import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import {
  ADMIN_INBOX_TOPIC,
  applyResolvedSos,
  chatErrorText,
  mergeMessages,
  playDing,
  roomTopic,
  type ChatMsg,
  type TeacherStatus,
} from '@/lib/chat'
import { ChatStyles, MessageBubble } from '@/components/ChatParts'

// ลิ้นชักแชทลอยในหน้าโจทย์
//  - รับคำสั่ง sendSos() จากปุ่ม "ติดโจทย์?" เดิม (ส่งเข้าแชทของครูเป็นการ์ดโจทย์)
//  - ครูตอบมา: มีเสียงติ๊ง + ป้ายเด้งให้แตะอ่าน (ไม่เด้งทับตอนเด็กกำลังคิดโจทย์)
//  - สถานะครูมาจากหน้า practice (เรียกใช้ useClassroomPresence ที่หน้านั้นครั้งเดียว)

export type SosChatDrawerHandle = {
  sendSos: (p: {
    setId: string
    problemId: string
    problemNo: number
    note: string
  }) => Promise<{ ok: boolean; errorText?: string }>
}

type Props = { me: any; teacherStatus: TeacherStatus; teacherReady: boolean }

const SosChatDrawer = forwardRef<SosChatDrawerHandle, Props>(function SosChatDrawer(
  { me, teacherStatus, teacherReady },
  ref
) {
  const [open, setOpen] = useState(false)
  const [roomKey, setRoomKey] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [unread, setUnread] = useState(0)
  const [peek, setPeek] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')

  const openRef = useRef(false)
  const roomChRef = useRef<any>(null)
  const inboxChRef = useRef<any>(null)
  const peekTimer = useRef<any>(null)
  const endRef = useRef<HTMLDivElement | null>(null)

  const isStudent = !!me?.id && me.role !== 'admin'

  useEffect(() => {
    openRef.current = open
  }, [open])

  const markRead = useCallback(() => {
    if (!me?.id) return
    // supabase.rpc() เป็น lazy ต้องมี .then() ถึงจะยิงจริง
    supabase.rpc('chat_mark_read', { p_user_id: me.id, p_student_id: null }).then(
      () => {},
      () => {}
    )
  }, [me?.id])

  // ---------- เริ่มต้น: เช็คว่ามีห้องกับข้อความค้างไหม (ไม่สร้างห้องใหม่) ----------
  useEffect(() => {
    if (!isStudent) return
    let cancelled = false
    supabase.rpc('chat_unread', { p_user_id: me.id }).then(({ data }: any) => {
      if (cancelled || !data || data.error) return
      setUnread(data.count || 0)
      if (data.room_key) setRoomKey(data.room_key)
    })
    return () => {
      cancelled = true
    }
  }, [isStudent, me?.id])

  // ---------- เปิดลิ้นชัก: โหลดประวัติ + ทำเครื่องหมายว่าอ่านแล้ว ----------
  const loadThread = useCallback(async () => {
    if (!me?.id) return
    const { data, error } = await supabase.rpc('chat_open', { p_user_id: me.id, p_student_id: null })
    if (error || !data || data.error) return
    setRoomKey(data.room_key)
    setMessages((prev) => mergeMessages(prev, data.messages || []))
    markRead()
    setUnread(0)
    setPeek('')
  }, [me?.id, markRead])

  useEffect(() => {
    if (open && isStudent) loadThread()
  }, [open, isStudent, loadThread])

  // ---------- ช่องเรียลไทม์ของห้อง ----------
  useEffect(() => {
    if (!roomKey || !isStudent) return
    const ch = supabase.channel(roomTopic(roomKey))
    ch.on('broadcast', { event: 'msg' }, ({ payload }: any) => {
      setMessages((prev) => applyResolvedSos(mergeMessages(prev, [payload as ChatMsg]), payload?.resolved_sos_ids))
      if (payload?.sender_role !== 'admin') return
      playDing()
      if (openRef.current) {
        markRead()
      } else {
        setUnread((n) => n + 1)
        setPeek(String(payload.body || '').slice(0, 60))
        clearTimeout(peekTimer.current)
        peekTimer.current = setTimeout(() => setPeek(''), 8000)
      }
    }).subscribe()
    roomChRef.current = ch
    return () => {
      roomChRef.current = null
      clearTimeout(peekTimer.current)
      supabase.removeChannel(ch)
    }
  }, [roomKey, isStudent, markRead])

  // ช่อง "เคาะ" ครูว่ามีข้อความใหม่ (ไม่มีเนื้อหาข้อความ)
  useEffect(() => {
    if (!isStudent) return
    const ch = supabase.channel(ADMIN_INBOX_TOPIC)
    ch.subscribe()
    inboxChRef.current = ch
    return () => {
      inboxChRef.current = null
      supabase.removeChannel(ch)
    }
  }, [isStudent])

  useEffect(() => {
    if (open) endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, open])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(t)
  }, [notice])

  // ---------- เด็กกด "ติดโจทย์?" (เรียกจากหน้า practice) ----------
  useImperativeHandle(
    ref,
    () => ({
      sendSos: async ({ setId, problemId, problemNo, note }) => {
        if (!isStudent) return { ok: false, errorText: 'ใช้ได้เฉพาะบัญชีนักเรียนนะ' }
        const { data, error } = await supabase.rpc('chat_send_sos', {
          p_user_id: me.id,
          p_set_id: String(setId),
          p_problem_id: String(problemId),
          p_problem_no: problemNo,
          p_note: note,
        })
        if (error || !data || data.error) return { ok: false, errorText: chatErrorText(data?.error) }

        setRoomKey(data.room_key)
        setMessages((prev) => mergeMessages(prev, [data.message]))
        roomChRef.current?.send({ type: 'broadcast', event: 'msg', payload: data.message })
        inboxChRef.current?.send({ type: 'broadcast', event: 'ping', payload: { student_id: me.id, sos: true } })
        setOpen(true) // เปิดลิ้นชักให้เด็กเห็นว่าส่งถึงครูแล้ว
        return { ok: true }
      },
    }),
    [isStudent, me?.id]
  )

  // ---------- ส่งข้อความธรรมดาจากลิ้นชัก ----------
  const send = async () => {
    const body = text.trim()
    if (!body || sending || !isStudent) return
    setSending(true)
    const { data, error } = await supabase.rpc('chat_send', { p_user_id: me.id, p_student_id: null, p_body: body })
    setSending(false)
    if (error || !data || data.error) {
      setNotice(chatErrorText(data?.error))
      return
    }
    setText('')
    setMessages((prev) => mergeMessages(prev, [data.message]))
    roomChRef.current?.send({ type: 'broadcast', event: 'msg', payload: data.message })
    inboxChRef.current?.send({ type: 'broadcast', event: 'ping', payload: { student_id: me.id } })
  }

  if (!isStudent) return null

  const statusUI = !teacherReady
    ? { dot: 'bg-gray-300', label: 'กำลังเช็คว่าครูอยู่ไหม...' }
    : teacherStatus === 'online'
      ? { dot: 'bg-emerald-500 animate-pulse', label: 'ครูออนไลน์อยู่' }
      : teacherStatus === 'busy'
        ? { dot: 'bg-amber-400', label: 'ครูกำลังตรวจงาน' }
        : { dot: 'bg-gray-300', label: 'ครูไม่อยู่ ฝากไว้ได้เลย' }

  return (
    <>
      <ChatStyles />

      {/* ปุ่มลอย + ป้ายเด้งเมื่อครูตอบ */}
      {!open && (
        <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
          {peek && (
            <button
              type="button"
              onClick={() => setOpen(true)}
              className="kc-pop max-w-[260px] text-left px-4 py-2.5 rounded-2xl rounded-br-md bg-amber-50 border-2 border-amber-300 shadow-lg text-xs font-bold text-amber-900 cursor-pointer animate-bounce"
            >
              👩‍🏫 ครูตอบแล้ว! <span className="font-semibold text-amber-800">“{peek}”</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setOpen(true)}
            className="relative w-14 h-14 rounded-full bg-gradient-to-tr from-amber-400 to-orange-500 text-white text-2xl shadow-xl hover:scale-110 active:scale-95 transition cursor-pointer"
            aria-label="คุยกับครู"
          >
            💬
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-6 h-6 px-1 bg-rose-500 text-white text-[11px] font-black rounded-full flex items-center justify-center shadow">
                {unread}
              </span>
            )}
          </button>
        </div>
      )}

      {/* ลิ้นชักแชท */}
      {open && (
        <div className="kc-pop fixed z-40 bottom-4 right-4 left-4 sm:left-auto sm:w-96 h-[62vh] max-h-[560px] flex flex-col rounded-3xl bg-white shadow-2xl border border-indigo-100 overflow-hidden">
          <div className="px-4 py-3 bg-gradient-to-r from-amber-400 to-orange-400 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2.5">
              <div className="relative">
                <div className="w-9 h-9 rounded-full bg-white/30 flex items-center justify-center text-xl">👩‍🏫</div>
                <span className={`absolute bottom-0 right-0 w-3 h-3 rounded-full border-2 border-white ${statusUI.dot}`} />
              </div>
              <div>
                <p className="text-sm font-black leading-tight">คุยกับครู</p>
                <p className="text-[11px] font-bold text-white/90">{statusUI.label}</p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="w-8 h-8 rounded-full bg-white/25 hover:bg-white/40 text-white font-black cursor-pointer"
              aria-label="ปิดแชท"
            >
              ✕
            </button>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto px-3 py-3 space-y-3 bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
            {messages.length === 0 && (
              <p className="text-center text-xs font-bold text-gray-400 py-6">ยังไม่มีข้อความ พิมพ์ถามครูได้เลย 👋</p>
            )}
            {messages.map((m) => (
              <MessageBubble key={m.id} msg={m} isMine={m.sender_id === me.id} />
            ))}
            <div ref={endRef} />
          </div>

          <div className="px-3 pt-2 pb-3 border-t border-indigo-100 bg-white space-y-2 shrink-0">
            {notice && (
              <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">
                {notice}
              </div>
            )}
            <div className="flex items-center gap-2">
              <input
                value={text}
                maxLength={500}
                onChange={(e) => setText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.nativeEvent.isComposing) send()
                }}
                placeholder="พิมพ์ถามครู..."
                className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-indigo-200 text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-400"
              />
              <button
                type="button"
                onClick={send}
                disabled={sending || !text.trim()}
                className="h-10 px-4 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 disabled:opacity-40 text-white text-sm font-black cursor-pointer"
              >
                {sending ? '...' : 'ส่ง'}
              </button>
            </div>
            <p className="text-[10px] font-semibold text-gray-400 text-center">
              👀 ครูเห็นว่าหนูกำลังทำข้อไหนอยู่ เพื่อช่วยได้ตรงจุด
            </p>
          </div>
        </div>
      )}
    </>
  )
})

export default SosChatDrawer
