'use client'

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay } from '@/components/AvatarDisplay'

// =====================================================================
// 🎡 วงล้อสุ่มเพื่อน — สุ่มเลือกคนออกมาทำแบบฝึกหัดให้เพื่อนดู
//   - ผู้ควบคุมเลือกได้ว่ามีใครบนวงล้อ และตั้งเวลาหมุน (วินาที)
//   - รูปตัวละครของเพื่อนแต่ละคนอยู่บนวงล้อ (หมุนตามวงล้อแต่หัวตั้งตรงเสมอ)
//   - เข็มชี้ใคร = ขึ้นป๊อปอัปแสดงความยินดี + ลูกเล่นพลุกระดาษ
//   - การสุ่มใช้ crypto.getRandomValues ทุกคนมีโอกาสเท่ากัน ผลถูกเลือกก่อนแล้วค่อยหมุนไปจอดที่คนนั้น
// =====================================================================

const PALETTE = ['#f87171', '#fb923c', '#fbbf24', '#a3e635', '#34d399', '#22d3ee', '#60a5fa', '#a78bfa', '#f472b6', '#fb7185']
const SETTINGS_KEY = 'kidscoddy_wheel_settings'
const ONLINE_WINDOW_MS = 3 * 60 * 1000
const AVATAR_BASE = 72 // ขนาดฐานของ AvatarDisplay size="md"

const mod = (a: number, n: number) => ((a % n) + n) % n
const randFloat = () => {
  const a = new Uint32Array(1)
  crypto.getRandomValues(a)
  return a[0] / 4294967296
}
const randInt = (n: number) => Math.floor(randFloat() * n)

const wedgePath = (i: number, n: number) => {
  const seg = (Math.PI * 2) / n
  const a0 = i * seg
  const a1 = (i + 1) * seg
  const pt = (a: number) => `${50 + 50 * Math.sin(a)} ${50 - 50 * Math.cos(a)}`
  return `M50 50 L${pt(a0)} A50 50 0 ${seg > Math.PI ? 1 : 0} 1 ${pt(a1)} Z`
}

export default function WheelPage() {
  const router = useRouter()
  const [students, setStudents] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [presence, setPresence] = useState<Record<string, string | null> | null>(null)

  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [duration, setDuration] = useState(6)
  const [removeWinner, setRemoveWinner] = useState(true)
  const [sound, setSound] = useState(true)
  const [search, setSearch] = useState('')
  const [groupFilter, setGroupFilter] = useState('ALL')
  const [settingsLoaded, setSettingsLoaded] = useState(false)

  const [spinning, setSpinning] = useState(false)
  const [winner, setWinner] = useState<any>(null)
  const [history, setHistory] = useState<any[]>([])
  const [wheelPx, setWheelPx] = useState(0)
  const [isFullscreen, setIsFullscreen] = useState(false)

  const containerRef = useRef<HTMLDivElement | null>(null)
  const wheelRef = useRef<HTMLDivElement | null>(null)
  const pointerRef = useRef<HTMLDivElement | null>(null)
  const angleRef = useRef(0)
  const rafRef = useRef<number | null>(null)
  const spinningRef = useRef(false)
  const audioRef = useRef<AudioContext | null>(null)
  const savedSelectedRef = useRef<string[] | null>(null)

  // ---------- โหลดข้อมูล ----------
  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    try {
      const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) || 'null')
      if (saved) {
        if (typeof saved.duration === 'number') setDuration(Math.min(20, Math.max(2, saved.duration)))
        if (typeof saved.removeWinner === 'boolean') setRemoveWinner(saved.removeWinner)
        if (typeof saved.sound === 'boolean') setSound(saved.sound)
        if (Array.isArray(saved.selected)) savedSelectedRef.current = saved.selected
      }
    } catch {}

    ;(async () => {
      try {
        const { data } = await supabase
          .from('users')
          .select('id, display_name, group_name, level, avatar_config, avatar_url, avatar_frame, equipped_title, equipped_hat, equipped_glasses, equipped_bg')
          .eq('role', 'student')
          .order('display_name', { ascending: true })
        const list = data || []
        setStudents(list)
        const saved = savedSelectedRef.current
        const ids = saved ? list.filter((s: any) => saved.includes(s.id)).map((s: any) => s.id) : list.map((s: any) => s.id)
        setSelectedIds(new Set(ids))
      } finally {
        setLoading(false)
        setSettingsLoaded(true)
      }
      // สถานะออนไลน์ (ใช้ปุ่ม "เฉพาะที่ออนไลน์") — ถ้ายังไม่มีคอลัมน์ last_seen_at ก็แค่ไม่แสดงปุ่ม
      try {
        const { data: pres, error } = await supabase.from('users').select('id, last_seen_at').eq('role', 'student')
        if (!error && pres) setPresence(Object.fromEntries(pres.map((r: any) => [r.id, r.last_seen_at])))
      } catch {}
    })()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // จำค่าตั้งไว้ใช้ครั้งหน้า
  useEffect(() => {
    if (!settingsLoaded) return
    try {
      localStorage.setItem(SETTINGS_KEY, JSON.stringify({ duration, removeWinner, sound, selected: Array.from(selectedIds) }))
    } catch {}
  }, [duration, removeWinner, sound, selectedIds, settingsLoaded])

  // วัดขนาดวงล้อ (ใช้คำนวณขนาด/ตำแหน่งรูป)
  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const ro = new ResizeObserver(() => setWheelPx(el.clientWidth))
    ro.observe(el)
    setWheelPx(el.clientWidth)
    return () => ro.disconnect()
  }, [])

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement)
    document.addEventListener('fullscreenchange', onFs)
    return () => {
      document.removeEventListener('fullscreenchange', onFs)
      if (rafRef.current) cancelAnimationFrame(rafRef.current)
    }
  }, [])

  // ---------- คนบนวงล้อ ----------
  const items = useMemo(() => students.filter((s) => selectedIds.has(s.id)), [students, selectedIds])
  const n = items.length
  const itemsRef = useRef<any[]>([])
  const durationRef = useRef(duration)
  const soundRef = useRef(sound)
  itemsRef.current = items
  durationRef.current = duration
  soundRef.current = sound

  const colorOf = (i: number) => {
    let idx = i % PALETTE.length
    if (n > 1 && i === n - 1 && idx === 0) idx = 5 // ไม่ให้ชิ้นสุดท้ายสีซ้ำชิ้นแรก
    return PALETTE[idx]
  }

  // ขนาดและตำแหน่งรูปบนวงล้อ
  const innerPx = wheelPx * 0.93
  const rAvatar = (innerPx / 2) * 0.66
  const avatarPx = n > 0 ? Math.max(22, Math.min(84, ((2 * Math.PI * rAvatar) / n) * 0.88, innerPx * 0.2)) : 0
  const showName = n > 0 && n <= 12

  const applyAngle = (a: number) => {
    const el = wheelRef.current
    if (!el) return
    el.style.transform = `rotate(${a}deg)`
    el.style.setProperty('--wheel-angle', `${a}deg`)
  }
  useEffect(() => {
    applyAngle(angleRef.current)
  }, [wheelPx, n])

  // ---------- เสียง ----------
  const ensureAudio = () => {
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) audioRef.current = new AC()
    }
    audioRef.current?.resume?.()
    return audioRef.current
  }
  const beep = (freq: number, len: number, type: OscillatorType = 'square', vol = 0.04, delay = 0) => {
    if (!soundRef.current) return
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
  const flickPointer = () => {
    const el = pointerRef.current
    if (!el) return
    el.style.transition = 'none'
    el.style.transform = 'rotate(-18deg)'
    void el.offsetWidth
    el.style.transition = 'transform 130ms ease-out'
    el.style.transform = 'rotate(0deg)'
  }

  // ---------- หมุน ----------
  const spin = () => {
    const list = itemsRef.current
    if (spinningRef.current || list.length < 2) return
    ensureAudio()

    const count = list.length
    const seg = 360 / count
    const idx = randInt(count) // เลือกผู้ถูกสุ่มก่อน แล้วค่อยหมุนไปจอดที่คนนั้น
    const target = list[idx]

    const jitter = (randFloat() - 0.5) * seg * 0.7 // จอดไม่ตรงกลางเป๊ะ ดูเป็นธรรมชาติ แต่ยังอยู่ในช่องเดียวกัน
    const desired = mod(-((idx + 0.5) * seg + jitter), 360)
    const start = angleRef.current
    const delta = mod(desired - mod(start, 360), 360)
    const secs = durationRef.current
    const spins = Math.max(3, Math.round(secs * 1.1))
    const total = spins * 360 + delta
    const dur = secs * 1000
    const t0 = performance.now()
    let lastIdx = Math.floor(mod(-start, 360) / seg)
    let lastTickAt = 0

    spinningRef.current = true
    setSpinning(true)
    setWinner(null)

    const frame = (now: number) => {
      const p = Math.min(1, (now - t0) / dur)
      const eased = 1 - Math.pow(1 - p, 4) // เริ่มเร็ว ค่อยๆ ช้าลงจนหยุด
      const a = start + total * eased
      angleRef.current = a
      applyAngle(a)

      const curIdx = Math.floor(mod(-a, 360) / seg)
      if (curIdx !== lastIdx) {
        lastIdx = curIdx
        if (now - lastTickAt > 35) {
          lastTickAt = now
          beep(900 + (curIdx % 3) * 80, 0.03)
          flickPointer()
        }
      }

      if (p < 1) {
        rafRef.current = requestAnimationFrame(frame)
      } else {
        angleRef.current = start + total
        spinningRef.current = false
        setSpinning(false)
        setWinner(target)
        setHistory((h) => [target, ...h].slice(0, 12))
        ;[523, 659, 784, 1047].forEach((f, i) => beep(f, 0.22, 'triangle', 0.07, i * 0.12))
      }
    }
    rafRef.current = requestAnimationFrame(frame)
  }

  const closeWinner = (spinAgain = false) => {
    if (winner && removeWinner) {
      setSelectedIds((prev) => {
        const next = new Set(prev)
        next.delete(winner.id)
        return next
      })
    }
    setWinner(null)
    if (spinAgain) setTimeout(() => spin(), 250)
  }

  // ---------- เลือกผู้เข้าร่วม ----------
  const groups = useMemo(() => Array.from(new Set(students.map((s) => s.group_name || 'ทั่วไป'))).sort(), [students])
  const visible = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students.filter(
      (s) =>
        (groupFilter === 'ALL' || (s.group_name || 'ทั่วไป') === groupFilter) &&
        (!q || String(s.display_name || '').toLowerCase().includes(q))
    )
  }, [students, search, groupFilter])

  const toggleOne = (id: string) =>
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  const selectVisible = () => setSelectedIds((prev) => new Set([...Array.from(prev), ...visible.map((s) => s.id)]))
  const clearVisible = () =>
    setSelectedIds((prev) => {
      const next = new Set(prev)
      visible.forEach((s) => next.delete(s.id))
      return next
    })
  const selectOnlineOnly = () => {
    if (!presence) return
    const now = Date.now()
    setSelectedIds(
      new Set(
        students
          .filter((s) => {
            const t = presence[s.id] ? new Date(presence[s.id] as string).getTime() : 0
            return t > 0 && now - t < ONLINE_WINDOW_MS
          })
          .map((s) => s.id)
      )
    )
  }

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen()
    else document.documentElement.requestFullscreen?.()
  }

  // พลุกระดาษ (สร้างเฉพาะตอนมีผู้ชนะ)
  const confetti = useMemo(() => {
    if (!winner) return []
    return Array.from({ length: 56 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 0.8,
      dur: 2.6 + Math.random() * 2,
      size: 7 + Math.random() * 7,
      color: PALETTE[i % PALETTE.length],
      round: i % 3 === 0,
    }))
  }, [winner])

  const canSpin = n >= 2 && !spinning

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-100 via-purple-100 to-pink-100 pb-10">
      <style>{`
        @keyframes wheel-confetti-fall { 0% { transform: translateY(-12vh) rotate(0deg); opacity: 1; } 100% { transform: translateY(108vh) rotate(720deg); opacity: .9; } }
        @keyframes wheel-pop { 0% { transform: scale(.6); opacity: 0; } 70% { transform: scale(1.06); opacity: 1; } 100% { transform: scale(1); opacity: 1; } }
        @keyframes wheel-dot { 0%, 100% { opacity: 1; } 50% { opacity: .25; } }
      `}</style>

      <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-purple-100 px-4 sm:px-6 py-3 sticky top-0 z-20">
        <div className="max-w-6xl mx-auto flex items-center justify-between gap-3">
          <button type="button" onClick={() => router.push('/dashboard')} className="text-sm font-bold text-purple-600 hover:underline cursor-pointer">
            ← กลับหน้าหลัก
          </button>
          <h1 className="font-extrabold text-gray-800 text-base">🎡 วงล้อสุ่มเพื่อน</h1>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="px-3 py-1.5 bg-indigo-100 hover:bg-indigo-200 text-indigo-700 text-xs font-extrabold rounded-xl cursor-pointer"
          >
            {isFullscreen ? '🗗 ออกจากเต็มจอ' : '⛶ เต็มจอ'}
          </button>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 sm:px-6 mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* ===== วงล้อ ===== */}
        <section className="lg:col-span-7 flex flex-col items-center gap-5">
          <div ref={containerRef} className="relative" style={{ width: 'min(88vw, 70vh, 640px)', aspectRatio: '1 / 1' }}>
            {/* กรอบทอง + หลอดไฟ */}
            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-amber-300 via-yellow-400 to-amber-600 shadow-2xl" />
            <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full pointer-events-none z-10">
              {Array.from({ length: 28 }, (_, i) => {
                const a = (i / 28) * Math.PI * 2
                return (
                  <circle
                    key={i}
                    cx={50 + 48.3 * Math.sin(a)}
                    cy={50 - 48.3 * Math.cos(a)}
                    r="1"
                    fill={i % 2 ? '#fff7ed' : '#fef08a'}
                    style={spinning ? { animation: 'wheel-dot .5s infinite', animationDelay: i % 2 ? '0s' : '.25s' } : undefined}
                  />
                )
              })}
            </svg>

            {/* พื้นวงล้อ */}
            <div className="absolute rounded-full overflow-hidden bg-white" style={{ inset: '3.5%' }}>
              <div ref={wheelRef} className="absolute inset-0" style={{ willChange: 'transform' }}>
                <svg viewBox="0 0 100 100" className="absolute inset-0 w-full h-full">
                  {n === 1 && <circle cx="50" cy="50" r="50" fill={PALETTE[0]} />}
                  {n >= 2 &&
                    items.map((u, i) => <path key={u.id} d={wedgePath(i, n)} fill={colorOf(i)} stroke="#ffffff" strokeWidth="0.6" />)}
                </svg>

                {items.map((u, i) => {
                  const theta = (i + 0.5) * (360 / n)
                  return (
                    <div key={u.id} className="absolute left-1/2 top-1/2 w-0 h-0" style={{ transform: `rotate(${theta}deg)` }}>
                      <div
                        className="absolute flex flex-col items-center"
                        style={
                          {
                            left: 0,
                            top: 0,
                            width: avatarPx,
                            height: avatarPx,
                            '--seg': `${theta}deg`,
                            transform: `translate(-50%, calc(-50% - ${rAvatar}px)) rotate(calc(-1 * (var(--seg) + var(--wheel-angle))))`,
                            willChange: 'transform',
                          } as CSSProperties
                        }
                      >
                        <div style={{ width: avatarPx, height: avatarPx, overflow: 'visible' }}>
                          <div style={{ width: AVATAR_BASE, height: AVATAR_BASE, transform: `scale(${avatarPx / AVATAR_BASE})`, transformOrigin: 'top left' }}>
                            <AvatarDisplay user={u} size="md" />
                          </div>
                        </div>
                        {showName && (
                          <span
                            className="mt-0.5 px-1.5 rounded-full bg-white/90 text-gray-800 font-black shadow whitespace-nowrap"
                            style={{ fontSize: Math.max(9, Math.min(13, avatarPx * 0.22)), maxWidth: avatarPx * 1.7, overflow: 'hidden', textOverflow: 'ellipsis' }}
                          >
                            {u.display_name}
                          </span>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>

            {/* เข็มชี้ */}
            <div ref={pointerRef} className="absolute z-20" style={{ top: '-3.5%', left: '50%', width: '9%', marginLeft: '-4.5%', transformOrigin: '50% 22%' }}>
              <svg viewBox="0 0 40 52" className="w-full drop-shadow-lg">
                <path d="M20 52 L3 15 A18 18 0 1 1 37 15 Z" fill="#ef4444" stroke="#ffffff" strokeWidth="3" strokeLinejoin="round" />
                <circle cx="20" cy="17" r="6" fill="#ffffff" />
              </svg>
            </div>

            {/* ปุ่มกลางวง */}
            <button
              type="button"
              onClick={spin}
              disabled={!canSpin}
              className="absolute z-20 rounded-full bg-white border-4 border-amber-400 shadow-xl font-black text-purple-700 hover:scale-105 active:scale-95 disabled:opacity-60 disabled:hover:scale-100 transition cursor-pointer disabled:cursor-not-allowed"
              style={{ left: '50%', top: '50%', width: '19%', aspectRatio: '1 / 1', transform: 'translate(-50%, -50%)', fontSize: 'clamp(11px, 2.4vw, 22px)' }}
            >
              {spinning ? '...' : 'หมุน!'}
            </button>

            {n < 2 && !loading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center rounded-full bg-white/80 text-center px-[18%]">
                <p className="text-sm sm:text-base font-black text-gray-600">เลือกเพื่อนอย่างน้อย 2 คน เพื่อขึ้นวงล้อ 👉</p>
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={spin}
            disabled={!canSpin}
            className="px-10 py-4 rounded-3xl bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-600 hover:to-orange-600 disabled:opacity-40 disabled:cursor-not-allowed text-white text-lg font-black shadow-xl transition cursor-pointer"
          >
            {spinning ? '🎡 กำลังหมุน...' : `🎲 สุ่มเลย! (${n} คน)`}
          </button>

          {history.length > 0 && (
            <div className="w-full max-w-xl bg-white/80 rounded-2xl border border-purple-100 px-4 py-3">
              <p className="text-xs font-black text-gray-600 mb-2">🏅 คนที่ถูกสุ่มแล้ว (ล่าสุดก่อน)</p>
              <div className="flex flex-wrap gap-1.5">
                {history.map((h, i) => (
                  <span key={i} className="px-2.5 py-1 bg-amber-100 text-amber-800 text-xs font-extrabold rounded-full">
                    {i + 1}. {h.display_name}
                  </span>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* ===== ตั้งค่า ===== */}
        <section className="lg:col-span-5 space-y-4">
          <div className="bg-white/95 rounded-3xl shadow-sm border border-purple-100 p-4 space-y-4">
            <h2 className="text-sm font-black text-gray-800">⚙️ ตั้งค่าวงล้อ</h2>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-extrabold text-gray-700">⏱️ เวลาหมุน</span>
                <span className="text-xs font-black text-purple-700">{duration} วินาที</span>
              </div>
              <input
                type="range"
                min={2}
                max={20}
                step={1}
                value={duration}
                disabled={spinning}
                onChange={(e) => setDuration(Number(e.target.value))}
                className="w-full accent-purple-600 cursor-pointer"
              />
              <div className="flex gap-1.5">
                {[3, 5, 8, 12].map((s) => (
                  <button
                    key={s}
                    type="button"
                    disabled={spinning}
                    onClick={() => setDuration(s)}
                    className={`flex-1 py-1.5 rounded-lg text-xs font-extrabold cursor-pointer ${
                      duration === s ? 'bg-purple-600 text-white' : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {s} วิ
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer">
              <input type="checkbox" checked={removeWinner} onChange={(e) => setRemoveWinner(e.target.checked)} className="w-4 h-4 accent-purple-600 cursor-pointer" />
              เอาคนที่ถูกสุ่มแล้วออกจากวงล้อ (รอบต่อไปไม่ซ้ำคนเดิม)
            </label>
            <label className="flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer">
              <input type="checkbox" checked={sound} onChange={(e) => setSound(e.target.checked)} className="w-4 h-4 accent-purple-600 cursor-pointer" />
              🔊 เปิดเสียงตอนหมุนและเฉลย
            </label>
          </div>

          <div className="bg-white/95 rounded-3xl shadow-sm border border-purple-100 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-black text-gray-800">👥 ใครอยู่บนวงล้อ</h2>
              <span className="text-xs font-black text-purple-700">
                เลือกแล้ว {n}/{students.length} คน
              </span>
            </div>
            {n > 30 && <p className="text-[11px] font-bold text-amber-600">⚠️ มากกว่า 30 คน รูปจะเล็กและอาจกระตุกบนเครื่องรุ่นเก่า แนะนำแบ่งเป็นกลุ่ม</p>}

            <div className="flex gap-2">
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="ค้นหาชื่อ"
                className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold outline-none focus:ring-2 focus:ring-purple-400"
              />
              <select
                value={groupFilter}
                onChange={(e) => setGroupFilter(e.target.value)}
                className="px-2 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer"
              >
                <option value="ALL">ทุกกลุ่ม</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button type="button" disabled={spinning} onClick={selectVisible} className="px-3 py-1.5 bg-emerald-100 hover:bg-emerald-200 text-emerald-700 text-xs font-extrabold rounded-lg cursor-pointer">
                ✓ เลือกที่เห็นทั้งหมด
              </button>
              <button type="button" disabled={spinning} onClick={clearVisible} className="px-3 py-1.5 bg-rose-100 hover:bg-rose-200 text-rose-700 text-xs font-extrabold rounded-lg cursor-pointer">
                ✕ ล้างที่เห็น
              </button>
              {presence && (
                <button type="button" disabled={spinning} onClick={selectOnlineOnly} className="px-3 py-1.5 bg-sky-100 hover:bg-sky-200 text-sky-700 text-xs font-extrabold rounded-lg cursor-pointer">
                  🟢 เฉพาะที่ออนไลน์
                </button>
              )}
            </div>

            <div className="max-h-[38vh] overflow-y-auto space-y-1 pr-1">
              {loading && <p className="text-xs font-bold text-gray-400 text-center py-4">⏳ กำลังโหลดรายชื่อ...</p>}
              {!loading && visible.length === 0 && <p className="text-xs font-bold text-gray-400 text-center py-4">ไม่พบรายชื่อ</p>}
              {visible.map((s) => {
                const on = selectedIds.has(s.id)
                return (
                  <label
                    key={s.id}
                    className={`flex items-center gap-2.5 rounded-xl border px-2.5 py-1.5 cursor-pointer transition ${
                      on ? 'bg-purple-50 border-purple-300' : 'bg-gray-50 border-gray-100 opacity-70'
                    }`}
                  >
                    <input type="checkbox" checked={on} disabled={spinning} onChange={() => toggleOne(s.id)} className="w-4 h-4 accent-purple-600 cursor-pointer" />
                    <AvatarDisplay user={s} size="xs" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-black text-gray-800 truncate">{s.display_name}</span>
                      <span className="block text-[10px] font-bold text-gray-400 truncate">{s.group_name || 'ทั่วไป'}</span>
                    </span>
                  </label>
                )
              })}
            </div>
          </div>
        </section>
      </main>

      {/* ===== แสดงความยินดี ===== */}
      {winner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 overflow-hidden">
          {confetti.map((c, i) => (
            <span
              key={i}
              className="absolute top-0 pointer-events-none"
              style={{
                left: `${c.left}%`,
                width: c.size,
                height: c.round ? c.size : c.size * 0.5,
                background: c.color,
                borderRadius: c.round ? '50%' : 2,
                animation: `wheel-confetti-fall ${c.dur}s ${c.delay}s linear infinite`,
              }}
            />
          ))}

          <div
            className="relative bg-white rounded-3xl p-7 max-w-sm w-full text-center shadow-2xl border-4 border-amber-300 space-y-3"
            style={{ animation: 'wheel-pop .55s ease-out' }}
          >
            <div className="text-5xl">🎉</div>
            <h2 className="text-xl font-black text-gray-800">ยินดีด้วย!</h2>
            <div className="flex justify-center">
              <AvatarDisplay user={winner} size="xl" view="full" animate />
            </div>
            <p className="text-2xl font-black text-purple-700 break-words">{winner.display_name}</p>
            {winner.group_name && <p className="text-xs font-bold text-gray-400">{winner.group_name}</p>}
            <p className="text-sm font-bold text-amber-700">ถึงตาของคุณแล้ว! ออกมาทำแบบฝึกหัดให้เพื่อนดูกันเลย 🌟</p>

            <div className="flex gap-2 pt-1">
              <button
                type="button"
                onClick={() => closeWinner(false)}
                className="flex-1 py-3 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-black cursor-pointer"
              >
                {removeWinner ? '✅ ตกลง (เอาออกจากวง)' : '✅ ตกลง'}
              </button>
              <button
                type="button"
                onClick={() => closeWinner(true)}
                className="flex-1 py-3 rounded-2xl bg-amber-100 hover:bg-amber-200 text-amber-800 text-sm font-black cursor-pointer"
              >
                🔁 สุ่มต่อ
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
