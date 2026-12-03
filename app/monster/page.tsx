'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'
import { CoinIcon } from '@/components/CoinIcon'
import AdventureMap from '@/components/AdventureMap'
import { FractionAnswerBox, MathText, fracDigit, fracNext, fracDel, fracCompose, fracReady, fracCanNext, fracStep, fracNextLabel, fracRule, PolyAnswerBox, polyStep, Caret, typeDigit, deleteDigit, stripLeadingZeros, InputDirToggle, createMusic, preloadSamples, type Music, RaceTrack, RaceStyles, ResultConfetti, CountUp, playSfx, type RaceHandle, type SfxName } from '@/components/MonsterRace'

const MAX_LEN = 12
const MEDALS = ['🥇', '🥈', '🥉']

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
// ดาวรายด่าน: ชนะ = 1 · ผิดไม่เกิน 1 ข้อ = 2 · ไม่พลาดเลย = 3 (ต้องตรงกับ monster_stage_stars ในฐานข้อมูล)
const starsFor = (wrong: number) => (wrong <= 0 ? 3 : wrong <= 1 ? 2 : 1)
const fmtMs = (ms: number | null | undefined) => (ms == null ? '-' : `${(ms / 1000).toFixed(1)} วิ`)

const BOARD_TABS: { kind: 'power' | 'week' | 'combo'; label: string; unit: string; hint: string }[] = [
  { kind: 'power', label: '🏆 พลังรบรวม', unit: 'พลังรบ', hint: 'รวมคะแนนที่ดีที่สุดของแต่ละด่าน ยิ่งพิชิตหลายด่านและทำคะแนนสูง ยิ่งแรง' },
  { kind: 'week', label: '📅 สัปดาห์นี้', unit: 'ข้อที่ถูก', hint: 'ตอบถูกมากที่สุดในสัปดาห์นี้ (รีเซ็ตทุกวันจันทร์)' },
  { kind: 'combo', label: '🔥 คอมโบสูงสุด', unit: 'คอมโบ', hint: 'ตอบถูกติดต่อกันได้มากที่สุด' },
]

function formatPolyTerm(raw: string | undefined) {
  if (!raw) return '+ ?'
  if (raw === '-') return '- ?'
  if (raw.startsWith('-')) return `- ${raw.slice(1)}`
  return `+ ${raw}`
}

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
      {medal && <span className="absolute -top-2 -right-1.5 text-base leading-none drop-shadow">{medal}</span>}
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

// ข้อความป้ายฉลองคอมโบ (แสดงบนสนามวิ่ง)
const COMBO_SAY: Record<number, string> = {
  3: '🔥 ติดไฟแล้ว!',
  5: '🌈 FEVER MODE!',
  8: '🌈 หยุดไม่อยู่!',
  10: '👑 เทพคอมโบ!',
  15: '🚀 ทะลุจักรวาล!',
}

export default function MonsterPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [view, setView] = useState<'stages' | 'battle' | 'result'>('stages')
  const [listData, setListData] = useState<any>(null)
  const [error, setError] = useState('')
  const [sound, setSound] = useState(true)
  const [music, setMusic] = useState(true)
  const [rtl, setRtl] = useState(false)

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
  const [raceKey, setRaceKey] = useState(0)

  const [tab, setTab] = useState<'play' | 'rank'>('play')
  const [playLayout, setPlayLayout] = useState<'map' | 'list'>('map')
  const [selectedStage, setSelectedStage] = useState<any>(null)
  const [stageStars, setStageStars] = useState<Record<string, any> | null>(null)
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
  const trackRef = useRef<RaceHandle>(null)
  const nearRef = useRef(false)
  const tickRef = useRef(-1)
  const musicRef = useRef<Music | null>(null)
  const musicOnRef = useRef(true)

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
      loadStars(userId)
    } catch (err: any) {
      console.error(err)
      setError('โหลดด่านไม่สำเร็จ (ผู้ดูแลต้องรัน monster_game_v2.sql ก่อน)')
    } finally {
      setLoading(false)
    }
  }

  const loadSocial = async (userId: string) => {
    try {
      const [{ data: t }, { data: m }] = await Promise.all([
        // ขอมาถึง 100 อันดับต่อด่าน เพื่อให้แผนที่แสดงทุกคนที่พิชิตแล้ว (การ์ดด่านยังโชว์แค่ 5 อันดับแรกด้วย slice เดิม)
        supabase.rpc('monster_stage_tops', { p_stage_id: null, p_top: 100 }),
        supabase.rpc('monster_my_stats', { p_user_id: userId }),
      ])
      setTops(t || {})
      if (m?.ok) setMyStats(m)
    } catch (err) {
      console.error('social load error', err)
    }
  }

  // ดาวรายด่าน (ถ้ายังไม่ได้รัน monster_stage_stars.sql ก็แค่ไม่แสดงดาว ไม่กระทบส่วนอื่น)
  const loadStars = async (userId: string) => {
    try {
      const { data, error: e } = await supabase.rpc('monster_stage_stars', { p_user_id: userId })
      if (!e && data) setStageStars(data)
    } catch {}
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
      const { data } = await supabase.rpc('monster_stage_tops', { p_stage_id: st.id, p_top: 30 })
      setStageBoard({ stage: st, data: data?.[String(st.id)] || { total: 0, top: [] } })
    } catch {
      setStageBoard({ stage: st, data: { total: 0, top: [] } })
    }
  }

  const ensureAudio = () => {
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) audioRef.current = new AC()
    }
    audioRef.current?.resume?.()
    preloadSamples(audioRef.current)
    if (!musicRef.current) musicRef.current = createMusic(() => audioRef.current, () => musicOnRef.current)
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
  const sfx = (n: SfxName, k = 0) => playSfx(audioRef.current, sound, n, k)
  const vibrate = (ms: number | number[]) => {
    try {
      navigator.vibrate?.(ms)
    } catch {}
  }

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
      setRaceKey((k) => k + 1)
      nearRef.current = false
      tickRef.current = -1
      sfx('go')
      musicRef.current?.start(data.stage.id)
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

  const submit = async (answer: string) => {
    if (busyRef.current || !question || !student || !runId) return
    busyRef.current = true
    setBusy(true)
    const clean = answer.trim().replace(/\s+/g, ' ').replace(/\.$/, '')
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
        correctAnswer: data.correct_answer === 'YES' ? 'เป็นจำนวนเฉพาะ' : data.correct_answer === 'NO' ? 'ไม่ใช่จำนวนเฉพาะ' : data.correct_answer,
        explain: data.explain || question.explain || '',
        damage: data.damage,
        timeout: !data.correct && clean === '',
        crit: data.correct && data.damage >= 2,
      })
      setHitKey((k) => k + 1)
      const ended = data.status !== 'active' || !data.question
      const won = ended && Boolean(data.summary?.won)
      const lost = ended && !won
      const crit = Boolean(data.correct && data.damage >= 2)
      const track = trackRef.current
      if (ended) musicRef.current?.stop(0.4)
      if (data.correct) {
        sfx('ding', data.combo)
        vibrate(crit ? [20, 30, 40] : 15)
        track?.cue({ type: 'correct', crit, damage: data.damage })
        if (won) {
          track?.cue({ type: 'win' })
          vibrate([30, 40, 30, 40, 80])
        } else {
          const mile = COMBO_SAY[data.combo]
          if (mile) {
            track?.say(mile, 'good')
            sfx(data.combo === 5 ? 'fever' : 'combo')
          } else if (!nearRef.current && data.hp_left > 0 && data.hp_left / (stage?.hp || 1) <= 0.25) {
            nearRef.current = true
            setTimeout(() => trackRef.current?.say('🏁 ใกล้ถึงอสูรแล้ว! สู้ๆ!', 'info', 1700), 650)
          }
        }
      } else {
        sfx('buzz')
        vibrate(90)
        track?.cue(lost ? { type: 'lose' } : { type: 'wrong' })
      }

      // จบเกมให้เวลาดูฉากวิ่งชนอสูร / โดนอสูรกระแทกก่อนขึ้นหน้าสรุป
      const wait = won ? 3400 : lost ? 2900 : data.correct ? 950 : 1850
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
    if (sum?.won) sfx('combo')
    busyRef.current = false
    setBusy(false)
    setView('result')
  }

  const leaveBattle = async () => {
    if (!window.confirm('ออกจากด่านตอนนี้จะไม่ได้รางวัลนะ ออกเลยไหม?')) return
    musicRef.current?.stop(0.3)
    if (runId && student) supabase.rpc('monster_abandon', { p_user_id: student.id, p_run_id: runId }).then(() => {}, () => {})
    setView('stages')
    setQuestion(null)
    busyRef.current = false
    setBusy(false)
    loadStages(student.id)
  }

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

  const isPoly = question?.input_type === 'poly_2'
  const isPrimeBool = question?.input_type === 'prime_bool'
  const isFraction = question?.input_type === 'fraction'
  const fracForm = question?.answer_form as string | undefined
  const isFracMath = ['fraction', 'frac_equiv'].includes(question?.topic)
  const allowNeg = Boolean(question?.allow_negative || isPoly)
  // ทิศทางพิมพ์: ซ้าย→ขวา (ปกติ) หรือ ขวา→ซ้าย (เริ่มจากหลักหน่วย) ใช้ไม่ได้กับข้อทศนิยม
  const useRtl = rtl && !question?.decimals && !isPrimeBool && !isFraction

  const toggleSignCurrentToken = () => {
    if (busy || !question || !allowNeg) return
    setInput((prev) => {
      const parts = prev.split(' ')
      const last = parts[parts.length - 1] ?? ''
      parts[parts.length - 1] = last.startsWith('-') ? last.slice(1) : '-' + last
      return parts.join(' ')
    })
    vibrate(8)
  }

  const addSpaceToken = () => {
    if (busy || !question || !isPoly) return
    setInput((prev) => {
      const trimmed = prev.trim()
      if (!trimmed || trimmed === '-' || trimmed.split(' ').length >= 2) return prev
      return trimmed + ' '
    })
    vibrate(8)
  }

  const press = (k: string) => {
    if (busy || !question || isPrimeBool) return
    if (isFraction) {
      if (k !== '.') setInput((prev) => fracDigit(prev, k, fracForm))
      return
    }
    if (k === '.') {
      if (!question.decimals) return
      const parts = input.split(' ')
      const last = parts[parts.length - 1] ?? ''
      if (last.includes('.')) return
      parts[parts.length - 1] = last === '' || last === '-' ? last + '0.' : last + '.'
      setInput(parts.join(' '))
    } else if (input.length < MAX_LEN) {
      setInput((prev) => typeDigit(prev, k, useRtl))
    }
    vibrate(8)
  }

  const del = () => setInput((v) => (isFraction ? fracDel(v, fracForm) : deleteDigit(v, useRtl)))
  const nextFrac = () => {
    if (!isFraction) return
    setInput((prev) => fracNext(prev, fracForm))
  }
  const toggleDir = () => {
    const v = !rtl
    setRtl(v)
    try {
      localStorage.setItem('kc_monster_rtl', v ? '1' : '0')
    } catch {}
  }
  const canSend = () => {
    if (isFraction) return fracReady(input, fracForm).ok
    const t = input.trim()
    if (!t || t === '-' || t === '0.' || t === '-0.') return false
    if (isPoly) {
      const p = t.split(/\s+/)
      return p.length === 2 && p[0] !== '-' && p[1] !== '-'
    }
    return true
  }
  const send = () => {
    if (canSend()) submit(isFraction ? fracCompose(input, fracForm) : useRtl ? stripLeadingZeros(input) : input)
  }

  useEffect(() => {
    if (view !== 'battle' || !question || busy) return
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return
      if (stage?.input_mode === 'choice' && !isPrimeBool && !isPoly && !isFraction) {
        const i = Number(e.key)
        if (i >= 1 && question.choices && i <= question.choices.length) submit(question.choices[i - 1])
        return
      }
      if (/^[0-9]$/.test(e.key)) press(e.key)
      else if (e.key === '-') toggleSignCurrentToken()
      else if ((e.key === '/' || e.key === ' ' || e.key === 'Tab') && isFraction) {
        e.preventDefault()
        nextFrac()
      } else if ((e.key === ' ' || e.key === 'Tab') && isPoly) {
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
  }, [view, question, busy, input, stage, isPoly, isPrimeBool, allowNeg])

  // เพลงพื้นหลัง: เข้มขึ้นตอน FEVER (คอมโบ 5+) และเร่งจังหวะเมื่อเวลาใกล้หมด
  useEffect(() => {
    musicRef.current?.setLevel(combo >= 5 ? 2 : 1)
  }, [combo])
  useEffect(() => {
    if (view !== 'battle' || !stage) return
    musicRef.current?.setDanger(busy ? 0 : Math.max(0, Math.min(1, (30 - (timeLeft / stage.seconds) * 100) / 30)))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, busy])
  useEffect(() => {
    musicOnRef.current = music
    if (!music) musicRef.current?.stop(0.2)
    else if (view === 'battle' && stage) musicRef.current?.start(stage.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [music])
  useEffect(() => {
    try {
      setMusic(localStorage.getItem('kc_monster_music') !== '0')
      setRtl(localStorage.getItem('kc_monster_rtl') === '1')
      setPlayLayout(localStorage.getItem('kc_monster_layout') === 'list' ? 'list' : 'map')
    } catch {}
    return () => musicRef.current?.stop(0.1)
  }, [])

  useEffect(() => {
    if (view !== 'stages') setSelectedStage(null)
  }, [view])

  // นับถอยหลัง 3-2-1 วินาทีสุดท้ายให้ลุ้น
  useEffect(() => {
    if (view !== 'battle' || busy || !question) return
    const s = Math.ceil(timeLeft)
    if (s > 0 && s <= 3 && s !== tickRef.current) {
      tickRef.current = s
      sfx('tick')
    } else if (s > 3) tickRef.current = -1
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft])

  const styles = (
    <>
    <RaceStyles />
    <style>{`
      @keyframes mon-shake { 0%,100% { transform: translateX(0) rotate(0); } 20% { transform: translateX(-10px) rotate(-6deg); } 40% { transform: translateX(10px) rotate(6deg); } 60% { transform: translateX(-6px); } 80% { transform: translateX(6px); } }
      @keyframes mon-stride { 0%,100% { transform: translateY(0px) rotate(3deg); } 50% { transform: translateY(-7px) rotate(5deg) scaleX(1.03); } }
      @keyframes mon-stumble { 0% { transform: translateX(0) rotate(0); } 30% { transform: translateX(-12px) rotate(-14deg); } 70% { transform: translateX(4px) rotate(4deg); } 100% { transform: translateX(0) rotate(3deg); } }
      @keyframes mon-float { 0% { transform: translateY(0) scale(.7); opacity: 0; } 20% { opacity: 1; transform: translateY(-10px) scale(1.15); } 100% { transform: translateY(-60px) scale(1); opacity: 0; } }
      @keyframes mon-flash { 0% { opacity: .55; } 100% { opacity: 0; } }
      @keyframes mon-bob { 0%,100% { transform: translateY(0); } 50% { transform: translateY(-6px); } }
      @keyframes mon-pop { 0% { transform: scale(.7); opacity: 0; } 70% { transform: scale(1.05); } 100% { transform: scale(1); opacity: 1; } }
      @keyframes mon-bg-move { 0% { background-position: 0% 50%; } 50% { background-position: 100% 50%; } 100% { background-position: 0% 50%; } }
      @keyframes mon-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(250,204,21,.75), 0 8px 24px rgba(168,85,247,.45); } 50% { box-shadow: 0 0 0 14px rgba(250,204,21,0), 0 8px 34px rgba(236,72,153,.7); } }
      @keyframes mon-btn-pulse { 0%,100% { transform: scale(1); } 50% { transform: scale(1.12); } }
      @keyframes mon-blink { 0%,100% { background-color: #fde047; color: #7e22ce; } 50% { background-color: #ffffff; color: #db2777; } }
      @keyframes mon-shine { 0% { transform: translateX(-130%) skewX(-20deg); } 55%,100% { transform: translateX(330%) skewX(-20deg); } }
      @keyframes mon-wiggle { 0%,100% { transform: rotate(-10deg) scale(1); } 50% { transform: rotate(10deg) scale(1.18); } }
      @keyframes mon-point { 0%,100% { transform: translateX(0); } 50% { transform: translateX(7px); } }
      @keyframes mon-twinkle { 0%,100% { opacity: .2; transform: scale(.6) rotate(0); } 50% { opacity: 1; transform: scale(1.3) rotate(20deg); } }
      @keyframes mon-ribbon { 0%,100% { transform: rotate(-8deg) scale(1); } 50% { transform: rotate(-4deg) scale(1.1); } }
      .mon-multi-banner { background-size: 250% 250%; animation: mon-bg-move 5s ease infinite, mon-glow 1.8s ease-in-out infinite; }
      .mon-join-btn { animation: mon-btn-pulse 1s ease-in-out infinite, mon-blink 1.2s steps(1) infinite; }
      @media (prefers-reduced-motion: reduce) {
        .mon-multi-banner, .mon-join-btn, .mon-multi-banner * { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; }
      }
    `}</style>
    </>
  )

  if (loading && view === 'stages') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังเปิดสนามประลอง...</p>
      </div>
    )
  }

  if (view === 'stages') {
    const daily = listData?.daily
    const capPct = daily && daily.coin_cap > 0 ? Math.min(100, Math.round((daily.coins_today / daily.coin_cap) * 100)) : 100

    const renderStageCard = (st: any) => {
                  const locked = (listData?.user?.level || 1) < st.min_player_level
                  const stTop = tops[String(st.id)] || { total: 0, top: [] }
                  return (
                    <div key={st.id} className={`rounded-3xl border-2 p-4 flex flex-col justify-between space-y-3 ${locked ? 'bg-gray-100 border-gray-200' : 'bg-white/95 border-purple-200'}`}>
                      <div className="space-y-3">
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
                        </div>
                        <div className="text-xs font-black text-amber-700">
                          ชนะได้ +{st.reward_coins} <CoinIcon className="w-3.5 h-3.5 inline-block align-text-bottom" /> +{st.reward_xp} ✨
                        </div>

                        {stageStars && (
                          <div className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 space-y-0.5">
                            <p className="text-xs font-black text-amber-800">
                              ดาวของคุณ:{' '}
                              {stageStars[String(st.id)]
                                ? [1, 2, 3].map((n) => (
                                    <span key={n} className={n <= stageStars[String(st.id)].stars ? '' : 'grayscale opacity-30'}>
                                      ⭐
                                    </span>
                                  ))
                                : 'ยังไม่มีดาว — ชนะเพื่อรับดาวแรก!'}
                              {stageStars[String(st.id)]?.best_score != null && <span className="ml-1 text-[10px] text-amber-700">• คะแนนดีสุด {stageStars[String(st.id)].best_score}</span>}
                            </p>
                            <p className="text-[10px] font-bold text-gray-500">⭐ ชนะ • ⭐⭐ ผิดไม่เกิน 1 ข้อ • ⭐⭐⭐ ไม่พลาดเลย</p>
                          </div>
                        )}

                        {/* กระดานผู้พิชิตประจำด่าน (เรียงตามคะแนนสูงสุด/เต็ม + เวลาเร็วสุด พร้อมเหรียญ 1-3) */}
                        <div className="rounded-2xl bg-indigo-50/80 border border-indigo-100 p-2.5 space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] font-black text-indigo-900">
                              🏆 ผู้พิชิตด่านนี้ ({stTop.total || 0} คน)
                            </span>
                            <button
                              type="button"
                              onClick={() => openStageBoard(st)}
                              className="text-[10px] font-black text-purple-600 hover:underline cursor-pointer"
                            >
                              ดูอันดับทั้งหมด →
                            </button>
                          </div>
                          {stTop.top && stTop.top.length > 0 ? (
                            <div className="flex items-center gap-2 overflow-x-auto py-0.5">
                              {stTop.top.slice(0, 5).map((entry: any, i: number) => {
                                const pts = entry.score ?? entry.value ?? 0
                                return (
                                  <div key={entry.user?.id || i} className="flex flex-col items-center shrink-0 w-14">
                                    <ZoomAvatar
                                      user={entry.user}
                                      size="xs"
                                      medal={i < 3 ? MEDALS[i] : undefined}
                                      caption={`อันดับ ${i + 1} • ${pts} แต้ม${entry.best_ms != null ? ` (${fmtMs(entry.best_ms)})` : ''}`}
                                    />
                                    <span className="text-[9px] font-black text-gray-700 truncate max-w-full mt-1">
                                      {entry.user?.display_name}
                                    </span>
                                    <span className="text-[9px] font-extrabold text-amber-600 leading-tight">
                                      {pts} แต้ม
                                    </span>
                                    {entry.best_ms != null && (
                                      <span className="text-[8px] font-bold text-gray-400 leading-tight">
                                        {fmtMs(entry.best_ms)}
                                      </span>
                                    )}
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <p className="text-[10px] font-bold text-gray-400">ยังไม่มีผู้พิชิต เป็นคนแรกเลย!</p>
                          )}
                        </div>
                      </div>

                      <button
                        type="button"
                        disabled={locked || busy}
                        onClick={() => {
                          setSelectedStage(null)
                          startStage(st)
                        }}
                        className="w-full py-3 rounded-2xl bg-gradient-to-r from-purple-600 to-pink-600 hover:from-purple-700 hover:to-pink-700 disabled:from-gray-300 disabled:to-gray-300 disabled:cursor-not-allowed text-white font-black text-sm shadow-md transition cursor-pointer"
                      >
                        {locked ? `🔒 ต้องถึง Lv.${st.min_player_level}` : st.wins > 0 ? `⚔️ สู้อีกครั้ง (ชนะแล้ว ${st.wins} ครั้ง)` : '⚔️ เข้าสู้!'}
                      </button>
                    </div>
                  )
    }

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

          <div
            role="button"
            tabIndex={0}
            aria-label="เล่นกับเพื่อน เข้าห้อง"
            onClick={() => router.push('/monster/multi')}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') router.push('/monster/multi') }}
            className="mon-multi-banner relative overflow-hidden rounded-[2rem] bg-gradient-to-r from-fuchsia-500 via-purple-600 to-indigo-600 border-4 border-yellow-300 p-5 sm:p-6 text-white cursor-pointer hover:scale-[1.02] active:scale-[0.98] transition-transform"
          >
            {/* แสงวิ่งผ่านแบนเนอร์ */}
            <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/5 bg-white/30 blur-sm" style={{ animation: 'mon-shine 2.8s ease-in-out infinite' }} />
            {/* ดาวระยิบระยับ */}
            <span aria-hidden="true" className="pointer-events-none absolute top-2 left-[38%] text-xl" style={{ animation: 'mon-twinkle 1.6s ease-in-out infinite' }}>✨</span>
            <span aria-hidden="true" className="pointer-events-none absolute bottom-2 left-[52%] text-lg" style={{ animation: 'mon-twinkle 2s ease-in-out .5s infinite' }}>⭐</span>
            <span aria-hidden="true" className="pointer-events-none absolute top-3 right-[30%] text-base hidden sm:block" style={{ animation: 'mon-twinkle 1.8s ease-in-out 1s infinite' }}>✨</span>

            {/* ป้ายมันส์ๆ */}
            <span
              className="absolute -top-0 -left-0 px-3 py-1 rounded-br-2xl bg-yellow-300 text-rose-600 text-[11px] font-black shadow"
              style={{ animation: 'mon-ribbon 1.2s ease-in-out infinite', transformOrigin: 'top left' }}
            >
              🔥 สนุกสุดๆ!
            </span>

            <div className="relative flex items-center justify-between gap-3 mt-3">
              <div className="flex items-center gap-3 sm:gap-4 min-w-0">
                <div className="text-5xl sm:text-6xl shrink-0 drop-shadow-lg" style={{ animation: 'mon-wiggle 1s ease-in-out infinite' }}>👥</div>
                <div className="min-w-0">
                  <p className="text-xl sm:text-2xl font-black leading-tight drop-shadow-md">เล่นกับเพื่อน!</p>
                  <p className="text-xs sm:text-sm font-black text-yellow-200 mt-0.5">⚔️ แข่งกัน ใครเก่งกว่า?</p>
                  <p className="text-xs sm:text-sm font-black text-yellow-200">🤝 ช่วยกันสู้อสูรตัวเดียว</p>
                  <p className="text-[10px] sm:text-[11px] font-bold text-purple-100 mt-1">โจทย์ชุดเดียวกันพร้อมกัน • รางวัลเท่ากันทุกคน 🪙</p>
                </div>
              </div>

              <div className="flex items-center gap-1 shrink-0">
                <span aria-hidden="true" className="text-2xl sm:text-3xl" style={{ animation: 'mon-point .7s ease-in-out infinite' }}>👉</span>
                <span className="mon-join-btn relative overflow-hidden inline-flex flex-col items-center justify-center px-4 sm:px-6 py-3 rounded-2xl text-sm sm:text-base font-black shadow-xl border-2 border-white whitespace-nowrap">
                  <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-0 w-1/3 bg-white/60" style={{ animation: 'mon-shine 1.8s ease-in-out infinite' }} />
                  <span className="relative">🚪 เข้าห้อง!</span>
                  <span className="relative text-[10px] font-black opacity-80">กดเลย →</span>
                </span>
              </div>
            </div>
          </div>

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

              {boardLoading && <p className="text-center text-xs font-bold text-gray-400 py-6">⏳ กำลังโหลดอันดับ...</p>}
              {!boardLoading && board && board.rows.length > 0 && (
                <>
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
                          <p className="text-sm font-black text-amber-600">
                            {row.value} <span className="text-[10px]">{BOARD_TABS.find((b) => b.kind === boardKind)?.unit}</span>
                          </p>
                        </div>
                      )
                    })}
                  </div>

                  <div className="bg-white/95 rounded-3xl border border-purple-100 p-4 space-y-1.5">
                    {board.rows.map((row: any, idx: number) => (
                      <div
                        key={row.user?.id || idx}
                        className={`flex items-center gap-3 rounded-2xl border px-3 py-2 ${
                          row.user?.id === student?.id ? 'bg-purple-50 border-purple-300' : 'bg-gray-50 border-gray-100'
                        }`}
                      >
                        <span className="w-7 text-center text-sm font-black text-gray-600">
                          {idx < 3 ? MEDALS[idx] : `#${idx + 1}`}
                        </span>
                        <ZoomAvatar user={row.user} size="sm" medal={idx < 3 ? MEDALS[idx] : undefined} caption={gameTitle(row.stats, board.total_stages)} />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-black text-gray-800 truncate">{row.user?.display_name}</p>
                          <p className="text-[10px] font-bold text-purple-600 truncate">{gameTitle(row.stats, board.total_stages)}</p>
                        </div>
                        <p className="text-sm font-black text-amber-600 shrink-0">
                          {row.value} <span className="text-[10px] text-gray-500">{BOARD_TABS.find((b) => b.kind === boardKind)?.unit}</span>
                        </p>
                      </div>
                    ))}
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
                </div>
              )}

              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-black text-gray-500">{playLayout === 'map' ? 'แตะด่านบนแผนที่เพื่อดูรายละเอียด' : 'รายการด่านทั้งหมด'}</p>
                <div className="inline-flex rounded-full bg-white/90 border-2 border-purple-200 p-0.5">
                  {(
                    [
                      ['map', '🗺️ แผนที่'],
                      ['list', '📋 รายการ'],
                    ] as ['map' | 'list', string][]
                  ).map(([k, label]) => (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setPlayLayout(k)
                        try {
                          localStorage.setItem('kc_monster_layout', k)
                        } catch {}
                      }}
                      className={`px-3 py-1 rounded-full text-[11px] font-black cursor-pointer ${playLayout === k ? 'bg-purple-600 text-white' : 'text-gray-600'}`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {playLayout === 'map' ? (
                <AdventureMap
                  stages={listData?.stages || []}
                  level={listData?.user?.level || 1}
                  student={student}
                  onSelect={(st) => setSelectedStage(st)}
                  stars={stageStars}
                  clearedBy={Object.fromEntries(
                    Object.entries(tops).map(([id, v]: [string, any]) => [id, ((v?.top as any[]) || []).map((e: any) => e?.user).filter(Boolean)])
                  )}
                  onSfx={(n) => sfx(n)}
                />
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">{(listData?.stages || []).map((st: any) => renderStageCard(st))}</div>
              )}
            </>
          )}
        </main>

        {/* แผ่นรายละเอียดด่าน (เปิดจากแผนที่) */}
        {selectedStage &&
          (() => {
            const st = (listData?.stages || []).find((x: any) => x.id === selectedStage.id) || selectedStage
            return (
              <div className="fixed inset-0 z-40 bg-black/45 flex items-end sm:items-center justify-center p-0 sm:p-4" onClick={() => setSelectedStage(null)}>
                <div
                  className="w-full sm:max-w-md max-h-[88vh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-white shadow-2xl p-3"
                  style={{ animation: 'mon-pop .25s ease-out' }}
                  onClick={(e) => e.stopPropagation()}
                >
                  <div className="flex justify-end pb-1">
                    <button type="button" onClick={() => setSelectedStage(null)} className="w-8 h-8 rounded-full bg-gray-100 hover:bg-gray-200 text-gray-600 font-black text-sm cursor-pointer">
                      ✕
                    </button>
                  </div>
                  {renderStageCard(st)}
                </div>
              </div>
            )
          })()}

        {/* Modal แสดงกระดานผู้พิชิตทั้งหมดของด่านที่เลือก */}
        {stageBoard && (
          <div
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-xs flex items-center justify-center p-4"
            onClick={() => setStageBoard(null)}
          >
            <div
              className="bg-white rounded-3xl border-2 border-purple-200 max-w-md w-full max-h-[82vh] flex flex-col overflow-hidden shadow-2xl"
              style={{ animation: 'mon-pop .25s ease-out' }}
              onClick={(e) => e.stopPropagation()}
            >
              <div className="px-5 py-4 bg-gradient-to-r from-purple-600 to-indigo-600 text-white flex items-center justify-between">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span className="text-3xl">{stageBoard.stage.emoji}</span>
                  <div className="min-w-0">
                    <p className="font-black text-sm truncate">ทำเนียบผู้พิชิต: {stageBoard.stage.name}</p>
                    <p className="text-[11px] font-bold text-purple-100">เรียงตามคะแนนสูงสุด & เวลาเร็วสุด (1-3 รับเหรียญ)</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setStageBoard(null)}
                  className="w-8 h-8 rounded-full bg-white/20 hover:bg-white/30 text-white font-black text-sm cursor-pointer shrink-0"
                >
                  ✕
                </button>
              </div>

              <div className="p-4 overflow-y-auto space-y-2 flex-1">
                {!stageBoard.data ? (
                  <p className="text-center text-xs font-bold text-gray-400 py-8">⏳ กำลังโหลดรายชื่อผู้พิชิต...</p>
                ) : stageBoard.data.top.length === 0 ? (
                  <div className="text-center py-8 space-y-1">
                    <p className="text-3xl">⚔️</p>
                    <p className="text-sm font-black text-gray-700">ยังไม่มีผู้พิชิตด่านนี้</p>
                    <p className="text-xs font-bold text-gray-400">ลงสนามแล้วคว้าเหรียญทองคนแรกกันเลย!</p>
                  </div>
                ) : (
                  stageBoard.data.top.map((entry: any, i: number) => {
                    const isMe = entry.user?.id === student?.id
                    const pts = entry.score ?? entry.value ?? 0
                    const topBg =
                      i === 0
                        ? 'bg-gradient-to-r from-amber-50 to-yellow-50 border-amber-300'
                        : i === 1
                          ? 'bg-gradient-to-r from-slate-50 to-gray-100 border-slate-300'
                          : i === 2
                            ? 'bg-gradient-to-r from-orange-50 to-amber-50/60 border-orange-300'
                            : isMe
                              ? 'bg-purple-50 border-purple-300'
                              : 'bg-gray-50 border-gray-100'
                    return (
                      <div key={entry.user?.id || i} className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${topBg}`}>
                        <span className="w-7 text-center text-base font-black text-gray-700 shrink-0">
                          {i < 3 ? MEDALS[i] : `#${i + 1}`}
                        </span>
                        <ZoomAvatar
                          user={entry.user}
                          size="sm"
                          medal={i < 3 ? MEDALS[i] : undefined}
                          caption={`อันดับ ${i + 1} • ${pts} แต้ม`}
                        />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <p className="text-sm font-black text-gray-800 truncate">
                              {entry.user?.display_name} {isMe && <span className="text-[10px] text-purple-600">(คุณ)</span>}
                            </p>
                            {entry.perfect && (
                              <span className="px-1.5 py-0.2 rounded-full bg-emerald-100 text-emerald-700 text-[9px] font-black shrink-0">
                                💯 เต็ม
                              </span>
                            )}
                          </div>
                          <p className="text-[10px] font-bold text-gray-500">
                            ⏱️ {fmtMs(entry.best_ms)} • ชนะ {entry.wins ?? 1} ครั้ง
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-sm font-black text-amber-600">{pts}</p>
                          <p className="text-[9px] font-bold text-gray-400">คะแนน</p>
                        </div>
                      </div>
                    )
                  })
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    )
  }

  if (view === 'result' && summary) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 p-4">
        {styles}
        <ResultConfetti active={Boolean(summary.won)} count={summary.perfect ? 72 : 44} />
        <div
          className="bg-white rounded-3xl shadow-2xl border-4 border-amber-300 p-7 max-w-md w-full text-center space-y-4"
          style={{ animation: summary.perfect ? 'mon-pop .5s ease-out, mr-glow 1.6s ease-in-out .5s infinite' : 'mon-pop .5s ease-out' }}
        >
          <div className="text-7xl" style={{ animation: 'mr-hero .9s ease-out both' }}>{summary.won ? (summary.perfect ? '🏆' : '🎉') : '💪'}</div>
          <h2 className="text-2xl font-black text-gray-800">
            {summary.won ? (summary.perfect ? 'สุดยอด! ไม่พลาดเลย' : `ปราบ ${stage?.name} สำเร็จ!`) : 'ไม่เป็นไร ลองใหม่ได้!'}
          </h2>
          {summary.won &&
            (() => {
              const n = starsFor(summary.wrong ?? 0)
              const prev = stageStars?.[String(stage?.id)]?.stars ?? 0
              return (
                <div className="space-y-1">
                  <div className="text-4xl tracking-widest">
                    {[1, 2, 3].map((i) => (
                      <span key={i} className={i <= n ? '' : 'grayscale opacity-25'} style={i <= n ? { display: 'inline-block', animation: `mr-hero .6s ease-out ${0.5 + i * 0.25}s both` } : undefined}>
                        ⭐
                      </span>
                    ))}
                  </div>
                  {stageStars && prev === 0 && <p className="text-xs font-black text-amber-600">🎉 ได้ดาวด่านนี้เป็นครั้งแรก!</p>}
                  {stageStars && prev > 0 && n > prev && <p className="text-xs font-black text-amber-600">✨ ทำลายสถิติดาวของตัวเอง!</p>}
                  {n < 3 && <p className="text-[10px] font-bold text-gray-400">{n === 2 ? 'ไม่พลาดเลยสักข้อ = 3 ดาว' : 'ผิดไม่เกิน 1 ข้อ = 2 ดาว • ไม่พลาดเลย = 3 ดาว'}</p>}
                </div>
              )
            })()}
          {levelUp && <p className="text-sm font-black text-purple-600 animate-bounce">🆙 เลเวลอัปแล้ว!</p>}
          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-2xl bg-emerald-50 py-2">
              <p className="text-lg font-black text-emerald-700"><CountUp to={summary.correct} /></p>
              <p className="text-[10px] font-bold text-gray-500">ตอบถูก</p>
            </div>
            <div className="rounded-2xl bg-sky-50 py-2">
              <p className="text-lg font-black text-sky-700"><CountUp to={summary.accuracy} />%</p>
              <p className="text-[10px] font-bold text-gray-500">แม่นยำ</p>
            </div>
            <div className="rounded-2xl bg-orange-50 py-2">
              <p className="text-lg font-black text-orange-700">x<CountUp to={summary.max_combo} /></p>
              <p className="text-[10px] font-bold text-gray-500">คอมโบสูงสุด</p>
            </div>
          </div>
          {summary.won && (
            <p className="text-xs font-black text-indigo-600">
              🏅 คะแนนรอบนี้: {summary.score} แต้ม {summary.duration_ms != null ? `• ⏱️ ${fmtMs(summary.duration_ms)}` : ''}
            </p>
          )}
          <div className="rounded-2xl bg-amber-50 border border-amber-200 py-3 space-y-1">
            <p className="text-xl font-black text-amber-700">+<CountUp to={summary.coins} ms={1200} /> <CoinIcon className="w-6 h-6 inline-block align-text-bottom" />   +<CountUp to={summary.xp} ms={1200} /> ✨ XP</p>
          </div>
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

  const hpMax = stage?.hp || 1
  const progress = Math.min(1, Math.max(0, (hpMax - hpLeft) / hpMax))
  const timePct = stage ? Math.max(0, Math.min(100, (timeLeft / stage.seconds) * 100)) : 0
  const lowTime = timePct < 25
  const dangerLevel = Math.max(0, Math.min(1, (30 - timePct) / 30))
  const isChoice = stage?.input_mode === 'choice' && !isPrimeBool && !isPoly && !isFraction
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9']
  const polyParts = input.split(' ')

  return (
    <div className="min-h-[100dvh] bg-gradient-to-b from-sky-200 via-indigo-100 to-emerald-100 flex flex-col select-none touch-manipulation">
      {styles}

      <div className="px-3 pt-3 flex items-center justify-between gap-2">
        <button type="button" onClick={leaveBattle} className="px-3 py-1.5 bg-white/85 hover:bg-white text-gray-600 text-xs font-extrabold rounded-xl cursor-pointer">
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
          <button type="button" onClick={() => setSound((v) => !v)} className="w-8 h-8 rounded-full bg-white/85 text-sm cursor-pointer">
            {sound ? '🔊' : '🔇'}
          </button>
          <button
            type="button"
            title="เพลงพื้นหลัง"
            onClick={() => {
              const v = !music
              setMusic(v)
              try {
                localStorage.setItem('kc_monster_music', v ? '1' : '0')
              } catch {}
            }}
            className="w-8 h-8 rounded-full bg-white/85 text-sm cursor-pointer"
          >
            {music ? '🎵' : '🎶'}
          </button>
        </div>
      </div>

      {/* สนามวิ่งพุ่งหาอสูร: วิ่งเร่ง-ชะลอจริง ฉากเลื่อน ปีศาจรอที่เส้นชัยขวาสุด จบเกมวิ่งชนปีศาจ */}
      <div className="mx-3 mt-2.5">
        <RaceTrack
          key={raceKey}
          ref={trackRef}
          variant="solo"
          racers={[{ id: 'me', user: student, name: student?.display_name || '', isMe: true, target: progress }]}
          monsterEmoji={stage?.emoji || '👹'}
          monsterName={stage?.name}
          hp={{ left: hpLeft, max: hpMax }}
          combo={combo}
          fever={combo >= 5}
          danger={feedback ? 0 : dangerLevel}
          onSfx={(n) => sfx(n)}
        >
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-black text-emerald-900 bg-white/85 px-2 py-0.5 rounded-full shrink-0">🚩 {Math.round(progress * 100)}%</span>
            <div className="flex-1 h-1.5 rounded-full bg-white/60 overflow-hidden">
              <div className="h-full bg-gradient-to-r from-emerald-400 via-amber-400 to-rose-500 transition-all duration-700" style={{ width: `${progress * 100}%` }} />
            </div>
            {combo >= 5 && <span className="text-[10px] font-black bg-gradient-to-r from-pink-500 via-amber-400 to-sky-500 text-white px-2 py-0.5 rounded-full animate-pulse shrink-0">🌈 FEVER</span>}
            <span className="text-sm leading-none shrink-0">{stage?.emoji}</span>
          </div>
        </RaceTrack>
      </div>

      {/* หลอดเวลา */}
      <div className="mx-3 mt-2.5 h-2.5 rounded-full bg-white/80 overflow-hidden">
        <div className={`h-full transition-[width] duration-100 ${lowTime ? 'bg-red-500 animate-pulse' : timePct < 50 ? 'bg-amber-400' : 'bg-emerald-500'}`} style={{ width: `${timePct}%` }} />
      </div>

      {/* โจทย์ */}
      <div className="mx-3 mt-2.5 rounded-3xl bg-white shadow-lg border-2 border-purple-200 px-4 py-3.5 text-center">
        <p className="text-2xl sm:text-4xl font-black text-gray-800 tracking-wide break-words">{isFracMath ? <MathText text={question?.text || ''} /> : question?.text}</p>
        {isFraction && <p className="mt-1 text-xs font-extrabold text-indigo-600">{fracRule(fracForm)}</p>}
        {isPoly && (
          <p className="mt-1 text-xs font-extrabold text-indigo-600">
            พิมพ์เลข 2 ตัวคั่นด้วยช่องว่าง เช่น <span className="underline">3 -2</span> เพื่อได้ (x + 3)(x - 2)
          </p>
        )}
        {feedback && (
          <div className="mt-2 space-y-0.5">
            <p className={`text-sm font-black ${feedback.correct ? 'text-emerald-600' : 'text-rose-600'}`}>
              {feedback.correct
                ? feedback.crit
                  ? '💥 ถูกต้อง! พุ่งแรงมาก!'
                  : '✅ ถูกต้อง! วิ่งพุ่งไปข้างหน้า!'
                : <>{feedback.timeout ? '⏰ หมดเวลา' : '❌ ยังไม่ถูก'} เฉลย: {isFracMath ? <MathText text={String(feedback.correctAnswer)} /> : feedback.correctAnswer}</>}
            </p>
            {!feedback.correct && feedback.explain && (
              <p className="text-xs font-bold text-amber-800 bg-amber-50 rounded-xl px-2.5 py-1 inline-block">
                💡 {feedback.explain}
              </p>
            )}
          </div>
        )}
      </div>

      {/* แป้นพิมพ์อัจฉริยะ */}
      <div className="mt-2.5 mx-3 pb-4 flex-1 flex flex-col justify-end gap-2 max-w-md w-full self-center">
        {isPrimeBool ? (
          <div className="grid grid-cols-2 gap-3 pb-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => submit('YES')}
              className="py-6 rounded-3xl bg-gradient-to-br from-emerald-500 to-teal-600 active:scale-95 disabled:opacity-50 text-white text-xl font-black shadow-lg cursor-pointer"
            >
              ✅ เป็นจำนวนเฉพาะ
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => submit('NO')}
              className="py-6 rounded-3xl bg-gradient-to-br from-rose-500 to-pink-600 active:scale-95 disabled:opacity-50 text-white text-xl font-black shadow-lg cursor-pointer"
            >
              ❌ ไม่ใช่จำนวนเฉพาะ
            </button>
          </div>
        ) : isChoice ? (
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
            <div className="relative rounded-2xl bg-white border-2 border-purple-300 px-4 py-2.5 text-center min-h-[3.5rem] flex flex-col items-center justify-center">
              {!question?.decimals && !isFraction && <InputDirToggle rtl={rtl} onToggle={toggleDir} />}
              {isFraction ? (
                <FractionAnswerBox input={input} form={fracForm} />
              ) : isPoly ? (
                <PolyAnswerBox input={input} rtl={useRtl} />
              ) : (
                <span className="text-3xl font-black text-purple-700 tracking-widest">
                  {useRtl && <Caret />}
                  {input}
                  {!useRtl && <Caret />}
                  {useRtl && !input && <span className="ml-2 text-xs font-bold tracking-normal text-gray-400">เริ่มจากหลักหน่วย</span>}
                </span>
              )}
            </div>

            <div className="grid grid-cols-3 gap-2">
              {keys.map((k) => (
                <button
                  key={k}
                  type="button"
                  disabled={busy}
                  onClick={() => press(k)}
                  className="h-13 sm:h-14 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 disabled:opacity-60 text-2xl font-black text-gray-800 shadow-sm transition cursor-pointer"
                >
                  {k}
                </button>
              ))}

              {allowNeg ? (
                <button
                  type="button"
                  disabled={busy}
                  onClick={toggleSignCurrentToken}
                  className="h-13 sm:h-14 rounded-2xl bg-amber-100 border-2 border-amber-300 active:scale-95 disabled:opacity-60 text-lg font-black text-amber-800 cursor-pointer"
                >
                  +/− สลับ
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={del}
                  className="h-13 sm:h-14 rounded-2xl bg-rose-100 border-2 border-rose-200 active:scale-95 disabled:opacity-60 text-xl font-black text-rose-700 cursor-pointer"
                >
                  ⌫
                </button>
              )}

              <button
                type="button"
                disabled={busy}
                onClick={() => press('0')}
                className="h-13 sm:h-14 rounded-2xl bg-white border-2 border-gray-200 active:bg-purple-100 active:scale-95 disabled:opacity-60 text-2xl font-black text-gray-800 shadow-sm transition cursor-pointer"
              >
                0
              </button>

              {isFraction ? (
                <button
                  type="button"
                  disabled={busy || !fracCanNext(input, fracForm)}
                  onClick={nextFrac}
                  style={fracStep(input, fracForm) === 'next' ? { animation: 'mr-nudge 1s ease-in-out infinite' } : undefined}
                  className="h-13 sm:h-14 rounded-2xl bg-indigo-100 border-2 border-indigo-300 active:scale-95 disabled:opacity-40 text-sm font-black text-indigo-800 cursor-pointer"
                >
                  {fracNextLabel(input, fracForm)}
                </button>
              ) : isPoly ? (
                <button
                  type="button"
                  disabled={busy || !input.trim() || input.trim().split(/\s+/).length >= 2}
                  onClick={addSpaceToken}
                  style={polyStep(input) === 'a_filled' ? { animation: 'mr-nudge 1s ease-in-out infinite' } : undefined}
                  className="h-13 sm:h-14 rounded-2xl bg-indigo-100 border-2 border-indigo-300 active:scale-95 disabled:opacity-40 text-sm font-black text-indigo-800 cursor-pointer"
                >
                  ␣ ถัดไป
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy || !canSend()}
                  onClick={send}
                  className="h-13 sm:h-14 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-lg font-black shadow-md transition cursor-pointer"
                >
                  ✓ ส่ง
                </button>
              )}

              {allowNeg && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={del}
                  className="h-12 rounded-2xl bg-rose-100 border-2 border-rose-200 active:scale-95 disabled:opacity-60 text-lg font-black text-rose-700 cursor-pointer"
                >
                  ⌫ ลบ
                </button>
              )}

              {(isPoly || isFraction) && (
                <button
                  type="button"
                  disabled={busy || !canSend()}
                  onClick={send}
                  style={(isFraction ? fracStep(input, fracForm) === 'send' : polyStep(input) === 'b_filled') ? { animation: 'mr-nudge 1s ease-in-out infinite' } : undefined}
                  className={`${allowNeg ? 'col-span-2' : 'col-span-3'} h-12 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 active:scale-95 disabled:opacity-40 text-white text-base font-black shadow-md transition cursor-pointer`}
                >
                  ✓ ส่งคำตอบ
                </button>
              )}

              {!isPoly && question?.decimals && (
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => press('.')}
                  className={`${allowNeg ? 'col-span-2' : 'col-span-3'} h-12 rounded-2xl bg-sky-100 border-2 border-sky-200 active:scale-95 disabled:opacity-60 text-lg font-black text-sky-700 cursor-pointer`}
                >
                  . จุดทศนิยม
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