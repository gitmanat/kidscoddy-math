'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import RoomChat from '@/components/RoomChat'
import FriendInviteModal from '@/components/FriendInviteModal'
import GameInviteBanner from '@/components/GameInviteBanner'
import { useGameInvites } from '@/lib/kidchat'
import { CoinIcon } from '@/components/CoinIcon'

// =====================================================================
// 👥 ปราบอสูรเลขคณิต โหมดหลายคน
//   ⚔️ แข่งกัน   : ทุกคนตอบโจทย์ชุดเดียวกันพร้อมกัน ถูก+ไว = คะแนนมาก ใครรวมสูงสุดชนะ
//   🤝 ช่วยกันสู้ : สู้อสูรตัวเดียวกัน ทุกคำตอบที่ถูกคือการโจมตี เก็บไว้ว่าใครถูกกี่ข้อ รางวัลเท่ากันทุกคน
//   - เซิร์ฟเวอร์เป็นคนออกโจทย์ จับเวลา ตรวจคำตอบ และแจกรางวัล (หน้านี้ถามสถานะห้องทุก ~1 วินาที)
//   - ไม่จำกัดจำนวนคนต่อห้อง (เพดานปรับได้ในหน้าแอดมิน) เข้าด้วยรหัส 5 หลัก หรือเลือกจากห้องเปิด
// =====================================================================

const MAX_LEN = 10
const MEDALS = ['🥇', '🥈', '🥉']

const ERR: Record<string, string> = {
  mp_disabled: 'โหมดหลายคนปิดอยู่ชั่วคราว',
  room_not_found: 'ไม่พบห้องนี้ (รหัสผิด หรือห้องเริ่มเล่นไปแล้ว)',
  room_full: 'ห้องเต็มแล้ว',
  level_too_low: 'เลเวลยังไม่ถึงด่านนี้',
  stage_not_found: 'ไม่พบด่านนี้',
  need_2_players: 'ต้องมีผู้เล่นอย่างน้อย 2 คนถึงจะเริ่มได้',
  not_host: 'เฉพาะเจ้าของห้องเท่านั้น',
  user_not_found: 'ไม่พบบัญชีผู้ใช้ กรุณาเข้าสู่ระบบใหม่',
}

function ZoomAvatar({ user, size = 'sm', badge, caption }: { user: any; size?: 'xs' | 'sm' | 'md' | 'lg'; badge?: string; caption?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const above = r.bottom + 300 > window.innerHeight
    setPos({ x: Math.min(Math.max(r.left + r.width / 2, 90), window.innerWidth - 90), y: above ? r.top - 8 : r.bottom + 8, above })
  }
  if (!user) return <div className="w-12 h-12 rounded-2xl bg-gray-200 shrink-0" />
  return (
    <div className="relative shrink-0 cursor-zoom-in" onMouseEnter={(e) => show(e.currentTarget)} onMouseLeave={() => setPos(null)} onClick={(e) => (pos ? setPos(null) : show(e.currentTarget))}>
      <AvatarDisplay user={user} size={size} />
      {badge && <span className="absolute -top-2 -right-1.5 text-base leading-none drop-shadow">{badge}</span>}
      {pos && (
        <div
          className="fixed z-[100] pointer-events-none flex flex-col items-center gap-1 bg-white rounded-2xl shadow-2xl border-2 border-indigo-200 p-2.5"
          style={{ left: pos.x, top: pos.y, transform: pos.above ? 'translate(-50%, -100%)' : 'translateX(-50%)' }}
        >
          <AvatarDisplay user={user} size="lg" view="full" />
          <p className="text-xs font-black text-gray-800 max-w-[9rem] truncate">{user?.display_name}</p>
          {caption && <p className="text-[10px] font-bold text-purple-600 max-w-[9rem] truncate">{caption}</p>}
        </div>
      )}
    </div>
  )
}

export default function MonsterMultiPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [booting, setBooting] = useState(true)
  const [stages, setStages] = useState<any[]>([])
  const [userLevel, setUserLevel] = useState(1)
  const [rooms, setRooms] = useState<any[]>([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  // ---- สร้าง/เข้าห้อง ----
  const [createStage, setCreateStage] = useState<number | ''>('')
  const [createMode, setCreateMode] = useState<'versus' | 'coop'>('versus')
  const [createPrivate, setCreatePrivate] = useState(false)
  const [codeInput, setCodeInput] = useState('')

  // ---- ในห้อง ----
  const [roomId, setRoomId] = useState('')
  const [state, setState] = useState<any>(null)
  const [roster, setRoster] = useState<Record<string, any>>({})
  const [nowSrv, setNowSrv] = useState(0)
  const [input, setInput] = useState('')
  const [myAns, setMyAns] = useState<{ idx: number; correct: boolean | null } | null>(null)
  const [sound, setSound] = useState(true)

  const offsetRef = useRef(0)
  const inflightRef = useRef(false)
  const rosterKeyRef = useRef('')
  const submittingRef = useRef(false)
  const audioRef = useRef<AudioContext | null>(null)
  const syncedUserRef = useRef(false)
  const lastIdxRef = useRef(0)

  const [inviteOpen, setInviteOpen] = useState(false)
  // ดึงคำชวนจากเพื่อนเฉพาะตอนที่ยังไม่ได้อยู่ในห้อง
  const { invites, dismiss: dismissInvite } = useGameInvites(student, !!student && !roomId)

  // เข้าห้องอัตโนมัติเมื่อมาจากคำชวนที่ Dashboard (/monster/multi?code=12345)
  useEffect(() => {
    if (!student || booting || roomId) return
    const code = new URLSearchParams(window.location.search).get('code')
    if (code && /^\d{5}$/.test(code)) {
      window.history.replaceState(null, '', window.location.pathname)
      joinByCode(code)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, booting])

  // ---------- เสียง ----------
  const ensureAudio = () => {
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) audioRef.current = new AC()
    }
    audioRef.current?.resume?.()
  }
  const beep = (freq: number, len: number, type: OscillatorType = 'sine', vol = 0.06, delay = 0) => {
    const ctx = audioRef.current
    if (!sound || !ctx) return
    const t0 = ctx.currentTime + delay
    const osc = ctx.createOscillator()
    const gain = ctx.createGain()
    osc.type = type
    osc.frequency.value = freq
    gain.gain.setValueAtTime(vol, t0)
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + len)
    osc.connect(gain)
    gain.connect(ctx.destination)
    osc.start(t0)
    osc.stop(t0 + len + 0.02)
  }

  // ---------- เริ่มต้น ----------
  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    setStudent(u)
    ;(async () => {
      try {
        const [{ data: st }, { data: mine }] = await Promise.all([
          supabase.rpc('monster_list_stages', { p_user_id: u.id }),
          supabase.rpc('mp_my_room', { p_user_id: u.id }),
        ])
        if (st?.ok) {
          setStages(st.stages || [])
          setUserLevel(st.user?.level || 1)
          const first = (st.stages || []).find((s: any) => (st.user?.level || 1) >= s.min_player_level)
          if (first) setCreateStage(first.id)
        }
        if (mine?.room_id) setRoomId(mine.room_id)
      } catch (err) {
        console.error(err)
        setError('โหลดข้อมูลไม่สำเร็จ (ผู้ดูแลต้องรัน monster_game.sql ก่อน)')
      } finally {
        setBooting(false)
      }
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadRooms = async () => {
    if (!student) return
    try {
      const { data } = await supabase.rpc('mp_list_rooms', { p_user_id: student.id })
      if (data?.ok) setRooms(data.rooms || [])
    } catch {}
  }

  // รายการห้องเปิด: รีเฟรชทุก 3 วินาทีตอนอยู่หน้าแรก
  useEffect(() => {
    if (!student || roomId) return
    loadRooms()
    const id = setInterval(loadRooms, 3000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, roomId])

  // ---------- ซิงก์สถานะห้อง ----------
  const resetRoomLocal = (msg = '') => {
    setRoomId('')
    setState(null)
    setRoster({})
    rosterKeyRef.current = ''
    syncedUserRef.current = false
    lastIdxRef.current = 0
    setMyAns(null)
    setInput('')
    if (msg) setError(msg)
  }

  const fetchRoster = async (id: string) => {
    try {
      const { data } = await supabase.rpc('mp_room_roster', { p_room_id: id })
      if (Array.isArray(data)) setRoster(Object.fromEntries(data.map((r: any) => [r.user_id, r.user])))
    } catch {}
  }

  const fetchState = async () => {
    if (!student || !roomId || inflightRef.current) return
    inflightRef.current = true
    try {
      const t0 = Date.now()
      const { data, error: e } = await supabase.rpc('mp_state', { p_user_id: student.id, p_room_id: roomId })
      const t1 = Date.now()
      if (e) throw e
      if (!data?.ok) {
        resetRoomLocal('คุณไม่ได้อยู่ในห้องนี้แล้ว')
        return
      }
      offsetRef.current = Number(data.server_now_ms) - (t0 + t1) / 2
      if (data.room.status === 'cancelled') {
        resetRoomLocal('ห้องนี้ถูกยกเลิกแล้ว')
        return
      }
      setState(data)
      if (data.roster_key !== rosterKeyRef.current) {
        rosterKeyRef.current = data.roster_key
        fetchRoster(roomId)
      }
    } catch (err) {
      console.error('state error', err)
    } finally {
      inflightRef.current = false
    }
  }

  useEffect(() => {
    if (!roomId || !student) return
    fetchState()
    const poll = setInterval(fetchState, 1000)
    const tick = setInterval(() => setNowSrv(Date.now() + offsetRef.current), 100)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, student])

  // เริ่มข้อใหม่: ล้างช่องคำตอบ
  const curIdx = state?.room?.cur_index || 0
  useEffect(() => {
    if (curIdx !== lastIdxRef.current) {
      lastIdxRef.current = curIdx
      setInput('')
      setMyAns(null)
    }
  }, [curIdx])

  // จบเกม: อัปเดตเหรียญ/XP ในเครื่อง + เสียงฉลอง (ครั้งเดียว)
  useEffect(() => {
    if (state?.room?.status === 'finished' && state.me_user && !syncedUserRef.current) {
      syncedUserRef.current = true
      const updated = { ...student, ...state.me_user }
      setStudent(updated)
      localStorage.setItem('kidscoddy_user', JSON.stringify(updated))
      const win = state.room.mode === 'coop' ? state.room.win : true
      if (win) [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.07, i * 0.12))
      else beep(220, 0.5, 'triangle', 0.05)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.room?.status, state?.me_user])

  // ---------- การกระทำ ----------
  const createRoom = async () => {
    if (!student || createStage === '') return
    ensureAudio()
    setBusy(true)
    setError('')
    try {
      const { data, error: e } = await supabase.rpc('mp_create_room', { p_user_id: student.id, p_stage_id: createStage, p_mode: createMode, p_private: createPrivate })
      if (e) throw e
      if (!data?.ok) {
        setError(ERR[data?.error] || 'สร้างห้องไม่สำเร็จ')
        return
      }
      resetRoomLocal()
      setRoomId(data.room_id)
    } catch (err) {
      console.error(err)
      setError('สร้างห้องไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(false)
    }
  }

  const joinByCode = async (code: string) => {
    if (!student) return
    ensureAudio()
    setBusy(true)
    setError('')
    try {
      const { data, error: e } = await supabase.rpc('mp_join_room', { p_user_id: student.id, p_code: code })
      if (e) throw e
      if (!data?.ok) {
        setError(ERR[data?.error] || 'เข้าห้องไม่สำเร็จ')
        return
      }
      resetRoomLocal()
      setRoomId(data.room_id)
    } catch (err) {
      console.error(err)
      setError('เข้าห้องไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      setBusy(false)
    }
  }

  const leaveRoom = async () => {
    if (!student || !roomId) return
    const playing = state?.room?.status === 'playing'
    if (playing && !window.confirm('ออกจากเกมตอนนี้จะไม่ได้รางวัลนะ ออกเลยไหม?')) return
    try {
      await supabase.rpc('mp_leave_room', { p_user_id: student.id, p_room_id: roomId })
    } catch {}
    resetRoomLocal()
  }

  const startGame = async () => {
    if (!student || !roomId) return
    ensureAudio()
    setBusy(true)
    try {
      const { data } = await supabase.rpc('mp_start', { p_user_id: student.id, p_room_id: roomId })
      if (!data?.ok) setError(ERR[data?.error] || 'เริ่มเกมไม่สำเร็จ')
      else fetchState()
    } finally {
      setBusy(false)
    }
  }

  const kick = async (target: string) => {
    if (!student || !roomId) return
    await supabase.rpc('mp_kick', { p_user_id: student.id, p_room_id: roomId, p_target: target })
    fetchState()
  }

  const room = state?.room
  const q = state?.question
  const startMs: number | null = room?.q_start_ms ?? null
  const endMs: number | null = room?.q_end_ms ?? null
  const phase =
    room?.status === 'playing' && startMs && endMs && nowSrv
      ? nowSrv < startMs
        ? 'countdown'
        : nowSrv <= endMs
          ? 'question'
          : 'closing'
      : room?.status || 'lobby'
  const answered = !!state?.my || (myAns != null && myAns.idx === curIdx)
  const myCorrect = state?.my ? state.my.correct : myAns?.correct
  const secsToStart = startMs ? Math.max(0, Math.ceil((startMs - nowSrv) / 1000)) : 0
  const timeLeft = endMs ? Math.max(0, (endMs - nowSrv) / 1000) : 0
  const timePct = room?.seconds ? Math.min(100, (timeLeft / room.seconds) * 100) : 0
  const isChoice = room?.stage?.input_mode === 'choice'
  const players: any[] = state?.players || []
  const activePlayers = players.filter((p) => !p.left)
  const answeredCount = activePlayers.filter((p) => p.answered).length

  const submit = async (val: string) => {
    if (!student || !room || phase !== 'question' || answered || submittingRef.current) return
    submittingRef.current = true
    const idx = room.cur_index
    const clean = val.endsWith('.') ? val.slice(0, -1) : val
    try {
      const { data } = await supabase.rpc('mp_answer', { p_user_id: student.id, p_room_id: roomId, p_idx: idx, p_answer: clean })
      if (data?.ok) {
        setMyAns({ idx, correct: data.correct })
        if (data.correct) {
          beep(880, 0.1)
          beep(1175, 0.14, 'sine', 0.06, 0.09)
        } else beep(180, 0.28, 'sawtooth', 0.05)
        try {
          navigator.vibrate?.(data.correct ? 15 : 80)
        } catch {}
      } else if (data?.error === 'already_answered') {
        setMyAns({ idx, correct: null })
      }
      fetchState()
    } catch (err) {
      console.error(err)
    } finally {
      submittingRef.current = false
    }
  }

  const press = (k: string) => {
    if (phase !== 'question' || answered) return
    if (k === '.') {
      if (!q?.decimals || input.includes('.')) return
      setInput(input === '' ? '0.' : input + '.')
    } else if (input.length < MAX_LEN) {
      setInput(input === '0' ? k : input + k)
    }
  }
  const del = () => setInput((v) => v.slice(0, -1))
  const send = () => {
    if (input !== '' && input !== '0.') submit(input)
  }

  // คีย์บอร์ดบนคอม
  useEffect(() => {
    if (phase !== 'question' || answered) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (isChoice) {
        const i = Number(e.key)
        if (q?.choices && i >= 1 && i <= q.choices.length) submit(q.choices[i - 1])
        return
      }
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === '.' || e.key === ',') press('.')
      else if (e.key === 'Backspace') del()
      else if (e.key === 'Enter') {
        e.preventDefault()
        send()
      } else if (e.key === 'Escape') setInput('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, answered, input, q, isChoice])

  const styles = (
    <style>{`
      @keyframes mm-pop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.05); } 100% { transform: scale(1); opacity: 1; } }
      @keyframes mm-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
      @keyframes mm-shake { 0%,100% { transform: translateX(0) rotate(0); } 20% { transform: translateX(-10px) rotate(-6deg); } 40% { transform: translateX(10px) rotate(6deg); } 60% { transform: translateX(-6px); } 80% { transform: translateX(6px); } }
    `}</style>
  )

  const nameOf = (id: string) => players.find((p) => p.user_id === id)?.display_name || roster[id]?.display_name || 'ผู้เล่น'
  const me = players.find((p) => p.user_id === student?.id)

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังเปิดสนามประลองหมู่...</p>
      </div>
    )
  }

  // ======================= หน้าแรก: สร้าง/เข้าห้อง =======================
  if (!roomId) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 pb-10">
        {styles}
        <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-purple-100 px-4 py-3 sticky top-0 z-10">
          <div className="max-w-4xl mx-auto flex items-center justify-between">
            <button type="button" onClick={() => router.push('/monster')} className="text-sm font-bold text-purple-600 hover:underline cursor-pointer">
              ← กลับไปเกมเดี่ยว
            </button>
            <h1 className="font-extrabold text-gray-800 text-base">👥 เล่นกับเพื่อน</h1>
            <span className="w-16" />
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 mt-5 space-y-5">
          <GameInviteBanner
            invites={invites}
            busy={busy}
            onJoin={(code, id) => {
              dismissInvite(id)
              joinByCode(code)
            }}
            onDismiss={dismissInvite}
          />
          {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700">{error}</div>}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* สร้างห้อง */}
            <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-5 space-y-3">
              <h2 className="text-sm font-black text-gray-800">🏠 สร้างห้องใหม่</h2>

              <div className="grid grid-cols-1 gap-2">
                {(
                  [
                    ['versus', '⚔️ แข่งกัน', 'ทุกคนตอบโจทย์ชุดเดียวกัน ถูกและไวได้คะแนนมาก ใครรวมสูงสุดชนะ'],
                    ['coop', '🤝 ช่วยกันสู้', 'สู้อสูรตัวเดียวกันทั้งห้อง ทุกคำตอบที่ถูกคือการโจมตี ชนะแล้วได้รางวัลเท่ากัน'],
                  ] as ['versus' | 'coop', string, string][]
                ).map(([k, title, desc]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setCreateMode(k)}
                    className={`text-left rounded-2xl border-2 px-4 py-3 cursor-pointer transition ${createMode === k ? 'border-purple-500 bg-purple-50' : 'border-gray-200 bg-white hover:border-purple-300'}`}
                  >
                    <p className="text-sm font-black text-gray-800">{title}</p>
                    <p className="text-[11px] font-bold text-gray-500">{desc}</p>
                  </button>
                ))}
              </div>

              <label className="block space-y-1">
                <span className="text-xs font-extrabold text-gray-600">เลือกด่าน</span>
                <select
                  value={createStage}
                  onChange={(e) => setCreateStage(e.target.value === '' ? '' : Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl border border-gray-200 text-sm font-bold bg-white cursor-pointer"
                >
                  {stages.map((s) => (
                    <option key={s.id} value={s.id} disabled={userLevel < s.min_player_level}>
                      {s.emoji} {s.name} {userLevel < s.min_player_level ? `(🔒 Lv.${s.min_player_level})` : ''}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer">
                <input type="checkbox" checked={createPrivate} onChange={(e) => setCreatePrivate(e.target.checked)} className="w-4 h-4 accent-purple-600" />
                🔒 ห้องส่วนตัว (เข้าได้เฉพาะคนที่มีรหัส ไม่ขึ้นในรายการห้องเปิด)
              </label>

              <button
                type="button"
                onClick={createRoom}
                disabled={busy || createStage === ''}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:opacity-50 text-white font-black text-sm shadow-md cursor-pointer"
              >
                {busy ? 'กำลังสร้าง...' : '✨ สร้างห้อง'}
              </button>
            </div>

            {/* เข้าด้วยรหัส */}
            <div className="space-y-4">
              <div className="bg-white/95 rounded-3xl border-2 border-amber-200 p-5 space-y-3">
                <h2 className="text-sm font-black text-gray-800">🔑 เข้าห้องด้วยรหัส</h2>
                <div className="flex gap-2">
                  <input
                    value={codeInput}
                    onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, '').slice(0, 5))}
                    inputMode="numeric"
                    placeholder="รหัส 5 หลัก"
                    className="flex-1 min-w-0 px-4 py-3 rounded-2xl border-2 border-gray-200 text-xl font-black tracking-[0.3em] text-center outline-none focus:border-amber-400"
                  />
                  <button
                    type="button"
                    onClick={() => joinByCode(codeInput)}
                    disabled={busy || codeInput.length !== 5}
                    className="px-5 rounded-2xl bg-amber-500 hover:bg-amber-600 disabled:opacity-50 text-white font-black text-sm cursor-pointer"
                  >
                    เข้าห้อง
                  </button>
                </div>
              </div>

              <div className="bg-white/95 rounded-3xl border border-purple-100 p-5 space-y-3">
                <h2 className="text-sm font-black text-gray-800">🚪 ห้องที่เปิดอยู่ ({rooms.length})</h2>
                {rooms.length === 0 && <p className="text-xs font-bold text-gray-400">ยังไม่มีห้องเปิด สร้างห้องแล้วชวนเพื่อนได้เลย</p>}
                <div className="space-y-2 max-h-[40vh] overflow-y-auto pr-1">
                  {rooms.map((r) => (
                    <div key={r.id} className="flex items-center gap-3 rounded-2xl border border-gray-100 bg-gray-50 px-3 py-2">
                      <ZoomAvatar user={r.host} size="sm" caption={`เจ้าของห้อง ${r.host?.display_name || ''}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-gray-800 truncate">
                          {r.stage_emoji} {r.stage_name}
                        </p>
                        <p className="text-[11px] font-bold text-gray-500">
                          {r.mode === 'coop' ? '🤝 ช่วยกันสู้' : '⚔️ แข่งกัน'} • 👥 {r.players} คน • {r.host?.display_name}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => joinByCode(r.code)}
                        disabled={busy || userLevel < r.min_player_level}
                        className="px-3.5 py-2 rounded-xl bg-purple-600 hover:bg-purple-700 disabled:bg-gray-300 text-white text-xs font-black cursor-pointer"
                      >
                        {userLevel < r.min_player_level ? `🔒 Lv.${r.min_player_level}` : 'เข้าร่วม'}
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </main>
      </div>
    )
  }

  if (!state || !room) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังเข้าห้อง...</p>
      </div>
    )
  }

  const isHost = room.host_id === student?.id
  const isCoop = room.mode === 'coop'

  // ======================= ห้องรอ (Lobby) =======================
  if (room.status === 'lobby') {
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 pb-10">
        {styles}
        <main className="max-w-2xl mx-auto px-4 pt-6 space-y-4">
          {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700">{error}</div>}

          <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-6 text-center space-y-2">
            <p className="text-xs font-extrabold text-gray-500">รหัสห้อง (บอกเพื่อนที่อยากเล่นด้วย)</p>
            <p className="text-5xl font-black tracking-[0.25em] text-purple-700">{room.code}</p>
            <button
              type="button"
              onClick={() => navigator.clipboard?.writeText(room.code)}
              className="text-xs font-extrabold text-purple-600 hover:underline cursor-pointer"
            >
              📋 คัดลอกรหัส
            </button>
            <button
              type="button"
              onClick={() => setInviteOpen(true)}
              className="mt-1 px-5 py-2.5 rounded-2xl bg-gradient-to-r from-pink-500 to-purple-600 text-white text-sm font-black shadow-md hover:scale-105 active:scale-95 transition cursor-pointer"
            >
              📨 ชวนเพื่อน
            </button>
            <div className="flex flex-wrap justify-center gap-2 pt-1 text-[11px] font-extrabold">
              <span className="px-2.5 py-1 rounded-full bg-purple-100 text-purple-700">{isCoop ? '🤝 ช่วยกันสู้' : '⚔️ แข่งกัน'}</span>
              <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                {room.stage.emoji} {room.stage.name}
              </span>
              {room.is_private && <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">🔒 ห้องส่วนตัว</span>}
            </div>
            <p className="text-[11px] font-bold text-gray-500 pt-1">
              {isCoop
                ? 'ช่วยกันตอบ ทุกคำตอบที่ถูกคือการโจมตีอสูร อสูรยิ่งอึดเมื่อคนเยอะ ชนะแล้วทุกคนที่มีส่วนร่วมได้รางวัลเท่ากัน'
                : 'ทุกคนตอบโจทย์ชุดเดียวกันพร้อมกัน ตอบถูกและไวได้คะแนนมาก ใครคะแนนรวมสูงสุดได้รางวัลมากสุด'}
            </p>
            <p className="inline-flex items-center gap-1 text-xs font-black text-amber-700">
              รางวัลอ้างอิงของด่านนี้ +{room.stage.reward_coins} <CoinIcon className="w-4 h-4 inline-block" /> +{room.stage.reward_xp} ✨
            </p>
          </div>

          <div className="bg-white/95 rounded-3xl border border-purple-100 p-5 space-y-3">
            <p className="text-sm font-black text-gray-800">👥 ผู้เล่นในห้อง ({players.length} คน)</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {players.map((p) => (
                <div key={p.user_id} className="flex flex-col items-center gap-1 text-center">
                  <ZoomAvatar user={roster[p.user_id]} size="md" badge={p.user_id === room.host_id ? '👑' : undefined} caption={p.display_name} />
                  <p className="text-xs font-black text-gray-800 truncate max-w-full">
                    {p.display_name} {p.user_id === student?.id && <span className="text-[10px] text-purple-600">(คุณ)</span>}
                  </p>
                  {isHost && p.user_id !== student?.id && (
                    <button type="button" onClick={() => kick(p.user_id)} className="text-[10px] font-black text-rose-500 hover:underline cursor-pointer">
                      ✕ เชิญออก
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <RoomChat me={student} roomId={roomId} roomCode={room.code} phase="lobby" />

          <div className="grid grid-cols-1 gap-2">
            {isHost ? (
              <button
                type="button"
                onClick={startGame}
                disabled={busy || players.length < 2}
                className="py-3.5 rounded-2xl bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 disabled:opacity-50 text-white font-black text-base shadow-lg cursor-pointer"
              >
                {players.length < 2 ? '⏳ รอเพื่อนอย่างน้อย 1 คน...' : `🚀 เริ่มเกม (${players.length} คน)`}
              </button>
            ) : (
              <p className="text-center text-sm font-black text-gray-600 py-3">⏳ รอเจ้าของห้องกดเริ่มเกม...</p>
            )}
            <button type="button" onClick={leaveRoom} className="py-2.5 rounded-2xl bg-white hover:bg-gray-50 border border-gray-200 text-gray-600 font-extrabold text-xs cursor-pointer">
              {isHost ? '✕ ยกเลิกห้อง' : '← ออกจากห้อง'}
            </button>
          </div>
          {inviteOpen && (
            <FriendInviteModal
              me={student}
              code={room.code}
              mode={isCoop ? 'coop' : 'versus'}
              label={`${room.stage.emoji} ${room.stage.name}`}
              onClose={() => setInviteOpen(false)}
            />
          )}
        </main>
      </div>
    )
  }

  // ======================= ผลสรุป =======================
  if (room.status === 'finished') {
    const ranked = [...players].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999))
    const totalCorrect = Math.max(1, players.reduce((s, p) => s + p.correct, 0))
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 pb-10">
        {styles}
        <main className="max-w-2xl mx-auto px-4 pt-6 space-y-4">
          <div className="bg-white rounded-3xl shadow-2xl border-4 border-amber-300 p-6 text-center space-y-3" style={{ animation: 'mm-pop .5s ease-out' }}>
            <div className="text-6xl">{isCoop ? (room.win ? '🎉' : '💪') : '🏆'}</div>
            <h2 className="text-2xl font-black text-gray-800">
              {isCoop ? (room.win ? `ช่วยกันปราบ ${room.stage.name} สำเร็จ!` : 'ครั้งนี้อสูรแข็งแกร่งไป ลองใหม่ด้วยกันนะ!') : 'จบการแข่งขัน!'}
            </h2>
            {isCoop && room.win && room.perfect && <p className="text-sm font-black text-purple-700">💎 ทีมไร้ที่ติ ไม่เสียหัวใจเลย!</p>}
            {me && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 py-3 space-y-1">
                <p className="inline-flex items-center justify-center gap-2 text-xl font-black text-amber-700">
                  +{me.coins} <CoinIcon className="w-6 h-6 inline-block" /> &nbsp; +{me.xp} ✨ XP
                </p>
                {me.coins + me.xp === 0 && (
                  <p className="text-[11px] font-bold text-gray-500">รอบนี้ยังไม่ได้รางวัล (ต้องตอบถูกอย่างน้อย 1 ข้อ และมีผู้เล่นที่ร่วมเล่นจริงอย่างน้อย 2 คน)</p>
                )}
                {isCoop && me.coins + me.xp > 0 && <p className="text-[11px] font-bold text-gray-500">ทุกคนที่มีส่วนร่วมได้รางวัลเท่ากัน (ถ้าถึงเพดานเหรียญต่อวัน ส่วนที่เกินจะไม่ได้เพิ่ม)</p>}
              </div>
            )}
          </div>

          {!isCoop && ranked.length >= 1 && (
            <div className="grid grid-cols-3 gap-2 items-end">
              {[1, 0, 2].map((i) => {
                const p = ranked[i]
                if (!p) return <div key={i} />
                const pads = ['pt-2', 'pt-6', 'pt-10']
                return (
                  <div key={i} className={`flex flex-col items-center text-center rounded-3xl bg-gradient-to-b from-amber-50 to-white border-2 border-amber-200 pb-3 px-1 ${pads[i]}`}>
                    <span className="text-3xl leading-none mb-1">{MEDALS[i]}</span>
                    <ZoomAvatar user={roster[p.user_id]} size="md" caption={`${p.score} คะแนน`} />
                    <p className="mt-1.5 text-xs font-black text-gray-800 truncate max-w-full">{p.display_name}</p>
                    <p className="text-sm font-black text-amber-600">{p.score}</p>
                  </div>
                )
              })}
            </div>
          )}

          <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-1.5">
            <p className="text-sm font-black text-gray-800">{isCoop ? '🤝 ใครช่วยสู้ไว้บ้าง (ตอบถูกกี่ข้อ)' : '📋 อันดับทั้งหมด'}</p>
            {(isCoop ? [...players].sort((a, b) => b.correct - a.correct) : ranked).map((p, i) => (
              <div key={p.user_id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${p.user_id === student?.id ? 'bg-purple-50 border-purple-300' : 'bg-gray-50 border-gray-100'}`}>
                <span className="w-7 text-center text-sm font-black text-gray-500">{isCoop ? (i < 3 && p.correct > 0 ? MEDALS[i] : i + 1) : MEDALS[(p.rank || 99) - 1] || p.rank}</span>
                <ZoomAvatar user={roster[p.user_id]} size="sm" caption={p.display_name} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-gray-800 truncate">
                    {p.display_name} {p.user_id === student?.id && <span className="text-[10px] text-purple-600">(คุณ)</span>}
                    {p.left && <span className="text-[10px] text-gray-400"> (ออกกลางคัน)</span>}
                  </p>
                  {isCoop ? (
                    <div className="h-2 rounded-full bg-gray-200 overflow-hidden mt-1">
                      <div className="h-full bg-emerald-500" style={{ width: `${(p.correct / totalCorrect) * 100}%` }} />
                    </div>
                  ) : (
                    <p className="text-[11px] font-bold text-gray-500">
                      ถูก {p.correct} ข้อ • ผิด {p.wrong} ข้อ • เวลารวม {(Number(p.total_ms) / 1000).toFixed(1)} วิ
                    </p>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <p className="text-sm font-black text-amber-600">{isCoop ? `${p.correct} ข้อ` : `${p.score} แต้ม`}</p>
                  {p.coins + p.xp > 0 && (
                    <p className="inline-flex items-center gap-1 text-[10px] font-black text-gray-500">
                      +{p.coins} <CoinIcon className="w-3 h-3 inline-block" /> +{p.xp}✨
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
          <RoomChat me={student} roomId={roomId} roomCode={room.code} phase="finished" />
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => resetRoomLocal()}
              className="py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-black text-sm cursor-pointer"
            >
              🔁 เล่นห้องใหม่
            </button>
            <button type="button" onClick={() => router.push('/dashboard')} className="py-3 rounded-2xl bg-white border border-gray-200 text-gray-700 font-extrabold text-sm cursor-pointer">
              🏠 หน้าหลัก
            </button>
          </div>
        </main>
      </div>
    )
  }

  // ======================= กำลังเล่น =======================
  const last = state.last_round
  const hpPct = room.hp_max > 0 ? Math.max(0, Math.round((room.hp_left / room.hp_max) * 100)) : 0
  const sortedByScore = [...activePlayers].sort((a, b) => b.score - a.score)
  const showReveal = phase === 'countdown' && last && last.idx === curIdx - 1
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-indigo-200 via-purple-100 to-pink-100 flex flex-col select-none touch-manipulation">
      {styles}
      <RoomChat me={student} roomId={roomId} roomCode={room.code} phase="playing" />
      <div className="px-3 pt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={leaveRoom} className="px-3 py-1.5 bg-white/80 hover:bg-white text-gray-600 text-xs font-extrabold rounded-xl cursor-pointer">
          ✕ ออก
        </button>
        <div className="text-center">
          <p className="text-xs font-black text-gray-700">
            {isCoop ? '🤝 ช่วยกันสู้' : '⚔️ แข่งกัน'} • ห้อง {room.code}
          </p>
          {!isCoop && (
            <p className="text-[11px] font-bold text-gray-500">
              ข้อ {room.cur_index}/{room.total_questions}
            </p>
          )}
        </div>
        <button type="button" onClick={() => setSound((v) => !v)} className="w-8 h-8 rounded-full bg-white/80 text-sm cursor-pointer">
          {sound ? '🔊' : '🔇'}
        </button>
      </div>

      {/* โหมดช่วยกันสู้: อสูร + หัวใจทีม */}
      {isCoop && (
        <div className="mx-3 mt-3 rounded-3xl bg-white/60 border-2 border-white px-4 py-3">
          <div className="flex items-center gap-3">
            <div className="text-6xl leading-none" key={`m${last?.idx || 0}`} style={{ animation: last && last.damage > 0 && phase === 'countdown' ? 'mm-shake .45s' : 'mm-bob 2s ease-in-out infinite' }}>
              {room.stage.emoji}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-black text-gray-700 truncate">{room.stage.name}</p>
              <div className="mt-1 h-3.5 rounded-full bg-gray-200 overflow-hidden border border-white">
                <div className="h-full bg-gradient-to-r from-rose-500 to-red-500 transition-all duration-500" style={{ width: `${hpPct}%` }} />
              </div>
              <p className="text-[10px] font-black text-gray-500 mt-0.5">
                HP {room.hp_left}/{room.hp_max} {room.team_combo >= 3 && <span className="text-orange-600">• 🔥 คอมโบทีม x{room.team_combo} โจมตีแรง 2 เท่า!</span>}
              </p>
            </div>
            <div className="flex text-lg shrink-0">
              {Array.from({ length: room.lives_max }).map((_, i) => (
                <span key={i} className={i < room.lives_left ? '' : 'grayscale opacity-30'}>
                  ❤️
                </span>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ตารางคะแนน/ทีม: เลื่อนดูได้ไม่จำกัดคน */}
      <div className="mx-3 mt-3 flex items-center gap-3 overflow-x-auto pb-1 pt-3">
        {(isCoop ? activePlayers : sortedByScore).map((p, i) => (
          <div key={p.user_id} className={`flex flex-col items-center shrink-0 rounded-2xl px-2 py-1.5 ${p.user_id === student?.id ? 'bg-white ring-2 ring-purple-400' : 'bg-white/60'}`}>
            <ZoomAvatar user={roster[p.user_id]} size="xs" badge={!isCoop && i < 3 && p.score > 0 ? MEDALS[i] : p.answered && phase === 'question' ? '✅' : undefined} caption={p.display_name} />
            <p className="text-[10px] font-black text-gray-700 max-w-[3.5rem] truncate">{p.display_name}</p>
            <p className="text-[10px] font-black text-amber-600">{isCoop ? `ถูก ${p.correct}` : p.score}</p>
          </div>
        ))}
      </div>

      {/* หลอดเวลา */}
      <div className="mx-3 mt-2 h-2.5 rounded-full bg-white/70 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-100 ${timePct < 25 ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{ width: phase === 'question' ? `${timePct}%` : phase === 'countdown' ? '100%' : '0%' }}
        />
      </div>

      {/* โจทย์ / นับถอยหลัง / เฉลยข้อก่อน */}
      <div className="mx-3 mt-3 rounded-3xl bg-white shadow-lg border-2 border-purple-200 px-4 py-4 text-center min-h-[7rem] flex flex-col justify-center">
        {phase === 'countdown' && (
          <div className="space-y-2">
            {showReveal && (
              <div className="rounded-2xl bg-indigo-50 border border-indigo-200 px-3 py-2 text-left space-y-1.5" style={{ animation: 'mm-pop .3s ease-out' }}>
                <p className="text-xs font-black text-indigo-800">
                  ข้อ {last.idx}: {String(last.text).replace('?', last.answer)}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {last.results
                    .filter((r: any) => r.correct)
                    .map((r: any) => (
                      <span key={r.user_id} className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 text-[10px] font-black">
                        ✅ {nameOf(r.user_id)} {!isCoop && `+${r.points}`}
                      </span>
                    ))}
                  {last.results.filter((r: any) => r.correct).length === 0 && <span className="text-[11px] font-bold text-rose-600">ข้อนี้ไม่มีใครตอบถูก</span>}
                </div>
                {isCoop && <p className="text-[11px] font-black text-orange-600">⚔️ ทีมโจมตีอสูร -{last.damage}</p>}
              </div>
            )}
            <p className="text-4xl font-black text-purple-700">{secsToStart > 0 ? secsToStart : 'ลุย!'}</p>
            <p className="text-xs font-bold text-gray-500">{curIdx <= 1 ? 'เตรียมพร้อม! ทุกคนเริ่มพร้อมกัน' : 'ข้อต่อไปกำลังเริ่ม...'}</p>
          </div>
        )}
        {phase === 'question' && q && <p className="text-3xl sm:text-4xl font-black text-gray-800 tracking-wide break-words">{q.text}</p>}
        {phase === 'question' && !q && <p className="text-sm font-bold text-gray-400">⏳ กำลังโหลดโจทย์...</p>}
        {phase === 'closing' && <p className="text-sm font-black text-gray-500">⏳ กำลังสรุปผลข้อนี้...</p>}
        {answered && phase === 'question' && (
          <p className={`mt-2 text-sm font-black ${myCorrect === true ? 'text-emerald-600' : myCorrect === false ? 'text-rose-600' : 'text-gray-500'}`}>
            {myCorrect === true ? '✅ ถูกต้อง!' : myCorrect === false ? '❌ ยังไม่ถูก' : 'ส่งคำตอบแล้ว'} • ตอบแล้ว {answeredCount}/{activePlayers.length} คน
          </p>
        )}
      </div>

      {/* ส่วนตอบ */}
      <div className="mt-3 mx-3 pb-4 flex-1 flex flex-col justify-end gap-2.5 max-w-md w-full self-center">
        {phase === 'question' && !answered && (
          isChoice ? (
            <div className="grid grid-cols-2 gap-3">
              {(q?.choices || []).map((c: string, i: number) => (
                <button
                  key={`${curIdx}-${i}`}
                  type="button"
                  onClick={() => submit(c)}
                  className="relative py-5 rounded-2xl bg-white border-2 border-indigo-200 hover:border-indigo-500 active:scale-95 text-2xl font-black text-indigo-700 shadow-md transition cursor-pointer"
                >
                  <span className="absolute left-2.5 top-1.5 text-[10px] font-black text-gray-300">{i + 1}</span>
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="rounded-2xl bg-white border-2 border-purple-300 px-4 py-3 text-center min-h-[3.5rem]">
                <span className="text-3xl font-black text-purple-700 tracking-widest">{input || <span className="text-gray-300">?</span>}</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {keys.map((k) => (
                  <button key={k} type="button" onClick={() => press(k)} className="h-14 sm:h-16 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 text-2xl font-black text-gray-800 shadow-sm transition cursor-pointer">
                    {k}
                  </button>
                ))}
                <button type="button" onClick={del} className="h-14 sm:h-16 rounded-2xl bg-rose-100 border-2 border-rose-200 active:scale-95 text-xl font-black text-rose-700 cursor-pointer">
                  ⌫
                </button>
                <button type="button" onClick={() => press('0')} className="h-14 sm:h-16 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 text-2xl font-black text-gray-800 shadow-sm cursor-pointer">
                  0
                </button>
                <button
                  type="button"
                  disabled={input === '' || input === '0.'}
                  onClick={send}
                  className="h-14 sm:h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-lg font-black shadow-md cursor-pointer"
                >
                  ✓ ส่ง
                </button>
                {q?.decimals && (
                  <button type="button" onClick={() => press('.')} className="col-span-3 h-12 rounded-2xl bg-sky-100 border-2 border-sky-200 active:scale-95 text-2xl font-black text-sky-700 cursor-pointer">
                    . (จุดทศนิยม)
                  </button>
                )}
              </div>
            </>
          )
        )}
        {phase === 'question' && answered && (
          <p className="text-center text-sm font-bold text-gray-500 py-6">รอเพื่อนๆ ตอบให้ครบ หรือหมดเวลา แล้วจะเฉลยพร้อมกัน...</p>
        )}
        {error && <p className="text-center text-xs font-bold text-rose-600">{error}</p>}
      </div>
    </div>
  )
}
