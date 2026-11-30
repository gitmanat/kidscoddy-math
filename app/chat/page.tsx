'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import confetti from 'canvas-confetti'
import { supabase } from '@/lib/supabase'
import {
  ADMIN_INBOX_TOPIC,
  STUDENT_QUICK_REPLIES,
  applyResolvedSos,
  chatErrorText,
  getTeacherStatus,
  mergeMessages,
  playDing,
  roomTopic,
  useClassroomPresence,
  type ChatMsg,
} from '@/lib/chat'
import { ChatStyles, MathPad, MessageBubble, TypingDots } from '@/components/ChatParts'

export default function StudentChatPage() {
  const router = useRouter()
  const [me, setMe] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [roomKey, setRoomKey] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [showPad, setShowPad] = useState(false)
  const [teacherTyping, setTeacherTyping] = useState(false)

  const roomChRef = useRef<any>(null)
  const inboxChRef = useRef<any>(null)
  const typingTimer = useRef<any>(null)
  const lastTypingSent = useRef(0)
  const hadTeacherMsg = useRef(false)
  const endRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const { users, ready } = useClassroomPresence(me)
  const status = getTeacherStatus(users)

  // ---------- โหลดผู้ใช้ ----------
  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    if (u.role === 'admin') {
      router.replace('/admin/chat')
      return
    }
    setMe(u)
  }, [router])

  // หมายเหตุ: supabase.rpc() เป็น lazy ต้องมี .then() ถึงจะยิงคำขอจริง
  const markRead = useCallback((uid: string) => {
    supabase.rpc('chat_mark_read', { p_user_id: uid, p_student_id: null }).then(
      () => {},
      () => {}
    )
  }, [])

  const loadThread = useCallback(async (uid: string) => {
    const { data, error } = await supabase.rpc('chat_open', { p_user_id: uid, p_student_id: null })
    if (error || !data || data.error) return null
    setRoomKey(data.room_key)
    setMessages((prev) => mergeMessages(prev, data.messages || []))
    return data
  }, [])

  // ---------- เปิดห้องครั้งแรก ----------
  useEffect(() => {
    if (!me?.id) return
    loadThread(me.id).then((d) => {
      if (d) {
        hadTeacherMsg.current = (d.messages || []).some((m: ChatMsg) => m.sender_role === 'admin')
        markRead(me.id)
      }
      setLoading(false)
    })
  }, [me?.id, loadThread, markRead])

  // ---------- สำรอง: ดึงใหม่ทุก 30 วินาที และตอนกลับมาที่แท็บ (เผื่อ Realtime หลุด) ----------
  useEffect(() => {
    if (!me?.id) return
    const refresh = () => {
      if (document.visibilityState !== 'visible') return
      loadThread(me.id).then(() => markRead(me.id))
    }
    const t = setInterval(refresh, 30_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(t)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [me?.id, loadThread, markRead])

  // ---------- ช่องเรียลไทม์ของห้องนี้ ----------
  useEffect(() => {
    if (!roomKey || !me?.id) return
    const ch = supabase.channel(roomTopic(roomKey))
    ch.on('broadcast', { event: 'msg' }, ({ payload }: any) => {
      setMessages((prev) => applyResolvedSos(mergeMessages(prev, [payload as ChatMsg]), payload?.resolved_sos_ids))
      if (payload?.sender_role === 'admin') {
        setTeacherTyping(false)
        playDing()
        markRead(me.id)
        if (!hadTeacherMsg.current) {
          hadTeacherMsg.current = true
          confetti({ particleCount: 80, spread: 60, origin: { y: 0.6 } }) // ครูตอบครั้งแรก 🎉
        }
      }
    })
      .on('broadcast', { event: 'typing' }, ({ payload }: any) => {
        if (payload?.role !== 'admin') return
        setTeacherTyping(true)
        clearTimeout(typingTimer.current)
        typingTimer.current = setTimeout(() => setTeacherTyping(false), 3000)
      })
      .subscribe()
    roomChRef.current = ch
    return () => {
      roomChRef.current = null
      clearTimeout(typingTimer.current)
      supabase.removeChannel(ch)
    }
  }, [roomKey, me?.id, markRead])

  // ช่องสำหรับ "เคาะบอกครู" ว่ามีข้อความใหม่ (ไม่มีเนื้อหาข้อความ)
  useEffect(() => {
    if (!me?.id) return
    const ch = supabase.channel(ADMIN_INBOX_TOPIC)
    ch.subscribe()
    inboxChRef.current = ch
    return () => {
      inboxChRef.current = null
      supabase.removeChannel(ch)
    }
  }, [me?.id])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, teacherTyping])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(t)
  }, [notice])

  // ---------- ส่งข้อความ ----------
  const send = async (raw: string) => {
    const body = raw.trim()
    if (!body || sending || !me) return
    setSending(true)
    const { data, error } = await supabase.rpc('chat_send', { p_user_id: me.id, p_student_id: null, p_body: body })
    setSending(false)
    if (error || !data || data.error) {
      setNotice(chatErrorText(data?.error))
      return
    }
    setMessages((prev) => mergeMessages(prev, [data.message]))
    if (raw === text) setText('')
    setShowPad(false)
    roomChRef.current?.send({ type: 'broadcast', event: 'msg', payload: data.message })
    inboxChRef.current?.send({ type: 'broadcast', event: 'ping', payload: { student_id: me.id } })
  }

  const onType = (v: string) => {
    setText(v)
    const now = Date.now()
    if (v && now - lastTypingSent.current > 2000) {
      lastTypingSent.current = now
      roomChRef.current?.send({ type: 'broadcast', event: 'typing', payload: { role: 'student' } })
    }
  }

  const insertSymbol = (s: string) => {
    setText((t) => (t + s).slice(0, 500))
    inputRef.current?.focus()
  }

  const statusUI = !ready
    ? { dot: 'bg-gray-300', label: 'กำลังเช็คว่าครูอยู่ไหม...' }
    : status === 'online'
      ? { dot: 'bg-emerald-500 animate-pulse', label: 'ครูออนไลน์อยู่ ทักได้เลย!' }
      : status === 'busy'
        ? { dot: 'bg-amber-400', label: 'ครูกำลังตรวจงาน อาจตอบช้านิดนึง' }
        : { dot: 'bg-gray-300', label: 'ครูไม่อยู่ตอนนี้' }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">
        กำลังเข้าห้องคุยกับครู...
      </div>
    )
  }

  return (
    <div className="h-[100dvh] flex flex-col bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <ChatStyles />

      {/* หัวห้อง */}
      <header className="bg-white/90 backdrop-blur-md border-b border-indigo-100 px-4 py-3 shrink-0">
        <div className="max-w-3xl mx-auto flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="relative shrink-0">
              <div className="w-11 h-11 rounded-full bg-gradient-to-tr from-amber-300 to-orange-400 flex items-center justify-center text-2xl shadow-md">
                👩‍🏫
              </div>
              <span className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${statusUI.dot}`} />
            </div>
            <div className="min-w-0">
              <h1 className="font-extrabold text-gray-800 text-base">ห้องคุยกับครู</h1>
              <p className="text-xs font-bold text-gray-500 truncate">{statusUI.label}</p>
            </div>
          </div>
          <button
            onClick={() => router.push('/dashboard')}
            className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer shrink-0"
          >
            🏠 หน้าหลัก
          </button>
        </div>
      </header>

      {/* แจ้งเมื่อครูไม่อยู่: ฝากข้อความได้ ไม่หาย */}
      {ready && status === 'offline' && (
        <div className="bg-slate-100 border-b border-slate-200 px-4 py-2 text-center text-xs font-bold text-slate-600 shrink-0">
          📮 ฝากข้อความไว้ได้เลย ครูกลับมาแล้วจะตอบ และหนูจะเห็นเลขแจ้งเตือนที่หน้าหลัก
        </div>
      )}

      {/* ข้อความ */}
      <main className="flex-1 min-h-0 overflow-y-auto px-4 py-5">
        <div className="max-w-3xl mx-auto space-y-3">
          {messages.length === 0 && (
            <MessageBubble
              isMine={false}
              msg={{
                id: 'welcome',
                sender_id: 'teacher',
                sender_role: 'admin',
                body: 'สวัสดีจ้า! 👋 มีโจทย์ข้อไหนที่ติดอยู่ หรืออยากเล่าอะไรให้ครูฟัง พิมพ์มาได้เลยนะ',
                created_at: new Date().toISOString(),
              }}
            />
          )}
          {messages.map((m) => (
            <MessageBubble key={m.id} msg={m} isMine={m.sender_id === me?.id} />
          ))}
          {teacherTyping && <TypingDots who="ครู" />}
          <div ref={endRef} />
        </div>
      </main>

      {/* กล่องพิมพ์ */}
      <footer className="bg-white/95 backdrop-blur-md border-t border-indigo-100 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shrink-0">
        <div className="max-w-3xl mx-auto space-y-2">
          {notice && (
            <div className="px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
              {notice}
            </div>
          )}

          <div className="flex gap-2 overflow-x-auto pb-1">
            {STUDENT_QUICK_REPLIES.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => send(q)}
                disabled={sending}
                className="whitespace-nowrap px-3.5 py-1.5 rounded-full bg-indigo-50 hover:bg-indigo-100 disabled:opacity-50 border border-indigo-200 text-xs font-extrabold text-indigo-700 transition cursor-pointer"
              >
                {q}
              </button>
            ))}
          </div>

          {showPad && <MathPad onInsert={insertSymbol} />}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPad((v) => !v)}
              title="แป้นพิมพ์คณิต"
              className={`w-11 h-11 shrink-0 rounded-2xl text-lg font-black transition cursor-pointer ${
                showPad ? 'bg-indigo-600 text-white' : 'bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
              }`}
            >
              ➕
            </button>
            <input
              ref={inputRef}
              value={text}
              maxLength={500}
              onChange={(e) => onType(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(text)
              }}
              placeholder="พิมพ์ถามครูที่นี่..."
              className="flex-1 min-w-0 h-11 px-4 rounded-2xl border border-indigo-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <button
              type="button"
              onClick={() => send(text)}
              disabled={sending || !text.trim()}
              className="h-11 px-5 shrink-0 rounded-2xl bg-gradient-to-r from-indigo-600 to-purple-600 disabled:opacity-40 text-white text-sm font-black shadow-md hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              {sending ? '...' : 'ส่ง 🚀'}
            </button>
          </div>
        </div>
      </footer>
    </div>
  )
}
