'use client'

/**
 * app/blaster/page.tsx — MATH BLASTER 3D: แผนที่ด่าน • ตั้งค่า • เล่น • สรุปผล
 * (รูปแบบเดียวกับ /quests และ /kitchen: AdventureMap + หน้าต่างรายละเอียด + โลโก้ผู้พิชิต + รางวัลครั้งแรก + admin ตั้งรางวัล)
 * เอนจินเกมอยู่ที่ components/blaster/BlasterGame.tsx · ฐานข้อมูลที่ blaster.sql
 */

import { useEffect, useRef, useState } from 'react'
import dynamic from 'next/dynamic'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { CompletedAvatarsBadge } from '@/components/AvatarDisplay'
import { CoinIcon } from '@/components/CoinIcon'
import AdventureMap from '@/components/AdventureMap'
import { CountUp, RaceStyles, ResultConfetti } from '@/components/MonsterRace'
import { FINGER_COLOR, FINGER_TH, KEY_FINGER, SECTORS, codexText, type GuideMode, type SortieStats } from '@/lib/blaster/content'

const BlasterGame = dynamic(() => import('@/components/blaster/BlasterGame'), { ssr: false })

type View = 'hub' | 'play' | 'result'
interface Prefs { guide: GuideMode | 'auto'; practice: boolean; sound: boolean; reduceMotion: boolean }
const PREFS0: Prefs = { guide: 'auto', practice: false, sound: true, reduceMotion: false }
const GUIDE_LABEL: Record<string, string> = { auto: 'ตามด่าน', full: 'แป้งเต็ม', dim: 'แป้นจาง', off: 'ซ่อนแป้น (Blind)' }

export default function BlasterPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [sectors, setSectors] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [view, setView] = useState<View>('hub')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [prefs, setPrefs] = useState<Prefs>(PREFS0)
  const [playing, setPlaying] = useState<any>(null)
  const [runKey, setRunKey] = useState(0)
  const [result, setResult] = useState<any>(null)
  const [saving, setSaving] = useState(false)
  const [rewardEdit, setRewardEdit] = useState<Record<number, { coin: string; xp: string }>>({})
  const [adminMsg, setAdminMsg] = useState('')
  const [track, setTrack] = useState<'academy' | 'math'>('academy')
  const trackInit = useRef(false)

  const isAdmin = student?.role === 'admin'

  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    setStudent(u)
    try {
      const raw = localStorage.getItem('blaster_prefs')
      const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      setPrefs({ ...PREFS0, reduceMotion: !!reduce, ...(raw ? JSON.parse(raw) : {}) })
    } catch { /* ใช้ค่าเริ่มต้น */ }
    loadHub(u.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const savePrefs = (p: Prefs) => {
    setPrefs(p)
    try { localStorage.setItem('blaster_prefs', JSON.stringify(p)) } catch { /* ignore */ }
  }

  const loadHub = async (uid: string) => {
    setLoading(true)
    setError('')
    try {
      const r = await supabase.rpc('blaster_list_sectors', { p_user_id: uid })
      if (r.error) throw r.error
      if (!r.data?.ok) throw new Error(r.data?.error || 'load_failed')
      const list: any[] = r.data.sectors || []
      setSectors(list)
      if (!trackInit.current) {
        trackInit.current = true
        const ac = list.filter((x) => x.track === 'academy')
        if (ac.length > 0 && ac.every((x) => x.progress?.passes > 0)) setTrack('math')
      }
    } catch (err: any) {
      setError('โหลดด่านไม่สำเร็จ: ' + (err?.message || '') + ' (ต้องรัน blaster.sql ในฐานข้อมูลก่อน)')
    } finally {
      setLoading(false)
    }
  }

  const saveReward = async (s: any) => {
    if (!student) return
    const e = rewardEdit[s.id] || { coin: String(s.reward_coin ?? 0), xp: String(s.reward_xp ?? 0) }
    const coin = parseInt(e.coin, 10)
    const xp = parseInt(e.xp, 10)
    if (!(coin >= 0) || !(xp >= 0)) return setAdminMsg('กรอก coin และ XP เป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป')
    const { data, error: er } = await supabase.rpc('admin_blaster_set_reward', { p_admin_id: student.id, p_sector_id: s.id, p_coin: coin, p_xp: xp })
    if (er || !data?.ok) return setAdminMsg('บันทึกไม่สำเร็จ: ' + (er?.message || data?.error || ''))
    setAdminMsg(`บันทึกแล้ว: "${s.title}" = ${coin} coin / ${xp} XP`)
    loadHub(student.id)
  }

  const startPlay = (s: any) => {
    const cfg = SECTORS[s.slug]
    if (!cfg) return setError('ไม่พบเนื้อหาของด่านนี้ในโค้ดเกม (lib/blaster/content.ts)')
    setSelectedId(null)
    setPlaying({ row: s, cfg })
    setResult(null)
    setRunKey((k) => k + 1)
    setView('play')
  }

  const onFinish = async (stats: SortieStats, failed: boolean, codexTexts: Record<string, string>) => {
    if (!playing || !student) return
    setSaving(true)
    setView('result')
    let res: any = null
    let err = ''
    try {
      const r = await supabase.rpc('blaster_finish_sortie', { p_user_id: student.id, p_sector_id: playing.row.id, p_stats: stats })
      if (r.error) throw r.error
      res = r.data
      if (!res?.ok) err = res?.error === 'locked' ? 'ด่านนี้ยังไม่ปลดล็อก ต้องผ่านด่านก่อนหน้าก่อน' : res?.error === 'implausible' ? 'สถิติผิดปกติ ระบบจึงไม่บันทึก ลองเล่นใหม่อีกครั้ง' : 'บันทึกผลไม่สำเร็จ: ' + (res?.error || '')
    } catch (e: any) {
      err = 'บันทึกผลไม่สำเร็จ: ' + (e?.message || '')
    }
    const total = stats.hits + stats.concept + stats.typo + (stats.miss || 0)
    const local = {
      accuracy: total ? Math.round((100 * stats.hits) / total) : 0,
      insight: stats.wave_hits + stats.concept ? Math.round((100 * stats.wave_hits) / (stats.wave_hits + stats.concept)) : 0,
      cpm: Math.round(stats.hits / Math.max(stats.duration_ms / 60000, 0.05)),
    }
    setResult({
      failed, err, stats, codexTexts,
      passed: !!res?.ok && res.passed,
      stars: res?.stars ?? 0,
      accuracy: res?.ok ? res.accuracy : local.accuracy,
      insight: res?.ok ? res.insight : local.insight,
      cpm: res?.ok ? res.cpm : local.cpm,
      first: !!res?.first_time,
      rc: res?.reward_coin || 0,
      rx: res?.reward_xp || 0,
      rewardOk: res?.reward_ok !== false,
      weak: res?.weak_keys || [],
      minAcc: res?.min_accuracy ?? playing.row.min_accuracy,
    })
    if (res?.ok && res.first_time && res.reward_ok !== false) {
      try {
        const raw = localStorage.getItem('kidscoddy_user')
        if (raw) {
          const u = JSON.parse(raw)
          u.coins = (u.coins || 0) + (res.reward_coin || 0)
          u.xp = (u.xp || 0) + (res.reward_xp || 0)
          u.level = Math.floor(u.xp / 50) + 1
          localStorage.setItem('kidscoddy_user', JSON.stringify(u))
          setStudent(u)
        }
      } catch { /* ignore */ }
    }
    setSaving(false)
    loadHub(student.id)
  }

  const styles = (
    <>
      <RaceStyles />
      <style>{`@keyframes bl-pop{0%{transform:scale(.7);opacity:0}60%{transform:scale(1.06);opacity:1}100%{transform:scale(1)}}`}</style>
    </>
  )

  /* ───────── เล่น ───────── */
  if (view === 'play' && playing) {
    const guide: GuideMode = prefs.guide === 'auto' ? playing.cfg.guide : prefs.guide
    return (
      <BlasterGame
        key={runKey}
        sector={playing.cfg}
        practice={prefs.practice}
        guide={guide}
        sound={prefs.sound}
        reduceMotion={prefs.reduceMotion}
        onFinish={onFinish}
        onExit={() => {
          setView('hub')
          setPlaying(null)
        }}
      />
    )
  }

  /* ───────── สรุปผล ───────── */
  if (view === 'result' && playing) {
    const r = result
    const isAcademy = playing.row.track === 'academy'
    const next = sectors.find((s) => s.track === playing.row.track && s.no === playing.row.no + 1)
    const mathNext = isAcademy ? sectors.find((s) => s.requires_slug === playing.row.slug && s.unlocked && !s.progress?.passes) : null
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 flex items-center justify-center p-4 text-white">
        {styles}
        {r?.passed && <ResultConfetti active count={r.stars >= 3 ? 70 : 40} />}
        <div className="w-full max-w-md rounded-[2rem] bg-slate-900 border-4 border-cyan-400/70 p-6 space-y-4 text-center shadow-2xl" style={{ animation: 'bl-pop .5s ease-out' }}>
          {!r || saving ? (
            <p className="py-10 text-sm font-black text-cyan-200">กำลังบันทึกผล…</p>
          ) : (
            <>
              <div className="text-5xl">{r.passed ? '🏆' : r.failed ? '🛠️' : '🎯'}</div>
              <h2 className="text-xl font-black">{r.passed ? (isAcademy ? 'ผ่านบทเรียนนี้แล้ว!' : 'พิชิต Sector นี้แล้ว!') : r.failed ? 'ซ่อมสถานี แล้วไปต่อกัน' : 'เกือบผ่านแล้ว!'}</h2>
              <p className="text-xs font-bold text-cyan-300">{playing.row.title}</p>
              <div className="text-4xl tracking-widest">
                {[1, 2, 3].map((n) => (
                  <span key={n} className={n <= r.stars ? '' : 'grayscale opacity-25'}>⭐</span>
                ))}
              </div>

              <div className={`grid ${isAcademy ? 'grid-cols-2' : 'grid-cols-3'} gap-2`}>
                <div className="rounded-2xl bg-slate-800 p-2">
                  <p className="text-[10px] font-bold text-slate-400">แม่นยำ (ต้อง ≥ {r.minAcc}%)</p>
                  <p className="text-xl font-black text-emerald-300"><CountUp to={r.accuracy} ms={800} />%</p>
                </div>
                {!isAcademy && (
                  <div className="rounded-2xl bg-slate-800 p-2">
                    <p className="text-[10px] font-bold text-slate-400">เข้าใจกฎ</p>
                    <p className="text-xl font-black text-fuchsia-300"><CountUp to={r.insight} ms={800} />%</p>
                  </div>
                )}
                <div className="rounded-2xl bg-slate-800 p-2">
                  <p className="text-[10px] font-bold text-slate-400">ตัวอักษร/นาที</p>
                  <p className="text-xl font-black text-amber-300"><CountUp to={r.cpm} ms={800} /></p>
                </div>
              </div>

              <div className="rounded-2xl bg-slate-800 px-3 py-2 text-left text-xs font-bold space-y-1">
                <p>
                  ⌨️ พิมพ์พลาด (ปุ่มไม่ตรงเป้า): <span className="text-rose-300">{r.stats.typo}</span> ครั้ง
                </p>
                {r.stats.miss > 0 && (
                  <p>
                    💨 ปีศาจหลุดมา: <span className="text-rose-300">{r.stats.miss}</span> ตัว
                  </p>
                )}
                {!isAcademy && (
                  <p>
                    🧠 ตอบ/ยิงผิดกฎ: <span className="text-rose-300">{r.stats.concept}</span> ครั้ง
                  </p>
                )}
                {r.stats.pred_total > 0 && (
                  <p>
                    🔮 ทำนายถูก: <span className="text-cyan-300">{r.stats.pred_correct}/{r.stats.pred_total}</span>
                  </p>
                )}
                <p>
                  🔥 คอมโบสูงสุด: <span className="text-amber-300">{r.stats.max_combo}</span>
                </p>
              </div>

              {r.weak.length > 0 && (
                <div className="rounded-2xl bg-slate-800 px-3 py-2 text-left space-y-1.5">
                  <p className="text-[11px] font-black text-slate-300">ปุ่มที่ควรฝึกเพิ่ม</p>
                  <div className="flex flex-wrap gap-2">
                    {r.weak.map((w: any) => (
                      <span key={w.k} className="flex items-center gap-1.5 text-[11px] font-bold text-slate-200">
                        <span className={`inline-block w-6 h-6 rounded-md text-center leading-6 font-black uppercase text-slate-900 ${FINGER_COLOR[KEY_FINGER[w.k]] || 'bg-slate-300'}`}>{w.k}</span>
                        {FINGER_TH[KEY_FINGER[w.k]] || ''} (พลาด {w.m})
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {r.stats.codex.length > 0 && (
                <div className="rounded-2xl bg-indigo-950 border border-indigo-500/40 px-3 py-2 text-left space-y-1">
                  <p className="text-[11px] font-black text-indigo-200">📖 ค้นพบใหม่ในสมุดอสูร</p>
                  {r.stats.codex.map((id: string) => (
                    <p key={id} className="text-xs font-bold text-slate-100">• {r.codexTexts[id] || codexText(id)}</p>
                  ))}
                </div>
              )}

              {r.first ? (
                <div className="rounded-2xl bg-amber-500/15 border-2 border-amber-400 p-3 space-y-1">
                  <p className="text-sm font-black text-amber-300">🎁 พิชิตครั้งแรก! ได้รับรางวัล</p>
                  <p className="text-lg font-black text-orange-300">🪙 +{r.rc} coin &nbsp; ✨ +{r.rx} XP</p>
                  {!r.rewardOk && <p className="text-[11px] font-black text-rose-300">บันทึกรางวัลยังไม่สำเร็จ ลองเล่นอีกครั้ง หรือแจ้งครูนะ</p>}
                </div>
              ) : r.passed ? (
                <p className="rounded-2xl bg-sky-500/15 border border-sky-400/50 px-3 py-2 text-xs font-black text-sky-200">📚 นี่คือการทบทวน ไม่ได้ coin/XP เพิ่ม แต่สถิติดีที่สุดถูกบันทึกแล้ว</p>
              ) : (
                <p className="rounded-2xl bg-slate-800 px-3 py-2 text-xs font-bold text-slate-300">ผ่านเมื่อแม่นยำ ≥ {r.minAcc}% และเก็บคลื่นได้ครบ (เกราะต้องไม่หมด) ลองใหม่ได้เสมอ ไม่ถูกหักอะไร</p>
              )}
              {r.err && <p className="text-[11px] font-bold text-rose-300">{r.err}</p>}

              <div className="flex flex-col gap-2 pt-1">
                {r.passed && mathNext && (
                  <button type="button" onClick={() => { setTrack('math'); setView('hub'); setSelectedId(mathNext.id) }} className="py-3 rounded-2xl bg-gradient-to-br from-fuchsia-500 to-indigo-500 text-sm font-black shadow cursor-pointer">
                    🎯 ไปด่านคณิตที่ใช้ปุ่มนี้: {mathNext.title}
                  </button>
                )}
                {r.passed && next && (
                  <button
                    type="button"
                    onClick={() => {
                      setView('hub')
                      setSelectedId(next.id)
                    }}
                    className="py-3 rounded-2xl bg-gradient-to-br from-cyan-500 to-indigo-500 text-sm font-black shadow cursor-pointer"
                  >
                    ➡️ ไป {next.title}
                  </button>
                )}
                <button type="button" onClick={() => startPlay(playing.row)} className="py-2.5 rounded-2xl bg-amber-400 text-slate-900 text-sm font-black cursor-pointer">
                  🔁 เล่นด่านนี้อีกครั้ง
                </button>
                <button type="button" onClick={() => setView('hub')} className="py-2.5 rounded-2xl bg-slate-700 hover:bg-slate-600 text-xs font-black cursor-pointer">
                  กลับแผนที่
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    )
  }

  /* ───────── แผนที่ด่าน ───────── */
  const myStars: Record<string, { stars: number }> = {}
  const clearedBy: Record<string, any[]> = {}
  const tsec = sectors.filter((s) => s.track === track)
  const stages = tsec.map((s) => {
    const pr = s.progress
    if (pr?.first_pass_at) myStars[String(s.id)] = { stars: Math.max(1, pr.stars || 1) }
    clearedBy[String(s.id)] = [...(s.conquerors || [])].sort((a: any, b: any) => (b.coinsEarned || 0) - (a.coinsEarned || 0))
    return {
      id: s.id, name: s.title, emoji: !s.unlocked ? '🔒' : s.track === 'academy' ? '⌨️' : '🎯', min_player_level: 0, wins: pr?.first_pass_at ? 1 : 0,
      reward_coins: s.reward_coin || 0, reward_xp: s.reward_xp || 0, is_boss: s.no === tsec.length,
      progress: { done: pr?.passes > 0 ? 1 : 0, total: 1 },
    }
  })
  const currentId = tsec.find((s) => s.unlocked && !s.progress?.first_pass_at)?.id ?? null
  const sel = sectors.find((s) => s.id === selectedId) || null
  const selPr = sel?.progress
  const selDone = !!selPr?.first_pass_at
  const edit = sel ? rewardEdit[sel.id] || { coin: String(sel.reward_coin ?? 0), xp: String(sel.reward_xp ?? 0) } : { coin: '0', xp: '0' }
  const selCfg = sel ? SECTORS[sel.slug] : null

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 pb-12 text-white">
      {styles}
      <header className="bg-slate-900/80 backdrop-blur-md border-b border-cyan-500/30 px-6 py-4 sticky top-0 z-30">
        <div className="w-full flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-cyan-500 to-indigo-500 flex items-center justify-center text-lg shadow-md shadow-cyan-900">🎯</div>
            <div>
              <h1 className="font-extrabold text-base">MATH BLASTER 3D</h1>
              <p className="text-xs text-cyan-300 font-bold">ป้อมปืนเลเซอร์พิชิตอสูรคณิตศาสตร์ • ฝึกพิมพ์สัมผัส</p>
            </div>
          </div>
          <button type="button" onClick={() => router.push('/dashboard')} className="px-4 py-2 bg-slate-700 hover:bg-slate-600 text-xs font-extrabold rounded-xl transition cursor-pointer">
            🏠 กลับหน้าหลัก
          </button>
        </div>
      </header>

      <main className="w-full max-w-[1000px] mx-auto px-2 sm:px-4 mt-4 sm:mt-6 space-y-3">
        {error && <p className="rounded-2xl bg-rose-900/50 border border-rose-500 px-4 py-3 text-xs font-bold text-rose-200">{error}</p>}
        {adminMsg && <p className="rounded-2xl bg-sky-900/50 border border-sky-500 px-4 py-3 text-xs font-bold text-sky-200">{adminMsg}</p>}
        <div className="flex gap-2 justify-center">
          {([['academy', '⌨️ โรงเรียนนักบิน (ฝึกพิมพ์)'], ['math', '🎯 ภารกิจคณิต']] as const).map(([k, label]) => (
            <button key={k} type="button" onClick={() => setTrack(k)} className={`px-4 py-2 rounded-2xl text-xs font-black border-2 cursor-pointer transition ${track === k ? 'bg-cyan-500 border-cyan-300 text-slate-900' : 'bg-slate-800 border-slate-600 text-slate-300'}`}>
              {label}
            </button>
          ))}
        </div>
        {track === 'academy' && <p className="text-center text-[11px] font-bold text-cyan-200">เริ่มจากศูนย์: ฝึกวางนิ้วและพิมพ์ทีละปุ่ม ไม่มีคณิตศาสตร์ • ผ่านบทไหน ปลดล็อกด่านคณิตที่ใช้ปุ่มนั้น</p>}
        {loading ? (
          <p className="text-center text-sm font-bold text-slate-400 py-10">กำลังโหลด…</p>
        ) : tsec.length === 0 ? (
          !error && <p className="text-center text-sm font-bold text-slate-400 py-10">ยังไม่มีด่านในตอนนี้</p>
        ) : (
          <AdventureMap key={track} responsive strictPath compact currentId={currentId} stages={stages} level={student?.level ?? 1} student={student} stars={myStars} clearedBy={clearedBy} onSelect={(s: any) => setSelectedId(s.id)} />
        )}
        <p className="text-center text-[11px] font-bold text-slate-400">🎁 รับ coin และ XP เฉพาะการผ่านครั้งแรกของแต่ละด่าน • เล่นซ้ำคือการทบทวน • ตอนเล่นใช้แป้นพิมพ์อย่างเดียว</p>
      </main>

      {sel && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/60 p-3" onClick={() => setSelectedId(null)}>
          <div className="w-full max-w-md bg-white text-gray-800 rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-cyan-600 to-indigo-600 text-white px-6 py-5 flex items-start gap-4">
              <div className="text-5xl leading-none">{sel.unlocked ? '🎯' : '🔒'}</div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-cyan-100">{sel.track === 'academy' ? `โรงเรียนนักบิน • ${sel.waves_total} ช่วง` : `ระดับ ${sel.grade} • ${sel.waves_total} คลื่น`}</p>
                <h2 className="text-lg font-black leading-snug">{sel.title}</h2>
                <p className="text-xs font-bold text-cyan-100">{sel.subtitle}</p>
              </div>
              <button onClick={() => setSelectedId(null)} aria-label="ปิด" className="w-8 h-8 shrink-0 rounded-full bg-white/25 text-sm font-bold cursor-pointer">✕</button>
            </div>

            <div className="p-6 space-y-4">
              <div>
                <p className="text-[11px] font-black text-gray-500 mb-1">คีย์ใหม่ในด่านนี้</p>
                <div className="flex gap-2">
                  {String(sel.new_keys).split(' ').map((k: string) => (
                    <div key={k} className="flex items-center gap-1.5 rounded-xl border-2 border-gray-200 px-2 py-1">
                      <span className={`inline-block w-7 h-7 rounded-lg text-center leading-7 font-black uppercase text-slate-900 ${FINGER_COLOR[KEY_FINGER[k]]}`}>{k}</span>
                      <span className="text-[11px] font-bold text-gray-600">{FINGER_TH[KEY_FINGER[k]]}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs font-bold text-yellow-700 bg-yellow-50 px-2.5 py-1 rounded-xl border border-yellow-200">
                  <CoinIcon className="w-4 h-4" />
                  <span>+{sel.reward_coin ?? 0}</span>
                </div>
                <div className="text-xs font-bold px-2.5 py-1 rounded-xl border text-purple-700 bg-purple-50 border-purple-200">✨ +{sel.reward_xp ?? 0} XP</div>
              </div>

              {selDone ? (
                <p className="text-xs font-black text-emerald-700">
                  ✅ พิชิตแล้ว! {[1, 2, 3].map((n) => (n <= (selPr.stars || 0) ? '⭐' : '☆')).join('')} แม่นยำสูงสุด {selPr.best_accuracy}% {sel.track === 'math' ? `• เข้าใจกฎ ${selPr.best_insight}%` : ''} • {selPr.best_cpm} ตัวอักษร/นาที • เล่นซ้ำเป็นการทบทวน (ไม่ได้ coin/XP เพิ่ม)
                </p>
              ) : (
                <p className="text-[11px] font-bold text-gray-500">🎯 ผ่านเมื่อแม่นยำ ≥ {sel.min_accuracy}% และเก็บคลื่นได้ครบ (เกราะไม่หมด) รับรางวัลได้ครั้งเดียว</p>
              )}

              {(selPr?.codex || []).length > 0 && (
                <div className="rounded-2xl bg-indigo-50 border border-indigo-100 p-3 space-y-1">
                  <p className="text-[11px] font-black text-indigo-700">📖 สมุดอสูรของคุณ ({selPr.codex.length})</p>
                  {selPr.codex.slice(0, 8).map((id: string) => (
                    <p key={id} className="text-[11px] font-bold text-gray-700">• {codexText(id)}</p>
                  ))}
                </div>
              )}

              <CompletedAvatarsBadge completedUsers={clearedBy[String(sel.id)] || []} />

              {/* ตั้งค่าการเล่น */}
              <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3 space-y-2">
                <p className="text-[11px] font-black text-slate-600">⚙️ ตั้งค่าการเล่น</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['auto', 'full', 'dim', 'off'] as const).map((g) => (
                    <button key={g} type="button" onClick={() => savePrefs({ ...prefs, guide: g })} className={`px-2.5 py-1 rounded-xl border-2 text-[11px] font-black cursor-pointer ${prefs.guide === g ? 'bg-indigo-500 border-indigo-500 text-white' : 'bg-white border-slate-200 text-slate-600'}`}>
                      {GUIDE_LABEL[g]}
                    </button>
                  ))}
                </div>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  {([['practice', 'โหมดฝึก ไม่จับเวลา'], ['sound', 'เสียง'], ['reduceMotion', 'ลดการสั่นหน้าจอ']] as const).map(([k, label]) => (
                    <label key={k} className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 cursor-pointer">
                      <input type="checkbox" checked={prefs[k]} onChange={(e) => savePrefs({ ...prefs, [k]: e.target.checked })} />
                      {label}
                    </label>
                  ))}
                </div>
              </div>

              {!sel.unlocked && (() => {
                const req = sel.requires_slug ? sectors.find((x) => x.slug === sel.requires_slug) : null
                const prev = sectors.find((x) => x.track === sel.track && x.no === sel.no - 1)
                const need = req && !req.progress?.passes ? req : prev
                return <p className="rounded-2xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-black text-amber-800">🔒 ต้องผ่าน “{need?.title || 'ด่านก่อนหน้า'}” ก่อน เพื่อให้นิ้วคล่องพอสำหรับปุ่มใหม่</p>
              })()}
              <button
                type="button"
                disabled={!sel.unlocked || !selCfg}
                onClick={() => startPlay(sel)}
                className="w-full py-3.5 bg-gradient-to-r from-cyan-500 to-indigo-500 text-white text-sm font-black rounded-2xl shadow-lg transition active:scale-95 disabled:opacity-40 cursor-pointer"
              >
                {selDone ? '🔁 เล่นทบทวน' : '🚀 เข้าประจำป้อมปืน!'}
              </button>

              {isAdmin && (
                <div className="rounded-2xl bg-indigo-50 border-2 border-indigo-200 p-3 space-y-2">
                  <p className="text-[11px] font-black text-indigo-800">🛠️ Admin: กำหนดรางวัลครั้งแรกของ Sector นี้</p>
                  <div className="flex items-end gap-2">
                    <label className="text-[11px] font-black text-gray-600">
                      🪙 Coin
                      <input type="number" min={0} value={edit.coin} onChange={(e) => setRewardEdit((r) => ({ ...r, [sel.id]: { ...edit, coin: e.target.value } }))} className="block w-24 rounded-xl border-2 border-indigo-200 px-2 py-1 text-sm font-black" />
                    </label>
                    <label className="text-[11px] font-black text-gray-600">
                      ✨ XP
                      <input type="number" min={0} value={edit.xp} onChange={(e) => setRewardEdit((r) => ({ ...r, [sel.id]: { ...edit, xp: e.target.value } }))} className="block w-24 rounded-xl border-2 border-indigo-200 px-2 py-1 text-sm font-black" />
                    </label>
                    <button type="button" onClick={() => saveReward(sel)} className="px-3 py-2 rounded-xl bg-indigo-500 text-white text-xs font-black cursor-pointer">บันทึก</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
