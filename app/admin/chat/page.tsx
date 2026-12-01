'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import {
  ADMIN_INBOX_TOPIC,
  TEACHER_QUICK_REPLIES,
  applyResolvedSos,
  chatErrorText,
  mergeMessages,
  playDing,
  roomTopic,
  useClassroomPresence,
  type ChatMsg,
} from '@/lib/chat'
import { ChatStyles, MathPad, MathText, MessageBubble, TypingDots } from '@/components/ChatParts'
import { isStuck, minutesText, useStudentActivity } from '@/lib/activity'

type StudentRow = { id: string; display_name: string; group_name: string | null; last_seen_at: string | null }
type Thread = {
  student_id: string
  unread_teacher: number
  last_message_preview: string | null
  last_message_at: string | null
  sos_pending: number
}

const ONLINE_WINDOW_MS = 3 * 60 * 1000 // ตรงกับ Dashboard: heartbeat ภายใน 3 นาที = ออนไลน์

export default function AdminChatPage() {
  const router = useRouter()
  const [me, setMe] = useState<any>(null)
  const [students, setStudents] = useState<StudentRow[]>([])
  const [threads, setThreads] = useState<Record<string, Thread>>({})
  const [activeId, setActiveId] = useState<string | null>(null)
  const [roomKey, setRoomKey] = useState<string | null>(null)
  const [messages, setMessages] = useState<ChatMsg[]>([])
  const [filter, setFilter] = useState<'all' | 'sos' | 'unread' | 'doing' | 'online'>('all')
  const [showProblem, setShowProblem] = useState(false)
  const [search, setSearch] = useState('')
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [showPad, setShowPad] = useState(false)
  const [studentTyping, setStudentTyping] = useState(false)
  const [mobileView, setMobileView] = useState<'list' | 'chat'>('list')
  const [now, setNow] = useState(0)

  const activeIdRef = useRef<string | null>(null)
  const roomChRef = useRef<any>(null)
  const typingTimer = useRef<any>(null)
  const lastTypingSent = useRef(0)
  const endRef = useRef<HTMLDivElement | null>(null)
  const inputRef = useRef<HTMLInputElement | null>(null)

  const { users: presence, myStatus, setMyStatus } = useClassroomPresence(me)
  const activity = useStudentActivity(me?.id) // ใครกำลังทำข้อไหน (ดึงทุก 10 วินาที)

  // ---------- ตรวจสิทธิ์: เฉพาะแอดมิน ----------
  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    if (u.role !== 'admin') {
      router.replace('/dashboard')
      return
    }
    setMe(u)
  }, [router])

  const refreshInbox = useCallback(async (adminId: string) => {
    const { data } = await supabase.rpc('chat_inbox', { p_admin_id: adminId })
    if (!data || data.error) return
    const map: Record<string, Thread> = {}
    ;(data.threads || []).forEach((t: Thread) => {
      map[t.student_id] = t
    })
    setThreads(map)
  }, [])

  const refreshStudents = useCallback(async () => {
    const { data } = await supabase
      .from('users')
      .select('id, display_name, group_name, last_seen_at')
      .eq('role', 'student')
    if (data) setStudents(data as StudentRow[])
  }, [])

  // ---------- เปิดห้องของนักเรียนคนหนึ่ง ----------
  const openChat = useCallback(
    async (studentId: string) => {
      if (!me?.id) return
      activeIdRef.current = studentId
      setActiveId(studentId)
      setMobileView('chat')
      setMessages([])
      setRoomKey(null)
      setStudentTyping(false)
      setShowPad(false)
      setShowProblem(false)

      const { data } = await supabase.rpc('chat_open', { p_user_id: me.id, p_student_id: studentId })
      if (activeIdRef.current !== studentId) return // เปลี่ยนไปเปิดคนอื่นแล้ว
      if (!data || data.error) {
        setNotice('เปิดห้องแชทไม่สำเร็จ')
        return
      }
      setRoomKey(data.room_key)
      setMessages(data.messages || [])
      await supabase.rpc('chat_mark_read', { p_user_id: me.id, p_student_id: studentId })
      refreshInbox(me.id)
    },
    [me?.id, refreshInbox]
  )

  // ---------- โหลดข้อมูลครั้งแรก + รองรับลิงก์ /admin/chat?student=ID (ปุ่ม "ทัก" จาก Dashboard) ----------
  useEffect(() => {
    if (!me?.id) return
    setNow(Date.now())
    refreshStudents()
    refreshInbox(me.id)
    const qs = new URLSearchParams(window.location.search)
    if (qs.get('filter') === 'sos') setFilter('sos')
    const sid = qs.get('student')
    if (sid) openChat(sid)
    const t = setInterval(() => {
      setNow(Date.now())
      refreshStudents()
      refreshInbox(me.id)
    }, 60_000)
    return () => clearInterval(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [me?.id])

  // ---------- ช่อง "เคาะ" จากเด็ก: มีข้อความใหม่ในห้องที่ยังไม่ได้เปิด ----------
  useEffect(() => {
    if (!me?.id) return
    const ch = supabase.channel(ADMIN_INBOX_TOPIC)
    ch.on('broadcast', { event: 'ping' }, ({ payload }: any) => {
      if (payload?.student_id !== activeIdRef.current) playDing()
      refreshInbox(me.id)
    }).subscribe()
    return () => {
      supabase.removeChannel(ch)
    }
  }, [me?.id, refreshInbox])

  // ---------- ช่องเรียลไทม์ของห้องที่เปิดอยู่ ----------
  useEffect(() => {
    if (!roomKey || !activeId || !me?.id) return
    const sid = activeId
    const ch = supabase.channel(roomTopic(roomKey))
    ch.on('broadcast', { event: 'msg' }, ({ payload }: any) => {
      setMessages((prev) => applyResolvedSos(mergeMessages(prev, [payload as ChatMsg]), payload?.resolved_sos_ids))
      if (payload?.sender_role === 'student') {
        setStudentTyping(false)
        playDing()
        supabase.rpc('chat_mark_read', { p_user_id: me.id, p_student_id: sid }).then(() => refreshInbox(me.id))
      }
    })
      .on('broadcast', { event: 'typing' }, ({ payload }: any) => {
        if (payload?.role !== 'student') return
        setStudentTyping(true)
        clearTimeout(typingTimer.current)
        typingTimer.current = setTimeout(() => setStudentTyping(false), 3000)
      })
      .subscribe()
    roomChRef.current = ch

    // สำรอง: ดึงห้องที่เปิดอยู่ใหม่ทุก 20 วินาที เผื่อ Realtime หลุด
    const poll = setInterval(async () => {
      if (document.visibilityState !== 'visible') return
      const { data } = await supabase.rpc('chat_open', { p_user_id: me.id, p_student_id: sid })
      if (activeIdRef.current === sid && data && !data.error) {
        setMessages((prev) => mergeMessages(prev, data.messages || []))
      }
    }, 20_000)

    return () => {
      roomChRef.current = null
      clearInterval(poll)
      clearTimeout(typingTimer.current)
      supabase.removeChannel(ch)
    }
  }, [roomKey, activeId, me?.id, refreshInbox])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length, studentTyping])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4000)
    return () => clearTimeout(t)
  }, [notice])

  // ---------- ส่งข้อความ ----------
  const send = async (raw: string) => {
    const body = raw.trim()
    if (!body || sending || !me || !activeId) return
    setSending(true)
    const { data, error } = await supabase.rpc('chat_send', { p_user_id: me.id, p_student_id: activeId, p_body: body })
    setSending(false)
    if (error || !data || data.error) {
      setNotice(chatErrorText(data?.error))
      return
    }
    setMessages((prev) => applyResolvedSos(mergeMessages(prev, [data.message]), data.resolved_sos_ids))
    if (raw === text) setText('')
    setShowPad(false)
    roomChRef.current?.send({
      type: 'broadcast',
      event: 'msg',
      payload: { ...data.message, resolved_sos_ids: data.resolved_sos_ids },
    })
    refreshInbox(me.id)
  }

  // ปิดเคส SOS เอง (ช่วยแล้วโดยไม่ได้พิมพ์ตอบ)
  const resolveSos = async (sosId: string) => {
    if (!me) return
    const { data, error } = await supabase.rpc('chat_resolve_sos', { p_admin_id: me.id, p_sos_id: sosId })
    if (error || !data || data.error) {
      setNotice('ปิดเคสไม่สำเร็จ ลองใหม่อีกครั้ง')
      return
    }
    setMessages((prev) => applyResolvedSos(prev, [sosId]))
    refreshInbox(me.id)
  }

  const onType = (v: string) => {
    setText(v)
    const t = Date.now()
    if (v && t - lastTypingSent.current > 2000) {
      lastTypingSent.current = t
      roomChRef.current?.send({ type: 'broadcast', event: 'typing', payload: { role: 'admin' } })
    }
  }

  // ---------- รายชื่อ: ยังไม่อ่านขึ้นก่อน → ออนไลน์ → คุยล่าสุด → ชื่อ ----------
  const rows = useMemo(() => {
    const onlineIds = new Set(presence.filter((u) => u.role === 'student').map((u) => u.id))
    const q = search.trim().toLowerCase()
    return students
      .map((s) => {
        const th = threads[s.id]
        const seen = s.last_seen_at ? new Date(s.last_seen_at).getTime() : 0
        const act = activity[s.id] || null
        return {
          ...s,
          sos: th?.sos_pending || 0,
          unread: s.id === activeId ? 0 : th?.unread_teacher || 0,
          preview: th?.last_message_preview || '',
          lastAt: th?.last_message_at || '',
          act,
          stuck: !!act && isStuck(act),
          online: onlineIds.has(s.id) || !!act || (!!now && !!seen && now - seen < ONLINE_WINDOW_MS),
        }
      })
      .filter((r) => (q ? (r.display_name || '').toLowerCase().includes(q) : true))
      .filter((r) =>
        filter === 'sos'
          ? r.sos > 0
          : filter === 'unread'
            ? r.unread > 0
            : filter === 'doing'
              ? !!r.act
              : filter === 'online'
                ? r.online
                : true
      )
      .sort(
        (a, b) =>
          Number(b.sos > 0) - Number(a.sos > 0) ||
          Number(b.unread > 0) - Number(a.unread > 0) ||
          Number(b.stuck) - Number(a.stuck) ||
          Number(b.online) - Number(a.online) ||
          b.lastAt.localeCompare(a.lastAt) ||
          (a.display_name || '').localeCompare(b.display_name || '', 'th')
      )
  }, [students, threads, activeId, search, filter, presence, now, activity])

  const totalUnread = useMemo(
    () => Object.values(threads).reduce((n, t) => n + (t.student_id === activeId ? 0 : t.unread_teacher || 0), 0),
    [threads, activeId]
  )
  const totalSos = useMemo(() => Object.values(threads).reduce((n, t) => n + (t.sos_pending || 0), 0), [threads])
  const doingCount = Object.keys(activity).length
  const stuckCount = Object.values(activity).filter(isStuck).length
  const onlineCount = presence.filter((u) => u.role === 'student').length
  const active = students.find((s) => s.id === activeId)
  const activeAct = activeId ? activity[activeId] || null : null
  const activeStuck = !!activeAct && isStuck(activeAct)

  // ทักเรื่องข้อที่เด็กกำลังทำ (เติมข้อความให้ในช่องพิมพ์ ครูกดส่งเอง)
  const nudge = () => {
    if (!activeAct) return
    setText(`ข้อ ${activeAct.problem_no} เป็นยังไงบ้าง ติดตรงไหนไหม? ครูช่วยได้นะ 😊`)
    inputRef.current?.focus()
  }
  const activeSeen = active?.last_seen_at ? new Date(active.last_seen_at).getTime() : 0
  const activeOnline =
    !!activeId && (presence.some((u) => u.id === activeId) || (!!now && !!activeSeen && now - activeSeen < ONLINE_WINDOW_MS))

  if (!me) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังเปิดห้องแชทครู...</div>
  }

  const chipClass = (on: boolean) =>
    `px-3 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
      on ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
    }`

  return (
    <div className="h-[100dvh] flex flex-col bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
      <ChatStyles />

      <header className="bg-white/90 backdrop-blur-md border-b border-indigo-100 px-4 py-3 shrink-0">
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-500 to-purple-600 text-white flex items-center justify-center text-lg shadow-md">
              💬
            </div>
            <div>
              <h1 className="font-extrabold text-gray-800 text-base">ห้องแชทครู</h1>
              <p className="text-xs font-bold text-emerald-600">
                🟢 นักเรียนออนไลน์ {onlineCount} คน
                {totalSos > 0 && <span className="ml-2 text-rose-600">🚨 SOS รอ {totalSos} เคส</span>}
                {stuckCount > 0 && <span className="ml-2 text-amber-600">😵 น่าจะติด {stuckCount} คน</span>}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex rounded-xl bg-gray-100 p-1">
              <button
                type="button"
                onClick={() => setMyStatus('online')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  myStatus === 'online' ? 'bg-emerald-500 text-white shadow' : 'text-gray-600'
                }`}
              >
                🟢 รับแชท
              </button>
              <button
                type="button"
                onClick={() => setMyStatus('busy')}
                className={`px-3 py-1.5 rounded-lg text-xs font-extrabold transition cursor-pointer ${
                  myStatus === 'busy' ? 'bg-amber-500 text-white shadow' : 'text-gray-600'
                }`}
              >
                🌙 พักก่อน
              </button>
            </div>
            <button
              onClick={() => router.push('/admin/kidchat')}
              className="px-3.5 py-2 bg-purple-50 hover:bg-purple-100 text-purple-700 text-xs font-extrabold rounded-xl transition cursor-pointer"
            >
              🛡️ แชทเพื่อน
            </button>
            <button
              onClick={() => router.push('/dashboard')}
              className="px-3.5 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer"
            >
              🏠 หน้าหลัก
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 min-h-0 max-w-6xl w-full mx-auto flex">
        {/* ซ้าย: รายชื่อนักเรียน */}
        <aside
          className={`${mobileView === 'chat' ? 'hidden md:flex' : 'flex'} w-full md:w-80 lg:w-96 shrink-0 flex-col border-r border-indigo-100 bg-white/70`}
        >
          <div className="p-3 space-y-2 border-b border-indigo-100">
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="🔎 ค้นหาชื่อนักเรียน"
              className="w-full h-10 px-4 rounded-xl border border-gray-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-400"
            />
            <div className="flex flex-wrap gap-2">
              <button type="button" className={chipClass(filter === 'all')} onClick={() => setFilter('all')}>
                ทั้งหมด
              </button>
              <button type="button" className={chipClass(filter === 'sos')} onClick={() => setFilter('sos')}>
                🚨 SOS{totalSos > 0 ? ` (${totalSos})` : ''}
              </button>
              <button type="button" className={chipClass(filter === 'unread')} onClick={() => setFilter('unread')}>
                💌 ยังไม่ตอบ{totalUnread > 0 ? ` (${totalUnread})` : ''}
              </button>
              <button type="button" className={chipClass(filter === 'doing')} onClick={() => setFilter('doing')}>
                ✏️ กำลังทำ{doingCount > 0 ? ` (${doingCount})` : ''}
              </button>
              <button type="button" className={chipClass(filter === 'online')} onClick={() => setFilter('online')}>
                🟢 ออนไลน์
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {rows.length === 0 ? (
              <p className="p-6 text-center text-xs font-bold text-gray-400">ไม่พบนักเรียนในหมวดนี้</p>
            ) : (
              rows.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => openChat(r.id)}
                  className={`w-full text-left px-4 py-3 flex items-center gap-3 border-b border-gray-100 transition cursor-pointer ${
                    r.id === activeId ? 'bg-indigo-50' : 'hover:bg-white'
                  }`}
                >
                  <div className="relative shrink-0">
                    <div className="w-11 h-11 rounded-full bg-gradient-to-br from-indigo-400 to-purple-500 text-white flex items-center justify-center font-black">
                      {(r.display_name || '?').trim().charAt(0)}
                    </div>
                    <span
                      className={`absolute bottom-0 right-0 w-3.5 h-3.5 rounded-full border-2 border-white ${
                        r.online ? 'bg-emerald-500' : 'bg-gray-300'
                      }`}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-black text-gray-800 truncate">{r.display_name}</p>
                      <span className="text-[10px] font-bold text-gray-400 shrink-0">{r.group_name || ''}</span>
                    </div>
                    {r.act && (
                      <p className={`text-[11px] truncate font-black ${r.stuck ? 'text-amber-600' : 'text-indigo-600'}`}>
                        {r.stuck ? '😵' : '✏️'} ข้อ {r.act.problem_no}/{r.act.problem_total}
                        {r.act.set_title ? ` • ${r.act.set_title}` : ''}
                        {r.stuck
                          ? ` • ${minutesText(r.act.seconds_on_problem)}${r.act.wrong_count > 0 ? ` ผิด ${r.act.wrong_count}` : ''}`
                          : ''}
                      </p>
                    )}
                    <p className={`text-xs truncate ${r.unread > 0 ? 'font-black text-gray-700' : 'font-semibold text-gray-400'}`}>
                      {r.preview || (r.online ? 'ออนไลน์อยู่ ทักได้เลย' : 'ยังไม่เคยคุยกัน')}
                    </p>
                  </div>
                  {r.sos > 0 && (
                    <span className="px-2 h-6 bg-rose-100 text-rose-700 border border-rose-300 text-[10px] font-black rounded-full flex items-center justify-center shrink-0 animate-pulse">
                      🚨 SOS
                    </span>
                  )}
                  {r.unread > 0 && (
                    <span className="min-w-6 h-6 px-1.5 bg-rose-500 text-white text-[11px] font-black rounded-full flex items-center justify-center shrink-0">
                      {r.unread}
                    </span>
                  )}
                </button>
              ))
            )}
          </div>
        </aside>

        {/* ขวา: ห้องแชท */}
        <section className={`${mobileView === 'list' ? 'hidden md:flex' : 'flex'} flex-1 min-w-0 flex-col`}>
          {!activeId || !active ? (
            <div className="flex-1 flex items-center justify-center p-8 text-center">
              <div className="space-y-2">
                <div className="text-5xl">👈</div>
                <p className="text-sm font-black text-gray-600">เลือกนักเรียนจากรายชื่อทางซ้าย</p>
                <p className="text-xs font-bold text-gray-400">คนที่มีจุดเขียวกำลังออนไลน์ ทักได้เลย</p>
              </div>
            </div>
          ) : (
            <>
              <div className="px-4 py-3 bg-white/80 border-b border-indigo-100 flex items-center gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setMobileView('list')}
                  className="md:hidden w-9 h-9 rounded-xl bg-gray-100 text-gray-600 font-black cursor-pointer"
                >
                  ◀
                </button>
                <div>
                  <h2 className="text-sm font-black text-gray-800">{active.display_name}</h2>
                  <p className={`text-[11px] font-bold ${activeOnline ? 'text-emerald-600' : 'text-gray-400'}`}>
                    {activeOnline ? '🟢 ออนไลน์อยู่' : '⚪ ไม่ได้ออนไลน์ (ข้อความจะรอไว้ให้)'} • {active.group_name || 'ทั่วไป'}
                  </p>
                </div>
              </div>

              {activeAct && (
                <div
                  className={`px-4 py-2.5 border-b shrink-0 ${
                    activeStuck ? 'bg-amber-50 border-amber-200' : 'bg-indigo-50/70 border-indigo-100'
                  }`}
                >
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs font-bold">
                    <span className={activeStuck ? 'text-amber-700' : 'text-indigo-700'}>
                      {activeStuck ? '😵 น่าจะติด' : '✏️ กำลังทำ'}: {activeAct.set_title || 'แบบฝึกหัด'} • ข้อ{' '}
                      {activeAct.problem_no}/{activeAct.problem_total}
                    </span>
                    <span className="text-gray-500">
                      อยู่ข้อนี้ {minutesText(activeAct.seconds_on_problem)} • ตอบผิด {activeAct.wrong_count} ครั้ง
                    </span>
                    <span className="ml-auto flex gap-2">
                      <button
                        type="button"
                        onClick={() => setShowProblem((v) => !v)}
                        className="px-3 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-extrabold text-gray-700 hover:bg-gray-50 cursor-pointer"
                      >
                        👁 {showProblem ? 'ซ่อนโจทย์' : 'ดูโจทย์'}
                      </button>
                      <button
                        type="button"
                        onClick={nudge}
                        className="px-3 py-1 rounded-full bg-indigo-600 text-[11px] font-extrabold text-white hover:bg-indigo-700 cursor-pointer"
                      >
                        👋 ทักเรื่องข้อนี้
                      </button>
                    </span>
                  </div>
                  {showProblem && (
                    <div className="mt-2 text-xs font-semibold text-gray-700 bg-white rounded-xl border border-indigo-100 p-3 break-words">
                      <MathText text={activeAct.question_text || 'ไม่พบข้อความโจทย์'} />
                    </div>
                  )}
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto px-4 py-5">
                <div className="space-y-3">
                  {messages.length === 0 && (
                    <p className="text-center text-xs font-bold text-gray-400 py-8">
                      ยังไม่เคยคุยกัน ลองทักทายน้องดูสิ 👋
                    </p>
                  )}
                  {messages.map((m) => (
                    <MessageBubble
                      key={m.id}
                      msg={m}
                      isMine={m.sender_role === 'admin'}
                      studentName={active.display_name}
                      onResolveSos={resolveSos}
                    />
                  ))}
                  {studentTyping && <TypingDots who={active.display_name} />}
                  <div ref={endRef} />
                </div>
              </div>

              <div className="bg-white/95 border-t border-indigo-100 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2 shrink-0">
                {notice && (
                  <div className="px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">
                    {notice}
                  </div>
                )}
                <div className="flex gap-2 overflow-x-auto pb-1">
                  {TEACHER_QUICK_REPLIES.map((q) => (
                    <button
                      key={q}
                      type="button"
                      onClick={() => send(q)}
                      disabled={sending}
                      className="whitespace-nowrap px-3.5 py-1.5 rounded-full bg-amber-50 hover:bg-amber-100 disabled:opacity-50 border border-amber-200 text-xs font-extrabold text-amber-800 transition cursor-pointer"
                    >
                      {q}
                    </button>
                  ))}
                </div>

                {showPad && <MathPad onInsert={(s) => { setText((t) => (t + s).slice(0, 500)); inputRef.current?.focus() }} />}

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
                    placeholder={`ตอบ ${active.display_name}...`}
                    className="flex-1 min-w-0 h-11 px-4 rounded-2xl border border-indigo-200 bg-white text-sm font-semibold outline-none focus:ring-2 focus:ring-indigo-400"
                  />
                  <button
                    type="button"
                    onClick={() => send(text)}
                    disabled={sending || !text.trim()}
                    className="h-11 px-5 shrink-0 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 disabled:opacity-40 text-white text-sm font-black shadow-md hover:scale-105 active:scale-95 transition cursor-pointer"
                  >
                    {sending ? '...' : 'ส่ง'}
                  </button>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  )
}
