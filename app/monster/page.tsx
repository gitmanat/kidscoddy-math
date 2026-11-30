'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import { CoinIcon } from '@/components/CoinIcon'

// =====================================================================
// 👹 ปราบอสูรเลขคณิต (ป.4-ป.6)
//   - โจทย์ออกและตรวจที่ฐานข้อมูล: หน้านี้ไม่เคยเห็นเฉลยก่อนส่งคำตอบ
//   - แป้นตัวเลขในเกม (ไม่เด้งคีย์บอร์ดมือถือ) + พิมพ์ด้วยคีย์บอร์ดบนคอมได้ทันที
//   - ด่านแบบเลือกตอบ: แตะตัวเลือก (หรือกดเลข 1-4 บนคอม)
//   - รางวัลคำนวณที่ฝั่งฐานข้อมูล มีเพดานเหรียญต่อวัน
// =====================================================================

const MAX_LEN = 10
const MEDALS = ['🥇', '🥈', '🥉']

// ฉายาในเกม: คำนวณจากสถิติ (ไม่ต้องเก็บในฐานข้อมูล)
type GameStats = { wins?: number; perfect?: number; best_combo?: number; cleared?: number }
const gameTitle = (st: GameStats | null | undefined, totalStages: number) => {
  const wins = st?.wins || 0
  if (totalStages > 0 && (st?.cleared || 0) >= totalStages) return '🌟 ผู้พิชิตทุกด่าน'
  if (wins >= 100) return '👑 ราชันย์นักล่าอสูร'
  if ((st?.best_combo || 0) >= 15) return '🔥 เทพคอมโบ'
  if ((st?.perfect || 0) >= 10) return '💎 จอมไร้ที่ติ'
  if (wins >= 50) return '🛡️ ผู้พิทักษ์'
  if (wins >= 10) return '⚔️ นักล่าอสูร'
  if (wins >= 1) return '🗡️ นักล่ามือใหม่'
  return '🌱 ผู้ท้าชิง'
}
const fmtMs = (ms: number | null | undefined) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)} วิ`)

const BOARD_TABS: { kind: 'power' | 'week' | 'combo'; label: string; unit: string; hint: string }[] = [
  { kind: 'power', label: '🏆 พลังรบรวม', unit: 'พลังรบ', hint: 'รวมคะแนนที่ดีที่สุดของแต่ละด่าน ยิ่งพิชิตหลายด่านและทำคะแนนสูง ยิ่งแรง' },
  { kind: 'week', label: '📅 สัปดาห์นี้', unit: 'ข้อที่ถูก', hint: 'ตอบถูกมากที่สุดในสัปดาห์นี้ (รีเซ็ตทุกวันจันทร์)' },
  { kind: 'combo', label: '🔥 คอมโบสูงสุด', unit: 'คอมโบ', hint: 'ตอบถูกติดต่อกันได้มากที่สุด' },
]

// ภาพตัวละครของเพื่อน: เอาเมาส์ชี้/แตะแล้วขยายเต็มตัวให้เห็นการแต่งตัว
function ZoomAvatar({ user, size = 'sm', medal, caption }: { user: any; size?: 'xs' | 'sm' | 'md' | 'lg'; medal?: string; caption?: string }) {
  const [pos, setPos] = useState<{ x: number; y: number; above: boolean } | null>(null)
  const show = (el: HTMLElement) => {
    const r = el.getBoundingClientRect()
    const above = r.bottom + 300 > window.innerHeight
    setPos({ x: Math.min(Math.max(r.left + r.width / 2, 90), window.innerWidth - 90), y: above ? r.top - 8 : r.bottom + 8, above })
  }
  return (
    <div
      className="relative shrink-0 cursor-zoom-in"
      onMouseEnter={(e) => show(e.currentTarget)}
      onMouseLeave={() => setPos(null)}
      onClick={(e) => (pos ? setPos(null) : show(e.currentTarget))}
    >
      <AvatarDisplay user={user} size={size} />
      {medal && <span className="absolute -top-2 -right-1.5 text-lg leading-none drop-shadow">{medal}</span>}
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

export default function MonsterPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'stages' | 'battle' | 'result'>('stages')
  const [listData, setListData] = useState<any>(null)
  const [error, setError] = useState('')
  const [sound, setSound] = useState(true)

  // ---- การต่อสู้ ----
  const [runId, setRunId] = useState('')
  const [stage, setStage] = useState<any>(null)
  const [hpLeft, setHpLeft] = useState(0)
  const [livesLeft, setLivesLeft] = useState(0)
  const [combo, setCombo] = useState(0)
  const [question, setQuestion] = useState<any>(null)
  const [input, setInput] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<any>(null)
  const [timeLeft, setTimeLeft] = useState(0)
  const [hitKey, setHitKey] = useState(0)
  const [summary, setSummary] = useState<any>(null)
  const [levelUp, setLevelUp] = useState(false)

  // ---- อันดับ / สถิติ / ผู้พิชิต ----
  const [tab, setTab] = useState<'play' | 'rank'>('play')
  const [boardKind, setBoardKind] = useState<'power' | 'week' | 'combo'>('power')
  const [board, setBoard] = useState<any>(null)
  const [boardLoading, setBoardLoading] = useState(false)
  const [tops, setTops] = useState<Record<string, any>>({})
  const [myStats, setMyStats] = useState<any>(null)
  const [stageBoard, setStageBoard] = useState<{ stage: any; data: any } | null>(null)

  const busyRef = useRef(false)
  const qStartRef = useRef(0)
  const secondsRef = useRef(0)
  const audioRef = useRef<AudioContext | null>(null)
  const submitRef = useRef<(a: string) => void>(() => {})
  const prevLevelRef = useRef(1)

  // ---------- โหลด ----------
  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    setStudent(u)
    loadStages(u.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadStages = async (userId: string) => {
    setLoading(true)
    setError('')
    try {
      const { data, error: e } = await supabase.rpc('monster_list_stages', { p_user_id: userId })
      if (e) throw e
      if (!data?.ok) throw new Error(data?.error || 'load_failed')
      setListData(data)
      prevLevelRef.current = data.user?.level || 1
      loadSocial(userId)
    } catch (err: any) {
      console.error(err)
      setError('โหลดด่านไม่สำเร็จ (ผู้ดูแลต้องรัน monster_game.sql ก่อน)')
    } finally {
      setLoading(false)
    }
  }

  const loadSocial = async (userId: string) => {
    try {
      const [{ data: t }, { data: m }] = await Promise.all([
        supabase.rpc('monster_stage_tops', { p_stage_id: null, p_top: 5 }),
        supabase.rpc('monster_my_stats', { p_user_id: userId }),
      ])
      setTops(t || {})
      if (m?.ok) setMyStats(m)
    } catch (err) {
      console.error('social load error', err)
    }
  }

  const loadBoard = async (kind: 'power' | 'week' | 'combo', userId?: string) => {
    const uid = userId || student?.id
    if (!uid) return
    setBoardLoading(true)
    try {
      const { data } = await supabase.rpc('monster_board', { p_user_id: uid, p_kind: kind, p_limit: 20 })
      if (data?.ok) setBoard(data)
    } catch (err) {
      console.error('board load error', err)
    } finally {
      setBoardLoading(false)
    }
  }

  const openStageBoard = async (st: any) => {
    setStageBoard({ stage: st, data: null })
    try {
      const { data } = await supabase.rpc('monster_stage_tops', { p_stage_id: st.id, p_top: 20 })
      setStageBoard({ stage: st, data: data?.[String(st.id)] || { total: 0, top: [] } })
    } catch {
      setStageBoard({ stage: st, data: { total: 0, top: [] } })
    }
  }

  // ---------- เสียง / สั่น ----------
  const ensureAudio = () => {
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) audioRef.current = new AC()
    }
    audioRef.current?.resume?.()
  }
  const beep = (freq: number, len: number, type: OscillatorType = 'sine', vol = 0.06, delay = 0) => {
    if (!sound) return
    const ctx = audioRef.current
    if (!ctx) return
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
  const vibrate = (ms: number) => {
    try {
      navigator.vibrate?.(ms)
    } catch {}
  }

  // ---------- เริ่มด่าน ----------
  const startStage = async (st: any) => {
    if (!student) return
    ensureAudio()
    setError('')
    setBusy(true)
    busyRef.current = true
    try {
      const { data, error: e } = await supabase.rpc('monster_start_run', { p_user_id: student.id, p_stage_id: st.id })
      if (e) throw e
      if (!data?.ok) {
        setError(data?.error === 'level_too_low' ? `ต้องถึงเลเวล ${data.need} ก่อนนะ` : 'เริ่มด่านไม่สำเร็จ ลองใหม่อีกครั้ง')
        return
      }
      setRunId(data.run_id)
      setStage(data.stage)
      setHpLeft(data.hp_left)
      setLivesLeft(data.lives_left)
      setCombo(0)
      setFeedback(null)
      setSummary(null)
      setLevelUp(false)
      setInput('')
      secondsRef.current = data.stage.seconds
      qStartRef.current = performance.now()
      setTimeLeft(data.stage.seconds)
      setQuestion(data.question)
      setView('battle')
    } catch (err) {
      console.error(err)
      setError('เริ่มด่านไม่สำเร็จ ลองใหม่อีกครั้ง')
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  // ---------- ส่งคำตอบ ----------
  const submit = async (answer: string) => {
    if (busyRef.current || !question || !student || !runId) return
    busyRef.current = true
    setBusy(true)
    const clean = answer.endsWith('.') ? answer.slice(0, -1) : answer
    try {
      const { data, error: e } = await supabase.rpc('monster_answer', { p_user_id: student.id, p_run_id: runId, p_answer: clean })
      if (e) throw e
      if (!data?.ok) {
        setError('เกมนี้จบไปแล้ว กลับไปเลือกด่านใหม่ได้เลย')
        setView('stages')
        loadStages(student.id)
        return
      }

      setHpLeft(data.hp_left)
      setLivesLeft(data.lives_left)
      setCombo(data.combo)
      setFeedback({
        correct: data.correct,
        correctAnswer: data.correct_answer,
        damage: data.damage,
        timeout: !data.correct && clean === '',
        crit: data.correct && data.damage >= 2,
      })
      setHitKey((k) => k + 1)
      if (data.correct) {
        beep(880, 0.1)
        beep(1175, 0.14, 'sine', 0.06, 0.09)
        vibrate(15)
      } else {
        beep(180, 0.28, 'sawtooth', 0.05)
        vibrate(90)
      }

      const wait = data.correct ? 900 : 1700
      setTimeout(() => {
        setFeedback(null)
        setInput('')
        if (data.status === 'active' && data.question) {
          qStartRef.current = performance.now()
          setTimeLeft(secondsRef.current)
          setQuestion(data.question)
          busyRef.current = false
          setBusy(false)
        } else {
          finishRun(data.summary)
        }
      }, wait)
    } catch (err) {
      console.error(err)
      setError('ส่งคำตอบไม่สำเร็จ ตรวจอินเทอร์เน็ตแล้วลองใหม่')
      busyRef.current = false
      setBusy(false)
    }
  }
  submitRef.current = submit

  const finishRun = (sum: any) => {
    setSummary(sum)
    if (sum?.user) {
      const updated = { ...student, coins: sum.user.coins, xp: sum.user.xp, level: sum.user.level }
      setStudent(updated)
      localStorage.setItem('kidscoddy_user', JSON.stringify(updated))
      setLevelUp(sum.user.level > prevLevelRef.current)
      prevLevelRef.current = sum.user.level
    }
    if (sum?.won) [523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.07, i * 0.12))
    else beep(220, 0.5, 'triangle', 0.05)
    busyRef.current = false
    setBusy(false)
    setView('result')
  }

  const leaveBattle = async () => {
    if (!window.confirm('ออกจากด่านตอนนี้จะไม่ได้รางวัลนะ ออกเลยไหม?')) return
    if (runId && student) supabase.rpc('monster_abandon', { p_user_id: student.id, p_run_id: runId }).then(() => {}, () => {})
    setView('stages')
    setQuestion(null)
    busyRef.current = false
    setBusy(false)
    loadStages(student.id)
  }

  // ---------- นับเวลา ----------
  useEffect(() => {
    if (view !== 'battle' || !question || busy) return
    const id = setInterval(() => {
      const left = Math.max(0, secondsRef.current - (performance.now() - qStartRef.current) / 1000)
      setTimeLeft(left)
      if (left <= 0) {
        clearInterval(id)
        submitRef.current('')
      }
    }, 100)
    return () => clearInterval(id)
  }, [view, question, busy])

  // ---------- แป้นตัวเลข / คีย์บอร์ด ----------
  const press = (k: string) => {
    if (busy || !question) return
    if (k === '.') {
      if (!question.decimals || input.includes('.')) return
      setInput(input === '' ? '0.' : input + '.')
    } else if (input.length < MAX_LEN) {
      setInput(input === '0' ? k : input + k)
    }
    vibrate(8)
  }
  const del = () => setInput((v) => v.slice(0, -1))
  const send = () => {
    if (input !== '' && input !== '0.') submit(input)
  }

  useEffect(() => {
    if (view !== 'battle' || !question || busy) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (stage?.input_mode === 'choice') {
        const i = Number(e.key)
        if (i >= 1 && question.choices && i <= question.choices.length) submit(question.choices[i - 1])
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
  }, [view, question, busy, input, stage])

  // ================= หน้าจอ =================
  const styles = (
    <style>{`
      @keyframes mon-shake { 0%,100% { transform: translateX(0) rotate(0); } 20% { transform: translateX(-10px) rotate(-6deg); } 40% { transform: translateX(10px) rotate(6deg); } 60% { transform: translateX(-6px); } 80% { transform: translateX(6px); } }
      @keyframes mon-float { 0% { transform: translateY(0) scale(.7); opacity: 0; } 20% { opacity: 1; transform: translateY(-10px) scale(1.15); } 100% { transform: translateY(-60px) scale(1); opacity: 0; } }
      @keyframes mon-flash { 0% { opacity: .55; } 100% { opacity: 0; } }
      @keyframes mon-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
      @keyframes mon-pop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.05); } 100% { transform: scale(1); opacity: 1; } }
    `}</style>
  )

  if (loading && view === 'stages') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังเปิดสนามประลอง...</p>
      </div>
    )
  }

  // ---------- เลือกด่าน ----------
  if (view === 'stages') {
    const daily = listData?.daily
    const capPct = daily && daily.coin_cap > 0 ? Math.min(100, Math.round((daily.coins_today / daily.coin_cap) * 100)) : 100
    return (
      <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 pb-10">
        {styles}
        <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-purple-100 px-4 py-3 sticky top-0 z-10">
          <div className="max-w-4xl mx-auto flex items-center justify-between gap-3">
            <button type="button" onClick={() => router.push('/dashboard')} className="text-sm font-bold text-purple-600 hover:underline cursor-pointer">
              ← กลับหน้าหลัก
            </button>
            <h1 className="font-extrabold text-gray-800 text-base">👹 ปราบอสูรเลขคณิต</h1>
            <span className="inline-flex items-center gap-1 text-xs px-3 py-1 bg-amber-100 text-amber-800 font-black rounded-full"><CoinIcon className="w-4 h-4 inline-block align-text-bottom" /> {listData?.user?.coins ?? student?.coins ?? 0}</span>
          </div>
        </header>

        <main className="max-w-4xl mx-auto px-4 mt-5 space-y-4">
          {error && <div className="p-3 bg-rose-50 border border-rose-200 rounded-2xl text-xs font-bold text-rose-700">{error}</div>}

          {/* โหมดหลายคน */}
          <div
            onClick={() => router.push('/monster/multi')}
            className="rounded-3xl bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 p-4 text-white shadow-lg cursor-pointer hover:scale-[1.01] transition flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="text-3xl shrink-0">👥</div>
              <div className="min-w-0">
                <p className="text-sm font-black">เล่นกับเพื่อน!</p>
                <p className="text-[11px] font-bold text-purple-100">⚔️ แข่งกัน โจทย์ชุดเดียวกันพร้อมกัน • 🤝 ช่วยกันสู้ อสูรตัวเดียว รางวัลเท่ากันทุกคน</p>
              </div>
            </div>
            <span className="px-4 py-2 rounded-2xl bg-white text-purple-700 text-xs font-black shrink-0">เข้าห้อง →</span>
          </div>

          {/* สถิติของฉัน */}
          {student && (
            <div className="bg-white/95 rounded-3xl border-2 border-purple-200 p-4 flex items-center gap-4">
              <ZoomAvatar user={student} size="md" caption={gameTitle(myStats, myStats?.total_stages || 0)} />
              <div className="min-w-0 flex-1 space-y-1.5">
                <p className="text-sm font-black text-gray-800 truncate">{student.display_name}</p>
                <p className="text-xs font-black text-purple-700">{gameTitle(myStats, myStats?.total_stages || 0)}</p>
                <div className="grid grid-cols-4 gap-1.5 text-center">
                  {[
                    ['พลังรบ', myStats?.power ?? 0],
                    ['อันดับ', myStats?.power_rank ? `#${myStats.power_rank}` : '-'],
                    ['ชนะ', myStats?.wins ?? 0],
                    ['แม่นยำ', myStats?.accuracy != null ? `${myStats.accuracy}%` : '-'],
                  ].map(([l, v]) => (
                    <div key={l as string} className="rounded-xl bg-purple-50 py-1.5">
                      <p className="text-sm font-black text-purple-700">{v as any}</p>
                      <p className="text-[9px] font-bold text-gray-500">{l}</p>
                    </div>
                  ))}
                </div>
                <p className="text-[10px] font-bold text-gray-400">
                  ไม่พลาดเลย {myStats?.perfect ?? 0} ครั้ง • คอมโบสูงสุด x{myStats?.best_combo ?? 0} • พิชิตแล้ว {myStats?.cleared ?? 0}/{myStats?.total_stages ?? 0} ด่าน
                </p>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            {(
              [
                ['play', '⚔️ เลือกด่าน'],
                ['rank', '🏅 อันดับและผู้พิชิต'],
              ] as ['play' | 'rank', string][]
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => {
                  setTab(k)
                  if (k === 'rank') loadBoard(boardKind)
                }}
                className={`py-2.5 rounded-2xl text-sm font-black border-2 transition cursor-pointer ${
                  tab === k ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-700 border-gray-200 hover:border-purple-300'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {tab === 'rank' ? (
            <div className="space-y-4">
              <div className="flex flex-wrap gap-2">
                {BOARD_TABS.map((b) => (
                  <button
                    key={b.kind}
                    type="button"
                    onClick={() => {
                      setBoardKind(b.kind)
                      loadBoard(b.kind)
                    }}
                    className={`px-3.5 py-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition ${
                      boardKind === b.kind ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-700 border-gray-200 hover:border-amber-300'
                    }`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
              <p className="text-[11px] font-bold text-gray-500">{BOARD_TABS.find((b) => b.kind === boardKind)?.hint} • เอาเมาส์ชี้ (หรือแตะ) ที่รูปเพื่อดูการแต่งตัวของเพื่อนแบบเต็มตัว</p>

              {boardLoading && <p className="text-center text-xs font-bold text-gray-400 py-6">⏳ กำลังโหลดอันดับ...</p>}
              {!boardLoading && board && board.rows.length === 0 && (
                <p className="text-center text-sm font-bold text-gray-500 py-10">ยังไม่มีใครติดอันดับ เป็นคนแรกเลย! 🚀</p>
              )}

              {!boardLoading && board && board.rows.length > 0 && (
                <>
                  {/* โพเดียม 3 อันดับแรก */}
                  <div className="grid grid-cols-3 gap-2 items-end">
                    {[1, 0, 2].map((i) => {
                      const row = board.rows[i]
                      if (!row) return <div key={i} />
                      const heights = ['pt-2', 'pt-6', 'pt-10']
                      return (
                        <div key={i} className={`flex flex-col items-center text-center rounded-3xl bg-gradient-to-b from-amber-50 to-white border-2 border-amber-200 pb-3 px-1 ${heights[i]}`}>
                          <span className="text-3xl leading-none mb-1">{MEDALS[i]}</span>
                          <ZoomAvatar user={row.user} size="md" caption={gameTitle(row.stats, board.total_stages)} />
                          <p className="mt-1.5 text-xs font-black text-gray-800 truncate max-w-full">{row.user.display_name}</p>
                          <p className="text-[10px] font-bold text-purple-600 truncate max-w-full">{gameTitle(row.stats, board.total_stages)}</p>
                          <p className="text-sm font-black text-amber-600">
                            {row.value} <span className="text-[10px]">{BOARD_TABS.find((b) => b.kind === boardKind)?.unit}</span>
                          </p>
                        </div>
                      )
                    })}
                  </div>

                  <div className="space-y-1.5">
                    {board.rows.slice(3).map((row: any) => {
                      const isMe = row.user.id === student?.id
                      return (
                        <div key={row.user.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${isMe ? 'bg-purple-50 border-purple-300 ring-2 ring-purple-200' : 'bg-white/95 border-gray-100'}`}>
                          <span className="w-7 text-center text-sm font-black text-gray-500">{row.rank}</span>
                          <ZoomAvatar user={row.user} size="sm" caption={gameTitle(row.stats, board.total_stages)} />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-black text-gray-800 truncate">
                              {row.user.display_name} {isMe && <span className="text-[10px] text-purple-600">(คุณ)</span>}
                            </p>
                            <p className="text-[11px] font-bold text-purple-600 truncate">{gameTitle(row.stats, board.total_stages)}</p>
                          </div>
                          <p className="text-sm font-black text-amber-600 shrink-0">
                            {row.value} <span className="text-[10px]">{BOARD_TABS.find((b) => b.kind === boardKind)?.unit}</span>
                          </p>
                        </div>
                      )
                    })}
                    {board.me && !board.rows.some((r: any) => r.user.id === student?.id) && (
                      <div className="flex items-center gap-3 rounded-2xl border-2 border-purple-300 bg-purple-50 px-3 py-2.5 mt-2">
                        <span className="w-7 text-center text-sm font-black text-purple-600">{board.me.rank}</span>
                        <p className="flex-1 text-sm font-black text-purple-700">อันดับของคุณ ({board.players} คนติดอันดับ)</p>
                        <p className="text-sm font-black text-amber-600">{board.me.value}</p>
                      </div>
                    )}
                    {!board.me && <p className="text-center text-[11px] font-bold text-gray-500 pt-2">ยังไม่มีคะแนนของคุณในอันดับนี้ ลงสนามเพื่อติดอันดับกันเลย 💪</p>}
                  </div>
                </>
              )}
            </div>
          ) : (
          <>
          {daily && (
            <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-2">
              <div className="flex items-center justify-between text-xs font-extrabold text-gray-700">
                <span className="inline-flex items-center gap-1"><CoinIcon className="w-4 h-4 inline-block align-text-bottom" /> เหรียญจากเกมนี้วันนี้</span>
                <span className="text-amber-700">
                  {daily.coins_today}/{daily.coin_cap}
                </span>
              </div>
              <div className="h-2.5 rounded-full bg-amber-100 overflow-hidden">
                <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all" style={{ width: `${capPct}%` }} />
              </div>
              <p className="text-[11px] font-bold text-gray-500">
                {daily.coins_today >= daily.coin_cap
                  ? 'วันนี้ได้เหรียญเต็มโควตาแล้ว พรุ่งนี้มาเก็บใหม่ได้ (ยังได้ XP ต่อ)'
                  : `ชนะวันนี้ ${daily.wins_today} ครั้ง`}
                {daily.wins_today >= daily.xp_full_runs && ` • XP ลดเหลือ ${daily.xp_decay_percent}% หลังชนะเกิน ${daily.xp_full_runs} ครั้งต่อวัน`}
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            {(listData?.stages || []).map((st: any) => {
              const locked = (listData?.user?.level || 1) < st.min_player_level
              return (
                <div key={st.id} className={`rounded-3xl border-2 p-4 space-y-3 ${locked ? 'bg-gray-100 border-gray-200' : 'bg-white/95 border-purple-200'}`}>
                  <div className="flex items-center gap-3">
                    <div className={`text-5xl ${locked ? 'grayscale opacity-60' : ''}`}>{st.emoji}</div>
                    <div className="min-w-0">
                      <p className="font-black text-gray-800 truncate">{st.name}</p>
                      <p className="text-[11px] font-bold text-gray-500">{st.description}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-1.5 text-[11px] font-extrabold">
                    <span className="px-2 py-0.5 rounded-full bg-rose-100 text-rose-700">❤️ {st.lives} ชีวิต</span>
                    <span className="px-2 py-0.5 rounded-full bg-sky-100 text-sky-700">⏱️ {st.seconds} วิ/ข้อ</span>
                    <span className="px-2 py-0.5 rounded-full bg-purple-100 text-purple-700">👹 HP {st.hp}</span>
                    <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{st.input_mode === 'choice' ? '👆 เลือกตอบ' : '⌨️ พิมพ์ตอบ'}</span>
                  </div>
                  <div className="text-xs font-black text-amber-700">
                    ชนะได้ +{st.reward_coins} <CoinIcon className="w-3.5 h-3.5 inline-block align-text-bottom" /> +{st.reward_xp} ✨ • ไม่พลาดเลยโบนัส +{st.perfect_bonus_coins} <CoinIcon className="w-3.5 h-3.5 inline-block align-text-bottom" /> +{st.perfect_bonus_xp} ✨
                  </div>
                  {/* ผู้พิชิตด่านนี้ */}
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[11px] font-black text-amber-800">
                        🏆 ผู้พิชิตด่านนี้ {tops[String(st.id)]?.total ? `(${tops[String(st.id)].total} คน)` : ''}
                      </p>
                      <button type="button" onClick={() => openStageBoard(st)} className="text-[11px] font-black text-purple-600 hover:underline cursor-pointer">
                        ดูอันดับ ›
                      </button>
                    </div>
                    {tops[String(st.id)]?.top?.length ? (
                      <div className="flex items-center gap-2.5 overflow-x-auto pt-2 pb-1">
                        {tops[String(st.id)].top.map((t: any, i: number) => (
                          <ZoomAvatar key={t.user.id} user={t.user} size="sm" medal={MEDALS[i]} caption={`ผิด ${t.wrong} • ${fmtMs(t.duration_ms)}`} />
                        ))}
                      </div>
                    ) : (
                      <p className="text-[11px] font-bold text-amber-700">ยังไม่มีผู้พิชิต มาเป็นคนแรกเลย! 🚀</p>
                    )}
                  </div>

                  <button
                    type="button"
                    disabled={locked || busy}
                    onClick={() => startStage(st)}
                    className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:from-gray-300 disabled:to-gray-300 disabled:cursor-not-allowed text-white font-black text-sm shadow-md transition cursor-pointer"
                  >
                    {locked ? `🔒 ต้องถึง Lv.${st.min_player_level}` : st.wins > 0 ? `⚔️ สู้อีกครั้ง (ชนะแล้ว ${st.wins} ครั้ง)` : '⚔️ เข้าสู้!'}
                  </button>
                </div>
              )
            })}
          </div>
          {listData && listData.stages.length === 0 && (
            <p className="text-center text-sm font-bold text-gray-500 py-10">ยังไม่มีด่านเปิดให้เล่น</p>
          )}
          </>
          )}
        </main>

        {stageBoard && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setStageBoard(null)}>
            <div onClick={(e) => e.stopPropagation()} className="bg-white rounded-3xl shadow-2xl border-2 border-amber-200 p-5 max-w-md w-full max-h-[85vh] flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-black text-gray-800">
                  {stageBoard.stage.emoji} อันดับผู้พิชิต {stageBoard.stage.name}
                </h3>
                <button type="button" onClick={() => setStageBoard(null)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-500 font-black cursor-pointer">
                  ✕
                </button>
              </div>
              <p className="text-[11px] font-bold text-gray-500">เรียงจากพลาดน้อยที่สุด แล้วดูเวลารวมที่ใช้น้อยที่สุด (ใช้ผลชนะที่ดีที่สุดของแต่ละคน)</p>
              <div className="overflow-y-auto space-y-1.5 pr-1">
                {!stageBoard.data && <p className="text-center text-xs font-bold text-gray-400 py-6">⏳ กำลังโหลด...</p>}
                {stageBoard.data && stageBoard.data.top.length === 0 && <p className="text-center text-sm font-bold text-gray-500 py-8">ยังไม่มีผู้พิชิตด่านนี้ มาเป็นคนแรก! 🚀</p>}
                {stageBoard.data?.top.map((t: any, i: number) => {
                  const isMe = t.user.id === student?.id
                  return (
                    <div key={t.user.id} className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${isMe ? 'bg-purple-50 border-purple-300' : 'bg-gray-50 border-gray-100'}`}>
                      <span className="w-8 text-center text-lg font-black text-gray-500">{MEDALS[i] || t.rank}</span>
                      <ZoomAvatar user={t.user} size="sm" caption={`ผิด ${t.wrong} • ${fmtMs(t.duration_ms)}`} />
                      <div className="min-w-0 flex-1">
                        <p className="text-sm font-black text-gray-800 truncate">
                          {t.user.display_name} {isMe && <span className="text-[10px] text-purple-600">(คุณ)</span>}
                        </p>
                        <p className="text-[11px] font-bold text-gray-500">
                          {t.wrong === 0 ? '💎 ไม่พลาดเลย' : `ผิด ${t.wrong} ข้อ`} • ⏱️ {fmtMs(t.duration_ms)} • 🔥 x{t.max_combo}
                        </p>
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  // ---------- ผลการต่อสู้ ----------
  if (view === 'result' && summary) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 p-4">
        {styles}
        <div className="bg-white rounded-3xl shadow-2xl border-4 border-amber-300 p-7 max-w-md w-full text-center space-y-4" style={{ animation: 'mon-pop .5s ease-out' }}>
          <div className="text-6xl">{summary.won ? (summary.perfect ? '🏆' : '🎉') : '💪'}</div>
          <h2 className="text-2xl font-black text-gray-800">
            {summary.won ? (summary.perfect ? 'สุดยอด! ไม่พลาดเลย' : `ปราบ ${stage?.name} สำเร็จ!`) : 'ไม่เป็นไร ลองใหม่ได้!'}
          </h2>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50 py-2">
              <p className="text-lg font-black text-emerald-700">{summary.correct}</p>
              <p className="text-[10px] font-bold text-gray-500">ตอบถูก</p>
            </div>
            <div className="rounded-2xl bg-sky-50 py-2">
              <p className="text-lg font-black text-sky-700">{summary.accuracy}%</p>
              <p className="text-[10px] font-bold text-gray-500">แม่นยำ</p>
            </div>
            <div className="rounded-2xl bg-orange-50 py-2">
              <p className="text-lg font-black text-orange-700">x{summary.max_combo}</p>
              <p className="text-[10px] font-bold text-gray-500">คอมโบสูงสุด</p>
            </div>
          </div>

          <div className="rounded-2xl bg-amber-50 border border-amber-200 py-3 space-y-1">
            <p className="text-xl font-black text-amber-700">+{summary.coins} <CoinIcon className="w-6 h-6 inline-block align-text-bottom" /> &nbsp; +{summary.xp} ✨ XP</p>
            {summary.coins_capped && <p className="text-[11px] font-bold text-rose-600">ถึงเพดานเหรียญของวันนี้แล้ว พรุ่งนี้มาเก็บใหม่ได้</p>}
            {summary.xp_decayed && <p className="text-[11px] font-bold text-gray-500">ชนะหลายรอบวันนี้แล้ว XP จึงลดลงตามกติกา</p>}
          </div>
          {summary.won && (
            <p className="text-xs font-black text-indigo-700">
              🎯 คะแนนรอบนี้ {summary.score} • ⏱️ {fmtMs(summary.duration_ms)} <span className="text-gray-400 font-bold">(ถ้าดีกว่าสถิติเดิมจะขึ้นอันดับ)</span>
            </p>
          )}
          {levelUp && <p className="text-sm font-black text-purple-700">🎊 เลเวลอัป! ตอนนี้ Lv.{summary.user?.level}</p>}

          <div className="grid grid-cols-1 gap-2 pt-1">
            <button
              type="button"
              onClick={() => stage && startStage({ id: stage.id })}
              className="py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 text-white font-black text-sm cursor-pointer"
            >
              ⚔️ สู้ด่านนี้อีกครั้ง
            </button>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setView('stages')
                  setQuestion(null)
                  setTab('play')
                  loadStages(student.id)
                }}
                className="py-2.5 rounded-2xl bg-indigo-100 hover:bg-indigo-200 text-indigo-700 font-extrabold text-xs cursor-pointer"
              >
                🗺️ เลือกด่าน
              </button>
              <button type="button" onClick={() => router.push('/dashboard')} className="py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 font-extrabold text-xs cursor-pointer">
                🏠 หน้าหลัก
              </button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  // ---------- ต่อสู้ ----------
  const hpMax = stage?.hp || 1
  const hpPct = Math.max(0, Math.round((hpLeft / hpMax) * 100))
  const timePct = stage ? Math.max(0, Math.min(100, (timeLeft / stage.seconds) * 100)) : 0
  const lowTime = timePct < 25
  const isChoice = stage?.input_mode === 'choice'
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-indigo-200 via-purple-100 to-pink-100 flex flex-col select-none touch-manipulation">
      {styles}

      {/* แถบบน */}
      <div className="px-3 pt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={leaveBattle} className="px-3 py-1.5 bg-white/80 hover:bg-white text-gray-600 text-xs font-extrabold rounded-xl cursor-pointer">
          ✕ ออก
        </button>
        <div className="flex items-center gap-1 text-xl">
          {Array.from({ length: stage?.lives || 0 }).map((_, i) => (
            <span key={i} className={i < livesLeft ? '' : 'grayscale opacity-30'}>
              ❤️
            </span>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {combo >= 2 && <span className="px-2.5 py-1 rounded-full bg-orange-500 text-white text-xs font-black animate-pulse">🔥 x{combo}</span>}
          <button type="button" onClick={() => setSound((v) => !v)} className="w-8 h-8 rounded-full bg-white/80 text-sm cursor-pointer">
            {sound ? '🔊' : '🔇'}
          </button>
        </div>
      </div>

      {/* สนามประลอง */}
      <div className="relative mx-3 mt-3 rounded-3xl bg-white/60 border-2 border-white shadow-inner px-4 py-3 overflow-hidden">
        <div className="flex items-end justify-between gap-3">
          <div className="shrink-0" style={{ animation: feedback?.correct ? 'mon-bob .4s ease-out' : undefined }} key={`p${hitKey}`}>
            {student && <AvatarDisplay user={student} size="md" />}
          </div>

          <div className="flex-1 min-w-0 text-center">
            <p className="text-xs font-black text-gray-700 truncate">{stage?.name}</p>
            <div className="mt-1 h-3.5 rounded-full bg-gray-200 overflow-hidden border border-white">
              <div className="h-full bg-gradient-to-r from-rose-500 to-red-500 transition-all duration-500" style={{ width: `${hpPct}%` }} />
            </div>
            <p className="text-[10px] font-black text-gray-500 mt-0.5">
              HP {hpLeft}/{hpMax}
            </p>
          </div>

          <div className="relative shrink-0">
            <div key={`m${hitKey}`} className="text-6xl sm:text-7xl leading-none" style={{ animation: feedback?.correct ? 'mon-shake .45s' : 'mon-bob 2s ease-in-out infinite' }}>
              {stage?.emoji}
            </div>
            {feedback?.correct && (
              <span
                className={`absolute -top-2 left-1/2 -translate-x-1/2 font-black whitespace-nowrap ${feedback.crit ? 'text-orange-600 text-lg' : 'text-rose-600 text-base'}`}
                style={{ animation: 'mon-float .9s ease-out forwards' }}
              >
                {feedback.crit ? '💥 -' : '-'}
                {feedback.damage}
              </span>
            )}
          </div>
        </div>
        {feedback && !feedback.correct && <div className="absolute inset-0 bg-red-500 pointer-events-none" style={{ animation: 'mon-flash .6s ease-out forwards' }} />}
      </div>

      {/* หลอดเวลา */}
      <div className="mx-3 mt-3 h-2.5 rounded-full bg-white/70 overflow-hidden">
        <div className={`h-full transition-[width] duration-100 ${lowTime ? 'bg-red-500' : 'bg-emerald-500'}`} style={{ width: `${timePct}%` }} />
      </div>

      {/* โจทย์ */}
      <div className="mx-3 mt-3 rounded-3xl bg-white shadow-lg border-2 border-purple-200 px-4 py-4 text-center">
        <p className="text-3xl sm:text-4xl font-black text-gray-800 tracking-wide break-words">{question?.text}</p>
        {feedback && (
          <p className={`mt-2 text-sm font-black ${feedback.correct ? 'text-emerald-600' : 'text-rose-600'}`}>
            {feedback.correct
              ? feedback.crit
                ? '💥 ถูกต้อง! คริติคอล!'
                : '✅ ถูกต้อง!'
              : `${feedback.timeout ? '⏰ หมดเวลา' : '❌ ยังไม่ถูก'} เฉลย: ${feedback.correctAnswer}`}
          </p>
        )}
      </div>

      {/* ส่วนตอบ */}
      <div className="mt-3 mx-3 pb-4 flex-1 flex flex-col justify-end gap-2.5 max-w-md w-full self-center">
        {isChoice ? (
          <div className="grid grid-cols-2 gap-3">
            {(question?.choices || []).map((c: string, i: number) => (
              <button
                key={`${hitKey}-${i}`}
                type="button"
                disabled={busy}
                onClick={() => submit(c)}
                className="relative py-5 rounded-2xl bg-white border-2 border-indigo-200 hover:border-indigo-500 active:scale-95 disabled:opacity-60 text-2xl font-black text-indigo-700 shadow-md transition cursor-pointer"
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
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => press(k)}
                  className="h-14 sm:h-16 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 disabled:opacity-60 text-2xl font-black text-gray-800 shadow-sm transition cursor-pointer"
                >
                  {k}
                </button>
              ))}
              <button
                type="button"
                disabled={busy}
                onClick={del}
                className="h-14 sm:h-16 rounded-2xl bg-rose-100 border-2 border-rose-200 active:scale-95 disabled:opacity-60 text-xl font-black text-rose-700 transition cursor-pointer"
              >
                ⌫
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => press('0')}
                className="h-14 sm:h-16 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 disabled:opacity-60 text-2xl font-black text-gray-800 shadow-sm transition cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                disabled={busy || input === '' || input === '0.'}
                onClick={send}
                className="h-14 sm:h-16 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-lg font-black shadow-md transition cursor-pointer"
              >
                ✓ ส่ง
              </button>
              {question?.decimals && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => press('.')}
                  className="col-span-3 h-12 rounded-2xl bg-sky-100 border-2 border-sky-200 active:scale-95 disabled:opacity-60 text-2xl font-black text-sky-700 transition cursor-pointer"
                >
                  . (จุดทศนิยม)
                </button>
              )}
            </div>
          </>
        )}
        {error && <p className="text-center text-xs font-bold text-rose-600">{error}</p>}
      </div>
    </div>
  )
}
