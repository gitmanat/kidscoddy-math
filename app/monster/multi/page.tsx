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

const MAX_LEN = 12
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

function formatPolyTerm(raw: string | undefined) {
  if (!raw) return '+ ?'
  if (raw === '-') return '- ?'
  if (raw.startsWith('-')) return `- ${raw.slice(1)}`
  return `+ ${raw}`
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

function MiniRunner({ user, isMe, surging }: { user: any; isMe?: boolean; surging?: boolean }) {
  if (!user) return <div className="w-7 h-9 rounded-full bg-purple-200/70" />
  return (
    <div className="relative flex flex-col items-center pointer-events-none select-none">
      {surging && (
        <span className="absolute -left-3.5 bottom-2 text-xs leading-none" style={{ animation: 'mm-puff .5s ease-out infinite' }}>
          💨
        </span>
      )}
      <span
        className={`text-[8px] font-black px-1 rounded-full whitespace-nowrap leading-tight mb-0.5 max-w-[54px] truncate ${
          isMe ? 'bg-purple-600 text-white shadow' : 'bg-white/90 text-gray-700 border border-gray-200/70'
        }`}
      >
        {isMe ? '★ คุณ' : user.display_name}
      </span>
      <div
        className="[&>div]:!bg-transparent [&>div]:!border-0 [&>div]:!shadow-none [&>div]:!ring-0 overflow-visible scale-[0.52] origin-bottom -mb-4"
        style={{ animation: 'mm-stride .38s ease-in-out infinite' }}
      >
        <AvatarDisplay user={user} size="md" view="full" />
      </div>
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

  const [createStage, setCreateStage] = useState<number | ''>('')
  const [createMode, setCreateMode] = useState<'versus' | 'coop'>('versus')
  const [createPrivate, setCreatePrivate] = useState(false)
  const [codeInput, setCodeInput] = useState('')

  const [roomId, setRoomId] = useState('')
  const [state, setState] = useState<any>(null)
  const [roster, setRoster] = useState<Record<string, any>>({})
  const [nowSrv, setNowSrv] = useState(0)
  const [input, setInput] = useState('')
  const [myAns, setMyAns] = useState<{ idx: number; correct: boolean | null } | null>(null)
  const [sound, setSound] = useState(true)
  const [smoothPct, setSmoothPct] = useState<Record<string, number>>({})
  const [surgingIds, setSurgingIds] = useState<Record<string, boolean>>({})

  const offsetRef = useRef(0)
  const inflightRef = useRef(false)
  const rosterKeyRef = useRef('')
  const submittingRef = useRef(false)
  const audioRef = useRef<AudioContext | null>(null)
  const syncedUserRef = useRef(false)
  const lastIdxRef = useRef(0)
  const targetPctRef = useRef<Record<string, number>>({})
  const currentPctRef = useRef<Record<string, number>>({})
  const prevScoreRef = useRef<Record<string, number>>({})

  const [inviteOpen, setInviteOpen] = useState(false)
  const { invites, dismiss: dismissInvite } = useGameInvites(student, !!student && !roomId)

  useEffect(() => {
    if (!student || booting || roomId) return
    const code = new URLSearchParams(window.location.search).get('code')
    if (code && /^\d{5}$/.test(code)) {
      window.history.replaceState(null, '', window.location.pathname)
      joinByCode(code)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, booting])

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
        setError('โหลดข้อมูลไม่สำเร็จ (ผู้ดูแลต้องรัน monster_game_v2.sql ก่อน)')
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

  useEffect(() => {
    if (!student || roomId) return
    loadRooms()
    const id = setInterval(loadRooms, 3000)
    return () => clearInterval(id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [student, roomId])

  const resetRoomLocal = (msg = '') => {
    setRoomId('')
    setState(null)
    setRoster({})
    rosterKeyRef.current = ''
    syncedUserRef.current = false
    lastIdxRef.current = 0
    targetPctRef.current = {}
    currentPctRef.current = {}
    prevScoreRef.current = {}
    setSmoothPct({})
    setSurgingIds({})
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
    const poll = setInterval(fetchState, 900)
    const tick = setInterval(() => setNowSrv(Date.now() + offsetRef.current), 100)
    return () => {
      clearInterval(poll)
      clearInterval(tick)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roomId, student])

  // คำนวณระยะวิ่งของทุกคนให้เห็นความต่างและการแซงชัดเจน วิ่งต่อเนื่อง 60fps
  useEffect(() => {
    if (!state?.room || state.room.status !== 'playing') return
    const rm = state.room
    const pls: any[] = (state.players || []).filter((p: any) => !p.left)
    const totalQ = Math.max(1, Number(rm.total_questions || 10))
    const paceScale = Math.max(300, totalQ * 520)
    const coopBossPct = Math.min(82, Math.max(4, Math.round(((rm.hp_max - rm.hp_left) / Math.max(1, rm.hp_max)) * 82)))
    const newlySurging: Record<string, boolean> = {}

    pls.forEach((p, idx) => {
      const scoreVal = Number(p.score || 0)
      const correctVal = Number(p.correct || 0)
      const metric = rm.mode === 'coop' ? correctVal : scoreVal
      const prevMetric = prevScoreRef.current[p.user_id]
      if (prevMetric !== undefined && metric > prevMetric) {
        newlySurging[p.user_id] = true
      }
      prevScoreRef.current[p.user_id] = metric

      const versusPct = Math.min(
        82,
        Math.max(2, Math.round((scoreVal / paceScale) * 76 + (correctVal / totalQ) * 14))
      )
      const rawPct =
        rm.mode === 'coop'
          ? Math.min(82, Math.max(4, coopBossPct + ((idx % 2 === 0 ? 1 : -1) * Math.min(8, correctVal * 2))))
          : versusPct

      targetPctRef.current[p.user_id] = rawPct
      if (currentPctRef.current[p.user_id] === undefined) {
        currentPctRef.current[p.user_id] = rawPct
      }
    })

    if (Object.keys(newlySurging).length > 0) {
      setSurgingIds((prev) => ({ ...prev, ...newlySurging }))
      setTimeout(() => {
        setSurgingIds((prev) => {
          const next = { ...prev }
          Object.keys(newlySurging).forEach((k) => delete next[k])
          return next
        })
      }, 900)
    }
  }, [state])

  useEffect(() => {
    if (!roomId || state?.room?.status !== 'playing') return
    let rafId = 0
    let lastTs = performance.now()

    const step = (ts: number) => {
      const dt = Math.min(0.05, (ts - lastTs) / 1000)
      lastTs = ts
      let changed = false
      const nextMap: Record<string, number> = { ...currentPctRef.current }

      Object.keys(targetPctRef.current).forEach((uid) => {
        const cur = currentPctRef.current[uid] ?? 2
        const tgt = targetPctRef.current[uid] ?? 2
        const diff = tgt - cur
        if (Math.abs(diff) > 0.04) {
          const stepAmt = diff * Math.min(1, dt * 7.5)
          const updated = Math.min(84, Math.max(1, cur + stepAmt))
          currentPctRef.current[uid] = updated
          nextMap[uid] = updated
          changed = true
        } else if (cur !== tgt) {
          currentPctRef.current[uid] = tgt
          nextMap[uid] = tgt
          changed = true
        }
      })

      if (changed) setSmoothPct(nextMap)
      rafId = requestAnimationFrame(step)
    }

    rafId = requestAnimationFrame(step)
    return () => cancelAnimationFrame(rafId)
  }, [roomId, state?.room?.status])

  const curIdx = state?.room?.cur_index || 0
  useEffect(() => {
    if (curIdx !== lastIdxRef.current) {
      lastIdxRef.current = curIdx
      setInput('')
      setMyAns(null)
    }
  }, [curIdx])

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
  const isPoly = q?.input_type === 'poly_2'
  const isPrimeBool = q?.input_type === 'prime_bool'
  const allowNeg = Boolean(q?.allow_negative || isPoly)
  const isChoice = room?.stage?.input_mode === 'choice' && !isPrimeBool && !isPoly
  const players: any[] = state?.players || []
  const activePlayers = players.filter((p) => !p.left)
  const answeredCount = activePlayers.filter((p) => p.answered).length

  const submit = async (val: string) => {
    if (!student || !room || phase !== 'question' || answered || submittingRef.current) return
    submittingRef.current = true
    const idx = room.cur_index
    const clean = val.trim().replace(/\s+/g, ' ').replace(/\.$/, '')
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

  const toggleSignCurrentToken = () => {
    if (phase !== 'question' || answered || !allowNeg) return
    setInput((prev) => {
      const parts = prev.split(' ')
      const last = parts[parts.length - 1] ?? ''
      parts[parts.length - 1] = last.startsWith('-') ? last.slice(1) : '-' + last
      return parts.join(' ')
    })
  }

  const addSpaceToken = () => {
    if (phase !== 'question' || answered || !isPoly) return
    setInput((prev) => {
      const trimmed = prev.trim()
      if (!trimmed || trimmed === '-' || trimmed.split(/\s+/).length >= 2) return prev
      return trimmed + ' '
    })
  }

  const press = (k: string) => {
    if (phase !== 'question' || answered || isPrimeBool) return
    if (k === '.') {
      if (!q?.decimals) return
      const parts = input.split(' ')
      const last = parts[parts.length - 1] ?? ''
      if (last.includes('.')) return
      parts[parts.length - 1] = last === '' || last === '-' ? last + '0.' : last + '.'
      setInput(parts.join(' '))
    } else if (input.length < MAX_LEN) {
      setInput((prev) => {
        const parts = prev.split(' ')
        const last = parts[parts.length - 1] ?? ''
        if (last === '0') parts[parts.length - 1] = k
        else if (last === '-0') parts[parts.length - 1] = '-' + k
        else parts[parts.length - 1] = last + k
        return parts.join(' ')
      })
    }
  }
  const del = () => setInput((v) => v.slice(0, -1))
  const canSend = () => {
    const t = input.trim()
    if (!t || t === '-' || t === '0.' || t === '-0.') return false
    if (isPoly) {
      const p = t.split(/\s+/)
      return p.length === 2 && p[0] !== '-' && p[1] !== '-'
    }
    return true
  }
  const send = () => {
    if (canSend()) submit(input)
  }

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
      else if (e.key === '-') toggleSignCurrentToken()
      else if ((e.key === ' ' || e.key === 'Tab') && isPoly) {
        e.preventDefault()
        addSpaceToken()
      } else if (e.key === '.' || e.key === ',') press('.')
      else if (e.key === 'Backspace') del()
      else if (e.key === 'Enter') {
        e.preventDefault()
        send()
      } else if (e.key === 'Escape') setInput('')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, answered, input, q, isChoice, isPoly, isPrimeBool, allowNeg])

  const styles = (
    <style>{`
      @keyframes mm-pop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.05); } 100% { transform: scale(1); opacity: 1; } }
      @keyframes mm-stride { 0%,100% { transform: translateY(0px) rotate(3deg); } 50% { transform: translateY(-4px) rotate(6deg); } }
      @keyframes mm-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
      @keyframes mm-puff { 0% { transform: translateX(2px) scale(.8); opacity: .9; } 100% { transform: translateX(-8px) scale(1.2); opacity: 0; } }
    `}</style>
  )

  const me = players.find((p) => p.user_id === student?.id)
  const polyParts = input.split(' ')

  if (booting) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังเปิดสนามประลองหมู่...</p>
      </div>
    )
  }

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
          </div>

          <div className="bg-white/95 rounded-3xl border border-purple-100 p-5 space-y-3">
            <p className="text-sm font-black text-gray-800">👥 ผู้เล่นในห้อง ({players.length} คน)</p>
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3">
              {players.map((p) => (
                <div key={p.user_id} className="flex flex-col items-center gap-1 text-center">
                  <ZoomAvatar user={roster[p.user_id]} size="md" badge={p.user_id === room.host_id ? '👑' : undefined} caption={p.display_name} />
                  <p className="text-xs font-black text-gray-800 truncate max-w-full">{p.display_name}</p>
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
            {me && (
              <div className="rounded-2xl bg-amber-50 border border-amber-200 py-3">
                <p className="inline-flex items-center justify-center gap-2 text-xl font-black text-amber-700">
                  +{me.coins} <CoinIcon className="w-6 h-6 inline-block" />   +{me.xp} ✨ XP
                </p>
              </div>
            )}
          </div>

          <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-1.5">
            <p className="text-sm font-black text-gray-800">{isCoop ? '🤝 ใครช่วยสู้ไว้บ้าง (ตอบถูกกี่ข้อ)' : '📋 อันดับทั้งหมด'}</p>
            {(isCoop ? [...players].sort((a, b) => b.correct - a.correct) : ranked).map((p, i) => (
              <div key={p.user_id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${p.user_id === student?.id ? 'bg-purple-50 border-purple-300' : 'bg-gray-50 border-gray-100'}`}>
                <span className="w-7 text-center text-sm font-black text-gray-500">{isCoop ? (i < 3 && p.correct > 0 ? MEDALS[i] : i + 1) : MEDALS[(p.rank || 99) - 1] || p.rank}</span>
                <ZoomAvatar user={roster[p.user_id]} size="sm" caption={p.display_name} />
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-black text-gray-800 truncate">{p.display_name}</p>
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
                <p className="text-sm font-black text-amber-600">{isCoop ? `${p.correct} ข้อ` : `${p.score} แต้ม`}</p>
              </div>
            ))}
          </div>

          <RoomChat me={student} roomId={roomId} roomCode={room.code} phase="finished" />
          <div className="grid grid-cols-2 gap-2">
            <button type="button" onClick={() => resetRoomLocal()} className="py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-black text-sm cursor-pointer">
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

  const last = state.last_round
  const hpPct = room.hp_max > 0 ? Math.max(0, Math.round((room.hp_left / room.hp_max) * 100)) : 0
  const totalQ = Math.max(1, Number(room.total_questions || 10))
  const paceScale = Math.max(300, totalQ * 520)
  const coopBossPct = Math.min(82, Math.max(4, Math.round(((room.hp_max - room.hp_left) / Math.max(1, room.hp_max)) * 82)))
  const showReveal = phase === 'countdown' && last && last.idx === curIdx - 1
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-sky-200 via-indigo-100 to-emerald-100 flex flex-col select-none touch-manipulation">
      {styles}
      <RoomChat me={student} roomId={roomId} roomCode={room.code} phase="playing" />

      <div className="px-2.5 pt-1.5 flex items-center justify-between gap-2">
        <button type="button" onClick={leaveRoom} className="px-2.5 py-1 bg-white/85 hover:bg-white text-gray-600 text-[11px] font-extrabold rounded-xl cursor-pointer">
          ✕ ออก
        </button>
        <div className="text-center leading-tight">
          <p className="text-[11px] font-black text-gray-700">
            {isCoop ? '🤝 ช่วยกันสู้' : '⚔️ แข่งกัน'} • #{room.code}
          </p>
          {!isCoop && (
            <p className="text-[10px] font-bold text-gray-500">
              ข้อ {room.cur_index}/{room.total_questions}
            </p>
          )}
        </div>
        <button type="button" onClick={() => setSound((v) => !v)} className="w-7 h-7 rounded-full bg-white/85 text-xs cursor-pointer">
          {sound ? '🔊' : '🔇'}
        </button>
      </div>

      {/* สนามแข่งลู่วิ่งแบบกะทัดรัด วิ่งแซงต่อเนื่อง + ปีศาจรออยู่เส้นชัย */}
      <div className="relative mx-2.5 mt-1.5 rounded-2xl bg-gradient-to-b from-sky-100/95 to-emerald-200/95 border border-white shadow-inner px-2.5 pt-1.5 pb-1 overflow-visible">
        {isCoop ? (
          <>
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-black text-emerald-900 bg-white/80 px-1.5 py-0.5 rounded-full">🚩</span>
              <div className="flex-1 max-w-[220px]">
                <div className="h-2 rounded-full bg-white/80 overflow-hidden border border-rose-200">
                  <div className="h-full bg-gradient-to-r from-rose-500 to-red-500 transition-all duration-300" style={{ width: `${hpPct}%` }} />
                </div>
                <p className="text-[9px] font-black text-gray-600 text-center leading-tight mt-0.5">
                  HP {room.hp_left}/{room.hp_max} {room.team_combo >= 3 && <span className="text-orange-600">• 🔥x{room.team_combo}</span>}
                </p>
              </div>
              <div className="text-2xl leading-none" style={{ animation: 'mm-bob 2s ease-in-out infinite' }}>
                {room.stage.emoji}
              </div>
            </div>
            <div className="relative h-16 border-b-2 border-dashed border-emerald-600/40">
              {activePlayers.map((p, idx) => {
                const isMePlayer = p.user_id === student?.id
                const fallbackPct = Math.min(82, Math.max(4, coopBossPct + ((idx % 2 === 0 ? 1 : -1) * Math.min(8, p.correct * 2))))
                const pct = smoothPct[p.user_id] ?? fallbackPct
                return (
                  <div
                    key={p.user_id}
                    className="absolute bottom-0 will-change-transform"
                    style={{ left: `${pct}%`, zIndex: isMePlayer ? 25 : 10 + (p.correct || 0) }}
                  >
                    <MiniRunner user={roster[p.user_id]} isMe={isMePlayer} surging={Boolean(surgingIds[p.user_id])} />
                  </div>
                )
              })}
            </div>
          </>
        ) : (
          <>
            <div className="flex items-center justify-between text-[10px] font-black text-indigo-900 mb-0.5">
              <span>🚩 ออกตัว</span>
              <span className="truncate max-w-[170px]">🏁 {room.stage.name}</span>
            </div>
            <div className="relative h-16 border-b-2 border-dashed border-indigo-500/40">
              {/* ปีศาจรออยู่เส้นชัยฝั่งขวา */}
              <div
                className="absolute right-0.5 bottom-0 flex flex-col items-center pointer-events-none select-none z-10"
                title={room.stage.name}
              >
                <span className="text-[8px] font-black bg-rose-600/90 text-white px-1 rounded-full leading-tight mb-0.5">
                  เส้นชัย
                </span>
                <div className="text-2xl leading-none" style={{ animation: 'mm-bob 1.8s ease-in-out infinite' }}>
                  {room.stage.emoji}
                </div>
              </div>

              {activePlayers.map((p, idx) => {
                const isMePlayer = p.user_id === student?.id
                const fallbackPct = Math.min(
                  82,
                  Math.max(2, Math.round((Number(p.score || 0) / paceScale) * 76 + (Number(p.correct || 0) / totalQ) * 14))
                )
                const pct = smoothPct[p.user_id] ?? fallbackPct
                return (
                  <div
                    key={p.user_id}
                    className="absolute bottom-0 will-change-transform"
                    style={{ left: `${pct}%`, zIndex: isMePlayer ? 25 : 10 + idx }}
                  >
                    <MiniRunner user={roster[p.user_id]} isMe={isMePlayer} surging={Boolean(surgingIds[p.user_id])} />
                  </div>
                )
              })}
            </div>
          </>
        )}
      </div>

      <div className="mx-2.5 mt-1.5 h-2 rounded-full bg-white/80 overflow-hidden">
        <div
          className={`h-full transition-[width] duration-100 ${timePct < 25 ? 'bg-red-500' : 'bg-emerald-500'}`}
          style={{ width: phase === 'question' ? `${timePct}%` : phase === 'countdown' ? '100%' : '0%' }}
        />
      </div>

      <div className="mx-2.5 mt-1.5 rounded-2xl bg-white shadow-md border-2 border-purple-200 px-3 py-2.5 text-center min-h-[4.75rem] flex flex-col justify-center">
        {phase === 'countdown' && (
          <div className="space-y-1">
            {showReveal && (
              <div className="rounded-xl bg-indigo-50 border border-indigo-200 px-2.5 py-1 text-left" style={{ animation: 'mm-pop .3s ease-out' }}>
                <p className="text-[11px] font-black text-indigo-800">
                  ข้อ {last.idx}:{' '}
                  {(() => {
                    const ans = last.answer === 'YES' ? 'เป็นจำนวนเฉพาะ' : last.answer === 'NO' ? 'ไม่ใช่จำนวนเฉพาะ' : String(last.answer)
                    const t = String(last.text)
                    return t.includes('?') ? t.replace('?', ans) : `${t} → ${ans}`
                  })()}
                </p>
                {last.explain && <p className="text-[10px] font-bold text-amber-800">💡 {last.explain}</p>}
              </div>
            )}
            <p className="text-2xl font-black text-purple-700">{secsToStart > 0 ? secsToStart : 'ลุย!'}</p>
          </div>
        )}
        {phase === 'question' && q && <p className="text-xl sm:text-3xl font-black text-gray-800 tracking-wide break-words">{q.text}</p>}
        {phase === 'question' && !q && <p className="text-xs font-bold text-gray-400">⏳ กำลังโหลดโจทย์...</p>}
        {phase === 'closing' && <p className="text-xs font-black text-gray-500">⏳ กำลังสรุปผลข้อนี้...</p>}
        {answered && phase === 'question' && (
          <p className={`mt-1 text-xs font-black ${myCorrect === true ? 'text-emerald-600' : myCorrect === false ? 'text-rose-600' : 'text-gray-500'}`}>
            {myCorrect === true ? '✅ ถูกต้อง!' : myCorrect === false ? '❌ ยังไม่ถูก' : 'ส่งคำตอบแล้ว'} • ตอบแล้ว {answeredCount}/{activePlayers.length} คน
          </p>
        )}
      </div>

      <div className="mt-1.5 mx-2.5 pb-3 flex-1 flex flex-col justify-end gap-1.5 max-w-md w-full self-center">
        {phase === 'question' && !answered && (
          isPrimeBool ? (
            <div className="grid grid-cols-2 gap-2.5 pb-1">
              <button
                type="button"
                onClick={() => submit('YES')}
                className="py-5 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-600 active:scale-95 text-white text-lg font-black shadow-lg cursor-pointer"
              >
                ✅ เป็นจำนวนเฉพาะ
              </button>
              <button
                type="button"
                onClick={() => submit('NO')}
                className="py-5 rounded-2xl bg-gradient-to-br from-rose-500 to-pink-600 active:scale-95 text-white text-lg font-black shadow-lg cursor-pointer"
              >
                ❌ ไม่ใช่จำนวนเฉพาะ
              </button>
            </div>
          ) : isChoice ? (
            <div className="grid grid-cols-2 gap-2">
              {(q?.choices || []).map((c: string, i: number) => (
                <button
                  key={`${curIdx}-${i}`}
                  type="button"
                  onClick={() => submit(c)}
                  className="relative py-4 rounded-2xl bg-white border-2 border-indigo-200 hover:border-indigo-500 active:scale-95 text-xl font-black text-indigo-700 shadow-sm transition cursor-pointer"
                >
                  <span className="absolute left-2 top-1 text-[10px] font-black text-gray-300">{i + 1}</span>
                  {c}
                </button>
              ))}
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-white border-2 border-purple-300 px-3 py-1.5 text-center min-h-[2.75rem] flex items-center justify-center">
                {isPoly ? (
                  <div className="text-lg font-black text-purple-800 tracking-wide">
                    (x{' '}
                    <span className={`px-1.5 py-0.5 rounded-lg mx-0.5 ${polyParts[0]?.startsWith('-') ? 'bg-rose-100 text-rose-700' : 'bg-purple-100 text-purple-800'}`}>
                      {formatPolyTerm(polyParts[0])}
                    </span>
                    )(x{' '}
                    <span className={`px-1.5 py-0.5 rounded-lg mx-0.5 ${polyParts[1]?.startsWith('-') ? 'bg-rose-100 text-rose-700' : 'bg-indigo-100 text-indigo-800'}`}>
                      {formatPolyTerm(polyParts[1])}
                    </span>
                    )
                  </div>
                ) : (
                  <span className="text-2xl font-black text-purple-700 tracking-widest">{input || <span className="text-gray-300">?</span>}</span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {keys.map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => press(k)}
                    className="h-11 rounded-xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 text-xl font-black text-gray-800 shadow-xs transition cursor-pointer"
                  >
                    {k}
                  </button>
                ))}

                {allowNeg ? (
                  <button
                    type="button"
                    onClick={toggleSignCurrentToken}
                    className="h-11 rounded-xl bg-amber-100 border-2 border-amber-300 active:scale-95 text-base font-black text-amber-800 cursor-pointer"
                  >
                    +/-
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={del}
                    className="h-11 rounded-xl bg-rose-100 border-2 border-rose-200 active:scale-95 text-lg font-black text-rose-700 cursor-pointer"
                  >
                    ⌫
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => press('0')}
                  className="h-11 rounded-xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 text-xl font-black text-gray-800 shadow-xs transition cursor-pointer"
                >
                  0
                </button>

                {isPoly ? (
                  <button
                    type="button"
                    disabled={!input.trim() || input.trim().split(/\s+/).length >= 2}
                    onClick={addSpaceToken}
                    className="h-11 rounded-xl bg-indigo-100 border-2 border-indigo-300 active:scale-95 disabled:opacity-40 text-xs font-black text-indigo-800 cursor-pointer"
                  >
                    ␣ ถัดไป
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canSend()}
                    onClick={send}
                    className="h-11 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-base font-black shadow-sm transition cursor-pointer"
                  >
                    ✓ ส่ง
                  </button>
                )}

                {allowNeg && (
                  <button
                    type="button"
                    onClick={del}
                    className="h-10 rounded-xl bg-rose-100 border-2 border-rose-200 active:scale-95 text-base font-black text-rose-700 cursor-pointer"
                  >
                    ⌫ ลบ
                  </button>
                )}

                {isPoly && (
                  <button
                    type="button"
                    disabled={!canSend()}
                    onClick={send}
                    className={`${allowNeg ? 'col-span-2' : 'col-span-3'} h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-sm font-black shadow-sm transition cursor-pointer`}
                  >
                    ✓ ส่งคำตอบ
                  </button>
                )}

                {!isPoly && q?.decimals && (
                  <button
                    type="button"
                    onClick={() => press('.')}
                    className={`${allowNeg ? 'col-span-2' : 'col-span-3'} h-10 rounded-xl bg-sky-100 border-2 border-sky-200 active:scale-95 text-base font-black text-sky-700 cursor-pointer`}
                  >
                    . จุดทศนิยม
                  </button>
                )}
              </div>
            </>
          )
        )}
        {phase === 'question' && answered && (
          <p className="text-center text-xs font-bold text-gray-500 py-4">รอเพื่อนๆ ตอบให้ครบ หรือหมดเวลา แล้วจะเฉลยพร้อมกัน...</p>
        )}
        {error && <p className="text-center text-xs font-bold text-rose-600">{error}</p>}
      </div>
    </div>
  )
}