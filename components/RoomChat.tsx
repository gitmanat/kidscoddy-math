'use client'

import { useEffect, useRef, useState } from 'react'
import { supabase } from '@/lib/supabase'
import { isEmojiOnly, kidChatErrorText, useKidChatSettings, type KidChatMode, type RoomMsg } from '@/lib/kidchat'

// 💬 แชทในห้องเกมหลายคน
//  - lobby / finished : การ์ดแชทเต็ม (ข้อความสำเร็จรูป + อีโมจิ + ช่องพิมพ์ถ้าครูเปิดโหมด "พิมพ์ได้")
//  - playing          : ปุ่มลอย 💬 มุมขวาบน ใช้ได้เฉพาะข้อความสำเร็จรูป/อีโมจิ (กันพิมพ์บอกคำตอบกันในโหมดแข่ง)
//                       อีโมจิจากเพื่อนเด้งขึ้นกลางจอ 5 วินาทีให้เห็นบรรยากาศ
//  - ดึงข้อความทุก 2.5 วินาที (สอดคล้องกับหน้าเกมที่ดึงสถานะห้องทุก 1 วินาที)

export default function RoomChat({
  me,
  roomId,
  roomCode,
  phase,
}: {
  me: any
  roomId: string
  roomCode?: string
  phase: 'lobby' | 'playing' | 'finished'
}) {
  const { settings, error: settingsError, reload } = useKidChatSettings(me)
  const [messages, setMessages] = useState<RoomMsg[]>([])
  const [mode, setMode] = useState<KidChatMode | null>(null)
  const [muted, setMuted] = useState(false)
  const [closed, setClosed] = useState(false)
  const [open, setOpen] = useState(false)
  const [unread, setUnread] = useState(0)
  const [toasts, setToasts] = useState<RoomMsg[]>([])
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [notice, setNotice] = useState('')
  const [reportId, setReportId] = useState<string | null>(null)
  const [listError, setListError] = useState('') // อ่านแชทของห้องไม่ได้เพราะอะไร (ไว้บอกสาเหตุ)

  const compact = phase === 'playing'
  const isOpen = compact ? open : true

  const seenRef = useRef<Set<string> | null>(null)
  const failRef = useRef(0)
  const everOkRef = useRef(false)
  const openRef = useRef(isOpen)
  const phaseRef = useRef(phase)
  const listRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    phaseRef.current = phase
  }, [phase])

  useEffect(() => {
    openRef.current = isOpen
    if (isOpen) setUnread(0)
  }, [isOpen])

  // ---------- ดึงข้อความของห้อง ----------
  useEffect(() => {
    if (!me?.id || !roomId) return
    let cancelled = false
    seenRef.current = null
    failRef.current = 0
    everOkRef.current = false
    setClosed(false)
    setListError('')

    const load = async () => {
      if (document.visibilityState !== 'visible') return
      const { data, error } = await supabase.rpc('kidchat_room_list', { p_user_id: me.id, p_room_id: roomId })
      if (cancelled) return
      if (error || !data || data.error) {
        const code = String(error?.message || data?.error || 'no_response')

        // not_in_room หลังเกมจบถือเป็นสถานะปกติ
        // ไม่ต้องแจ้ง Error ใน Console
        if (
          data?.error === 'not_in_room' &&
          (everOkRef.current || phaseRef.current === 'finished')
        ) {
          failRef.current = 0
          setClosed(true)
          setListError('')
          return
        }

        // กรณีอื่นยังถือเป็นข้อผิดพลาดจริง
        console.error('[kidchat] kidchat_room_list ไม่สำเร็จ:', error
          ? {
              message: error.message,
              code: (error as any).code,
              details: (error as any).details,
              hint: (error as any).hint
            }
          : data
        )

        setListError(code)
        return
      }
      everOkRef.current = true
      failRef.current = 0
      setListError('')
      setClosed(false)
      const list: RoomMsg[] = data.messages || []
      setMode(data.mode)
      setMuted(!!data.muted)
      setMessages(list)

      if (seenRef.current === null) {
        seenRef.current = new Set(list.map((m) => m.id)) // ประวัติตอนเปิดครั้งแรกไม่นับเป็นข้อความใหม่
        return
      }
      const seen = seenRef.current
      const fresh = list.filter((m) => !seen.has(m.id) && m.sender_id !== me.id && !m.hidden)
      list.forEach((m) => seen.add(m.id))
      if (fresh.length === 0) return

      if (!openRef.current) setUnread((n) => n + fresh.length)
      if (phaseRef.current === 'playing' && !openRef.current) {
        setToasts((t) => [...t, ...fresh].slice(-3))
        fresh.forEach((m) => setTimeout(() => setToasts((t) => t.filter((x) => x.id !== m.id)), 5000))
      }
    }

    load()
    const t = setInterval(load, 2500)
    return () => {
      cancelled = true
      clearInterval(t)
    }
  }, [me?.id, roomId])

  useEffect(() => {
    if (listRef.current) listRef.current.scrollTop = listRef.current.scrollHeight
  }, [messages.length, isOpen])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(''), 4500)
    return () => clearTimeout(t)
  }, [notice])

  // ---------- ส่ง / รายงาน ----------
  const send = async (body: string, kind: 'quick' | 'text') => {
    const b = body.trim()
    if (!b || sending || !me) return
    setSending(true)
    const { data, error } = await supabase.rpc('kidchat_room_send', {
      p_user_id: me.id,
      p_room_id: roomId,
      p_body: b,
      p_kind: kind,
      p_room_code: roomCode || null,
    })
    setSending(false)
    if (error || !data || data.error) {
      setNotice(kidChatErrorText(data?.error))
      return
    }
    const msg: RoomMsg = data.message
    seenRef.current?.add(msg.id)
    setMessages((prev) => (prev.some((m) => m.id === msg.id) ? prev : [...prev, msg].slice(-30)))
    if (kind === 'text') setText('')
  }

  const report = async (id: string) => {
    setReportId(null)
    const { data, error } = await supabase.rpc('kidchat_report', { p_user_id: me.id, p_message_id: id })
    setNotice(!error && data?.ok ? 'ส่งให้ครูตรวจแล้ว ขอบคุณที่บอกนะ 💛' : kidChatErrorText(data?.error))
  }

  // ---------- สถานะที่ใช้แสดงผล ----------
  const effMode: KidChatMode | null = mode ?? settings?.mode ?? null
  if (compact && effMode === null) return null // ระหว่างเล่น ถ้ายังไม่พร้อมไม่ต้องรบกวนหน้าจอ
  if (effMode === 'off' && compact) return null

  // ยังโหลดตั้งค่าไม่ได้ → แสดงสถานะ/สาเหตุ แทนที่จะหายไปเฉยๆ
  if (effMode === null) {
    return (
      <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-2">
        <p className="text-sm font-black text-gray-800">💬 แชทในห้อง</p>
        {settingsError ? (
          <>
            <p className="text-xs font-bold text-amber-700">⚠️ แชทยังใช้งานไม่ได้ในตอนนี้ แจ้งครูให้ตรวจการติดตั้งนะ</p>
            <p className="text-[10px] font-mono text-gray-400 break-words">รายละเอียด: {settingsError}</p>
            <button
              type="button"
              onClick={reload}
              className="px-3 py-1.5 rounded-xl bg-purple-50 hover:bg-purple-100 border border-purple-200 text-[11px] font-extrabold text-purple-700 cursor-pointer"
            >
              🔄 ลองใหม่
            </button>
          </>
        ) : (
          <p className="text-xs font-bold text-gray-400">กำลังเปิดแชท...</p>
        )}
      </div>
    )
  }

  const phrases = settings?.phrases ?? []
  const emojis = settings?.emojis ?? []
  const canQuick = effMode !== 'off' && !muted && !closed
  const canType = effMode === 'free' && !compact && !muted && !closed

  // ---------- ส่วนประกอบย่อย ----------
  const renderMsg = (m: RoomMsg) => {
    const mine = m.sender_id === me.id
    if (m.hidden || m.body == null) {
      return (
        <p key={m.id} className="text-center text-[11px] font-bold italic text-gray-400">
          🙈 ข้อความนี้ถูกซ่อนโดยครู
        </p>
      )
    }
    const emojiOnly = isEmojiOnly(m.body)
    return (
      <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
        <div className={`max-w-[85%] flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
          {!mine && <span className="text-[10px] font-black text-purple-600 px-1">{m.sender_name}</span>}
          {emojiOnly ? (
            <span className="text-4xl leading-none py-1">{m.body}</span>
          ) : (
            <div
              className={`px-3 py-1.5 text-xs font-bold break-words rounded-2xl ${
                mine ? 'bg-gradient-to-br from-indigo-500 to-purple-600 text-white rounded-br-md' : 'bg-gray-100 text-gray-800 rounded-bl-md'
              }`}
            >
              {m.body}
            </div>
          )}
          {!mine &&
            (reportId === m.id ? (
              <span className="flex items-center gap-1.5 px-1 pt-0.5 text-[10px] font-bold text-gray-500">
                รายงานให้ครูดู?
                <button type="button" onClick={() => report(m.id)} className="text-rose-600 font-black cursor-pointer">
                  ใช่
                </button>
                <button type="button" onClick={() => setReportId(null)} className="text-gray-400 font-black cursor-pointer">
                  ไม่
                </button>
              </span>
            ) : (
              <button
                type="button"
                onClick={() => setReportId(m.id)}
                className="px-1 text-[10px] text-gray-300 hover:text-rose-500 cursor-pointer"
                aria-label="รายงานข้อความนี้"
              >
                🚩
              </button>
            ))}
        </div>
      </div>
    )
  }

  const messageList = (maxH: string) => (
    <div ref={listRef} className={`${maxH} overflow-y-auto space-y-1.5 pr-1`}>
      {messages.length === 0 ? (
        <p className="text-center text-xs font-bold text-gray-400 py-4">ยังไม่มีข้อความ ลองทักทายเพื่อนดูสิ 👋</p>
      ) : (
        messages.map(renderMsg)
      )}
    </div>
  )

  const controls = (
    <div className="space-y-2">
      {notice && (
        <div className="px-3 py-1.5 rounded-xl bg-rose-50 border border-rose-200 text-[11px] font-bold text-rose-700">{notice}</div>
      )}
      {muted && (
        <div className="px-3 py-2 rounded-xl bg-amber-50 border border-amber-200 text-[11px] font-bold text-amber-800">
          🌙 ครูพักแชทของหนูไว้ชั่วคราว ยังอ่านข้อความเพื่อนได้นะ
        </div>
      )}
      {closed && (
        <div className="px-3 py-2 rounded-xl bg-gray-50 border border-gray-200 text-[11px] font-bold text-gray-500">
          🔒 ห้องนี้ปิดแล้ว แชทหยุดแล้วนะ
        </div>
      )}
      {canQuick && (
        <>
          <div className="flex flex-wrap gap-1.5">
            {phrases.map((p) => (
              <button
                key={p}
                type="button"
                disabled={sending}
                onClick={() => send(p, 'quick')}
                className="px-3 py-1.5 rounded-full bg-purple-50 hover:bg-purple-100 disabled:opacity-50 border border-purple-200 text-[11px] font-extrabold text-purple-700 cursor-pointer"
              >
                {p}
              </button>
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {emojis.map((e) => (
              <button
                key={e}
                type="button"
                disabled={sending}
                onClick={() => send(e, 'quick')}
                className="w-10 h-10 rounded-xl bg-white hover:bg-amber-50 active:scale-90 border border-gray-200 text-2xl transition cursor-pointer"
              >
                {e}
              </button>
            ))}
          </div>
        </>
      )}
      {canType && (
        <div className="flex items-center gap-2">
          <input
            value={text}
            maxLength={120}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.nativeEvent.isComposing) send(text, 'text')
            }}
            placeholder="พิมพ์คุยกับเพื่อน..."
            className="flex-1 min-w-0 h-10 px-3 rounded-xl border border-purple-200 text-sm font-semibold outline-none focus:ring-2 focus:ring-purple-400"
          />
          <button
            type="button"
            onClick={() => send(text, 'text')}
            disabled={sending || !text.trim()}
            className="h-10 px-4 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:opacity-40 text-white text-xs font-black cursor-pointer"
          >
            ส่ง
          </button>
        </div>
      )}
    </div>
  )

  // ======================= ระหว่างเล่น: ปุ่มลอย + อีโมจิเด้งกลางจอ =======================
  if (compact) {
    return (
      <>
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-40 flex flex-col items-center gap-1.5 pointer-events-none">
          {toasts.map((m) => (
            <div
              key={m.id}
              className="px-4 py-1.5 rounded-full bg-white/95 shadow-lg border-2 border-purple-200 text-xs font-black text-gray-800 animate-bounce"
            >
              <span className="text-purple-600">{m.sender_name}</span> {m.body}
            </div>
          ))}
        </div>

        <div className="fixed top-14 right-2 z-30">
          <button
            type="button"
            onClick={() => setOpen((o) => !o)}
            className="relative w-11 h-11 rounded-full bg-white/90 shadow-lg border-2 border-purple-200 text-xl cursor-pointer"
            aria-label="แชทในห้อง"
          >
            💬
            {unread > 0 && (
              <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 bg-rose-500 text-white text-[10px] font-black rounded-full flex items-center justify-center">
                {unread}
              </span>
            )}
          </button>
        </div>

        {open && (
          <div className="fixed top-28 right-2 left-2 sm:left-auto sm:w-80 z-30 bg-white rounded-3xl shadow-2xl border border-purple-100 p-3 space-y-2">
            {messageList('max-h-36')}
            {controls}
            <p className="text-[10px] font-bold text-gray-400 text-center">ระหว่างแข่งใช้ได้เฉพาะข้อความสำเร็จรูปและอีโมจิ</p>
          </div>
        )}
      </>
    )
  }

  // ======================= ห้องรอ / ผลสรุป: การ์ดแชทเต็ม =======================
  return (
    <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <p className="text-sm font-black text-gray-800">💬 แชทในห้อง</p>
        {effMode !== 'off' && (
          <span className="text-[10px] font-extrabold px-2 py-0.5 rounded-full bg-purple-50 text-purple-600">
            {effMode === 'free' ? 'พิมพ์ได้' : 'ข้อความสำเร็จรูป'}
          </span>
        )}
      </div>
      {effMode === 'off' ? (
        <p className="text-xs font-bold text-gray-400 py-2">ตอนนี้ครูปิดแชทเพื่อนไว้ก่อนนะ</p>
      ) : (
        <>
          {listError && (
            <p className="text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2 break-words">
              ⚠️ เชื่อมห้องแชทไม่สำเร็จ ({listError}) แจ้งครูให้ตรวจการติดตั้งนะ
            </p>
          )}
          {messageList('max-h-56')}
          {controls}
          <p className="text-[10px] font-bold text-gray-400">ครูอ่านแชทในห้องได้ ถ้าเจอข้อความที่ไม่สุภาพ กด 🚩 บอกครูได้เลย</p>
        </>
      )}
    </div>
  )
}
