'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { THEMES, fireConfetti, isSafePath, type AnnouncementItem } from '@/lib/announcements'

// 📣 ประกาศป๊อปอัปแบบตื่นตาตื่นใจ
//  - AnnouncementCard  : ตัวการ์ด (ใช้ทั้งในป๊อปอัปของเด็ก และตัวอย่างในหน้าแอดมิน)
//  - AnnouncementPopup : วางที่หน้า Dashboard ดึงประกาศที่ต้องแสดงมาเรียงต่อกัน (สูงสุด 3 ชิ้น)
//  - เคารพผู้ใช้ที่ตั้งค่าลดแอนิเมชันในเครื่อง (ไม่เด้ง ไม่ลอย ไม่ยิงคอนเฟตติ)

export function AnnouncementStyles() {
  return (
    <style>{`
      @keyframes kc-ann-in { 0% { opacity:0; transform: scale(.5) translateY(40px) rotate(-4deg); } 60% { opacity:1; transform: scale(1.06) translateY(-6px) rotate(1deg); } 100% { opacity:1; transform:none; } }
      @keyframes kc-ann-bob { 0%,100% { transform: translateY(0) rotate(-6deg) scale(1); } 50% { transform: translateY(-12px) rotate(6deg) scale(1.08); } }
      @keyframes kc-ann-float { 0% { transform: translateY(0) rotate(0deg); opacity:0; } 15% { opacity:.9; } 100% { transform: translateY(-520px) rotate(40deg); opacity:0; } }
      @keyframes kc-ann-pulse { 0%,100% { transform: scale(1); box-shadow: 0 0 0 0 rgba(255,255,255,.75); } 50% { transform: scale(1.04); box-shadow: 0 0 0 14px rgba(255,255,255,0); } }
      @keyframes kc-ann-shine { 0% { transform: translateX(-130%) skewX(-20deg); } 60%,100% { transform: translateX(380%) skewX(-20deg); } }
      @keyframes kc-ann-fade { from { opacity:0; } to { opacity:1; } }
      @keyframes kc-ann-glow { 0%,100% { opacity:.45; transform: scale(1); } 50% { opacity:.85; transform: scale(1.18); } }
      @media (prefers-reduced-motion: reduce) { .kc-ann-anim { animation: none !important; } }
    `}</style>
  )
}

// ตำแหน่งอีโมจิที่ลอยอยู่เบื้องหลัง (กำหนดตายตัว ไม่สุ่ม เพื่อไม่ให้หน้าจอกระพริบตอนเรนเดอร์ซ้ำ)
const FLOATS = [
  { left: 6, size: 26, delay: 0, dur: 7 },
  { left: 18, size: 20, delay: 2.2, dur: 6 },
  { left: 30, size: 30, delay: 4.1, dur: 8 },
  { left: 44, size: 22, delay: 1.1, dur: 6.5 },
  { left: 57, size: 28, delay: 3.3, dur: 7.5 },
  { left: 69, size: 20, delay: 0.6, dur: 6 },
  { left: 80, size: 30, delay: 2.8, dur: 8 },
  { left: 91, size: 24, delay: 4.6, dur: 7 },
]

type CardItem = Pick<AnnouncementItem, 'title' | 'body' | 'hero_emoji' | 'theme' | 'cta_label' | 'cta_path'>

export function AnnouncementCard({
  item,
  step,
  preview,
  onCta,
  onLater,
}: {
  item: CardItem
  step?: { index: number; total: number }
  preview?: boolean
  onCta?: () => void
  onLater?: () => void
}) {
  const theme = THEMES[item.theme] || THEMES.monster
  const hasCta = !!item.cta_label && isSafePath(item.cta_path)
  const heroSize = Array.from(item.hero_emoji || '').length > 2 ? 52 : 84

  return (
    <div
      className="kc-ann-anim relative w-full max-w-sm rounded-[2rem] overflow-hidden text-white shadow-2xl"
      style={{ background: theme.bg, animation: preview ? undefined : 'kc-ann-in .6s cubic-bezier(.34,1.56,.64,1) both' }}
      role="dialog"
      aria-modal={preview ? undefined : true}
      aria-label={item.title}
    >
      {/* อีโมจิลอยเบื้องหลัง */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden" aria-hidden>
        {FLOATS.map((f, i) => (
          <span
            key={i}
            className="kc-ann-anim absolute"
            style={{
              left: `${f.left}%`,
              bottom: -30,
              fontSize: f.size,
              animation: `kc-ann-float ${f.dur}s ${f.delay}s linear infinite`,
            }}
          >
            {theme.floats[i % theme.floats.length]}
          </span>
        ))}
      </div>

      <div className="relative px-6 pt-7 pb-6 text-center space-y-4">
        <span className="kc-ann-anim inline-block px-4 py-1 rounded-full bg-white/25 backdrop-blur text-[11px] font-black tracking-wide" style={{ animation: 'kc-ann-pulse 2.4s ease-in-out infinite' }}>
          ✨ ประกาศใหม่!
        </span>

        <div className="relative flex items-center justify-center h-28">
          <div
            className="kc-ann-anim absolute w-36 h-36 rounded-full"
            style={{ background: 'radial-gradient(circle, rgba(255,255,255,.65) 0%, rgba(255,255,255,0) 70%)', animation: 'kc-ann-glow 2.4s ease-in-out infinite' }}
          />
          <div className="kc-ann-anim relative leading-none" style={{ fontSize: heroSize, animation: 'kc-ann-bob 2.2s ease-in-out infinite' }}>
            {item.hero_emoji}
          </div>
        </div>

        <h2 className="text-2xl font-black leading-tight" style={{ textShadow: '0 2px 10px rgba(0,0,0,.25)' }}>
          {item.title || 'หัวข้อประกาศ'}
        </h2>
        {item.body && <p className="text-sm font-bold text-white/95 leading-relaxed whitespace-pre-wrap break-words">{item.body}</p>}

        <div className="pt-2 space-y-2">
          <button
            type="button"
            onClick={hasCta ? onCta : onLater}
            autoFocus={!preview}
            className="kc-ann-anim relative overflow-hidden w-full py-3.5 rounded-2xl bg-white text-base font-black shadow-xl cursor-pointer active:scale-95 transition-transform"
            style={{ color: theme.btn, animation: 'kc-ann-pulse 1.8s ease-in-out infinite' }}
          >
            <span
              className="kc-ann-anim absolute inset-y-0 left-0 w-1/4 pointer-events-none"
              style={{ background: 'linear-gradient(90deg, transparent, rgba(251,191,36,.55), transparent)', animation: 'kc-ann-shine 2.6s ease-in-out infinite' }}
              aria-hidden
            />
            <span className="relative">{hasCta ? `${item.cta_label} 🚀` : 'รับทราบ! 👍'}</span>
          </button>
          {hasCta && (
            <button type="button" onClick={onLater} className="w-full py-2.5 rounded-2xl bg-white/20 hover:bg-white/30 text-sm font-extrabold cursor-pointer transition">
              ไว้ทีหลัง
            </button>
          )}
        </div>

        {step && step.total > 1 && (
          <div className="flex items-center justify-center gap-1.5 pt-1" aria-label={`ประกาศ ${step.index + 1} จาก ${step.total}`}>
            {Array.from({ length: step.total }).map((_, i) => (
              <span key={i} className={`h-2 rounded-full transition-all ${i === step.index ? 'w-6 bg-white' : 'w-2 bg-white/50'}`} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// กัน "ทุกครั้งที่เข้าสู่ระบบ" ไม่ให้เด้งซ้ำทุกครั้งที่กลับมาหน้า Dashboard ในรอบการใช้งานเดียว
const SESSION_KEY = 'kidscoddy_ann_session'
const readSession = (): string[] => {
  try {
    return JSON.parse(sessionStorage.getItem(SESSION_KEY) || '[]')
  } catch {
    return []
  }
}
const addSession = (id: string) => {
  try {
    sessionStorage.setItem(SESSION_KEY, JSON.stringify([...new Set([...readSession(), id])]))
  } catch {
    /* ไม่เป็นไร */
  }
}

export default function AnnouncementPopup({ me }: { me: any }) {
  const router = useRouter()
  const [items, setItems] = useState<AnnouncementItem[]>([])
  const [idx, setIdx] = useState(0)
  const [open, setOpen] = useState(false)
  const shownRef = useRef<Set<string>>(new Set())
  const uid: string | null = me?.id && me.role !== 'admin' ? me.id : null
  const current = open ? items[idx] : undefined

  // ดึงประกาศที่ต้องแสดง
  useEffect(() => {
    if (!uid) return
    let cancelled = false
    ;(async () => {
      const { data, error } = await supabase.rpc('announcement_pending', { p_user_id: uid })
      if (cancelled || error || !data?.ok) return
      const doneInSession = readSession()
      const list: AnnouncementItem[] = (data.items || []).filter(
        (i: AnnouncementItem) => !(i.frequency === 'every_login' && doneInSession.includes(i.id))
      )
      if (list.length > 0) {
        setItems(list)
        setIdx(0)
        setOpen(true)
      }
    })()
    return () => {
      cancelled = true
    }
  }, [uid])

  // ชิ้นที่กำลังแสดง: บันทึกว่าเห็นแล้ว + คอนเฟตติ
  useEffect(() => {
    if (!current || !uid || shownRef.current.has(current.id)) return
    shownRef.current.add(current.id)
    if (current.frequency === 'every_login') addSession(current.id)
    // supabase.rpc() เป็น lazy ต้องมี .then() ถึงจะยิงจริง
    supabase.rpc('announcement_mark_seen', { p_user_id: uid, p_announcement_id: current.id }).then(
      () => {},
      () => {}
    )
    fireConfetti()
  }, [current, uid])

  // ล็อกการเลื่อนหน้าเว็บด้านหลัง + กด Esc เพื่อปิด
  useEffect(() => {
    if (!open) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = prev
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!current) return null

  const next = () => (idx + 1 < items.length ? setIdx(idx + 1) : setOpen(false))
  const goCta = () => {
    const path = current.cta_path
    setOpen(false)
    if (isSafePath(path)) router.push(path)
  }

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm"
      style={{ animation: 'kc-ann-fade .3s ease-out both' }}
      onClick={() => setOpen(false)}
    >
      <AnnouncementStyles />
      <div key={current.id} onClick={(e) => e.stopPropagation()} className="w-full flex justify-center">
        <AnnouncementCard item={current} step={{ index: idx, total: items.length }} onCta={goCta} onLater={next} />
      </div>
    </div>
  )
}
