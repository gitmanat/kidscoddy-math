'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { CoinIcon } from '@/components/CoinIcon'
import { AvatarDisplay } from '@/components/AvatarDisplay'

type Tab = 'stages' | 'topics' | 'rewards' | 'stats'
type Topic = { topic: string; label: string; enabled: boolean; param_schema: any[]; levels: Record<string, Record<string, any>> }

const STAGE_NUM_FIELDS: { k: string; label: string; min: number; max: number }[] = [
  { k: 'hp', label: 'HP อสูร (ต้องตอบถูกกี่ข้อ)', min: 1, max: 100 },
  { k: 'lives', label: 'ชีวิตของผู้เล่น', min: 1, max: 10 },
  { k: 'seconds_per_question', label: 'วินาทีต่อข้อ', min: 3, max: 180 },
  { k: 'min_player_level', label: 'เลเวลขั้นต่ำของผู้เล่น', min: 1, max: 100 },
  { k: 'reward_coins', label: 'เหรียญเมื่อชนะ', min: 0, max: 1000 },
  { k: 'reward_xp', label: 'XP เมื่อชนะ', min: 0, max: 1000 },
  { k: 'perfect_bonus_coins', label: 'โบนัสเหรียญ (ไม่พลาดเลย)', min: 0, max: 1000 },
  { k: 'perfect_bonus_xp', label: 'โบนัส XP (ไม่พลาดเลย)', min: 0, max: 1000 },
]

const newStageDraft = (topics: Topic[]) => ({
  id: null as number | null,
  name: 'อสูรใหม่',
  emoji: '👹',
  description: '',
  sort_order: '99',
  enabled: true,
  hp: '10',
  lives: '3',
  seconds_per_question: '20',
  level_min: '1',
  level_max: '2',
  input_mode: 'type',
  min_player_level: '1',
  reward_coins: '5',
  reward_xp: '5',
  perfect_bonus_coins: '3',
  perfect_bonus_xp: '3',
  weights: Object.fromEntries(topics.map((t) => [t.topic, t.topic === 'add' ? '5' : '0'])) as Record<string, string>,
})

const stageToDraft = (st: any, topics: Topic[]) => ({
  id: st.id as number | null,
  name: st.name,
  emoji: st.emoji,
  description: st.description || '',
  sort_order: String(st.sort_order),
  enabled: !!st.enabled,
  hp: String(st.hp),
  lives: String(st.lives),
  seconds_per_question: String(st.seconds_per_question),
  level_min: String(st.level_min),
  level_max: String(st.level_max),
  input_mode: st.input_mode,
  min_player_level: String(st.min_player_level),
  reward_coins: String(st.reward_coins),
  reward_xp: String(st.reward_xp),
  perfect_bonus_coins: String(st.perfect_bonus_coins),
  perfect_bonus_xp: String(st.perfect_bonus_xp),
  weights: Object.fromEntries(topics.map((t) => [t.topic, String(st.topic_weights?.[t.topic] ?? 0)])) as Record<string, string>,
})

type StageDraft = ReturnType<typeof newStageDraft>

const accColor = (a: number | null | undefined) =>
  a == null ? 'bg-gray-100 text-gray-300' : a >= 80 ? 'bg-emerald-100 text-emerald-800' : a >= 60 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'

const fmtDate = (v: string | null | undefined) =>
  v ? new Date(v).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' }) : '-'

const fmtSec = (ms: number | null | undefined) =>
  ms == null || !Number.isFinite(Number(ms)) ? '-' : `${(Number(ms) / 1000).toFixed(1)} วิ`

const recordBadge = (type: string | null | undefined) => {
  if (type === 'both') return { label: '🔥 คะแนน+เวลาใหม่', cls: 'bg-purple-100 text-purple-800' }
  if (type === 'time') return { label: '⚡ เวลาเร็วขึ้น', cls: 'bg-sky-100 text-sky-800' }
  if (type === 'first') return { label: '🌟 พิชิตครั้งแรก', cls: 'bg-emerald-100 text-emerald-800' }
  return { label: '🏆 คะแนนสูงสุดใหม่', cls: 'bg-amber-100 text-amber-800' }
}

const fmtDay = (v: string | null | undefined) =>
  v ? new Date(v + 'T00:00:00+07:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short', year: '2-digit' }) : '-'

const AWARD_LABEL: Record<string, string> = {
  records: '🏆 นักทำลายสถิติ',
  diligence: '🔥 ขยันฝึก',
  improved: '📈 พัฒนาการดีเด่น',
  rookie: '🌟 ดาวรุ่งผู้พิชิต',
  custom: '🎁 รางวัลพิเศษ',
}

const REASON: Record<string, { label: string; cls: string }> = {
  low_accuracy: { label: '🎯 ความแม่นยำต่ำ', cls: 'bg-rose-100 text-rose-800' },
  declining: { label: '📉 กำลังถดถอย', cls: 'bg-amber-100 text-amber-800' },
  guessing: { label: '🎲 สงสัยว่าเดา', cls: 'bg-purple-100 text-purple-800' },
  inactive: { label: '💤 หายไปจากการฝึก', cls: 'bg-gray-200 text-gray-700' },
}

const heatCls = (acc: number | null | undefined) =>
  acc == null
    ? 'bg-gray-50 text-gray-300'
    : acc >= 80
      ? 'bg-emerald-200 text-emerald-900'
      : acc >= 65
        ? 'bg-lime-200 text-lime-900'
        : acc >= 50
          ? 'bg-amber-200 text-amber-900'
          : 'bg-rose-300 text-rose-900'

// ดาวน์โหลด CSV (มี BOM เพื่อให้ Excel เปิดภาษาไทยได้ถูกต้อง)
const downloadCsv = (name: string, rows: (string | number | null | undefined)[][]) => {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v)
    return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s
  }
  const blob = new Blob(['\ufeff' + rows.map((r) => r.map(esc).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = name
  a.click()
  URL.revokeObjectURL(url)
}

function getLastSaturdayMs(nowMs: number) {
  const now = new Date(nowMs || Date.now())
  const day = now.getDay()
  const diffToSat = day === 6 ? 0 : day + 1
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - diffToSat, 0, 0, 0, 0).getTime()
}

function buildAdvice(d: any, nowMs: number) {
  const out: { tone: 'red' | 'amber' | 'blue' | 'green'; text: string }[] = []
  const topics: any[] = d.topics || []
  const byLevel: any[] = d.by_level || []
  topics.forEach((t) => {
    if (t.attempts < 5) return
    const stumble = byLevel
      .filter((b) => b.topic === t.topic && b.attempts >= 3 && b.accuracy < 60)
      .sort((a, b) => a.level - b.level)[0]
    const cls = t.class_accuracy != null ? ` (เฉลี่ยห้อง ${t.class_accuracy}%)` : ''
    if (t.accuracy < 60) {
      out.push({ tone: 'red', text: `ควรสอนซ้ำ "${t.label}": ตอบถูกเพียง ${t.accuracy}%${cls}${stumble ? ` เริ่มสะดุดที่ระดับ ${stumble.level}` : ''}` })
    } else if (t.accuracy < 80) {
      out.push({ tone: 'amber', text: `"${t.label}" ยังไม่มั่นใจ: ${t.accuracy}%${cls} ให้ฝึกเพิ่มที่ระดับกลาง` })
    } else if (t.class_avg_seconds && t.avg_seconds > t.class_avg_seconds * 1.4 && t.attempts >= 8) {
      out.push({ tone: 'blue', text: `"${t.label}" ถูกแต่ช้ากว่าเพื่อน (${t.avg_seconds} วิ/ข้อ เทียบห้อง ${t.class_avg_seconds} วิ) ควรฝึกความคล่อง` })
    } else if (t.accuracy >= 90 && t.attempts >= 10) {
      out.push({ tone: 'green', text: `"${t.label}" เก่งแล้ว (${t.accuracy}%) ลองเพิ่มระดับความยาก` })
    }
  })
  const lastMs = d.summary?.last_played ? new Date(d.summary.last_played).getTime() : 0
  if (nowMs && lastMs && (nowMs - lastMs) / 86400000 >= 7) {
    out.push({ tone: 'amber', text: `ไม่ได้เล่นเกมมา ${Math.floor((nowMs - lastMs) / 86400000)} วันแล้ว ควรชวนกลับมาฝึก` })
  }
  if ((d.summary?.week_records ?? 0) > 0) {
    out.push({ tone: 'green', text: `สัปดาห์นี้ขยันฝึกและทำลายสถิติส่วนตัวได้ถึง ${d.summary.week_records} ครั้ง น่าชื่นชมในวันเสาร์นี้!` })
  }
  if (topics.every((t) => t.attempts < 5)) out.push({ tone: 'blue', text: 'ข้อมูลยังน้อย (ต่ำกว่า 5 ข้อต่อหัวข้อ) ให้เล่นเพิ่มก่อนสรุปผล' })
  const order = { red: 0, amber: 1, blue: 2, green: 3 }
  return out.sort((a, b) => order[a.tone] - order[b.tone])
}

function UserDetail({ d, p, nowMs }: { d: any; p?: any; nowMs: number }) {
  const advice = buildAdvice(d, nowMs)
  const topics: any[] = d.topics || []
  const byLevel: any[] = d.by_level || []
  const daily: any[] = d.daily || []
  const mistakes: any[] = d.mistakes || []
  const personalRecords: any[] = d.personal_records || []
  const maxAns = Math.max(1, ...daily.map((x) => Number(x.answers)))

  const satStartMs = d.saturday_window_start ? new Date(d.saturday_window_start).getTime() : getLastSaturdayMs(nowMs)
  const satStartLabel = new Date(satStartMs).toLocaleDateString('th-TH', { dateStyle: 'medium' })

  // คำนวณ Learning Gain (ครึ่งหลัง vs ครึ่งแรกของช่วงเวลาที่เลือก)
  const half = Math.floor(daily.length / 2)
  const firstHalfAcc = half > 0 ? daily.slice(0, half).reduce((s, x) => s + Number(x.accuracy || 0), 0) / half : null
  const secondHalfAcc =
    daily.length - half > 0 ? daily.slice(half).reduce((s, x) => s + Number(x.accuracy || 0), 0) / (daily.length - half) : null
  const deltaAcc = firstHalfAcc != null && secondHalfAcc != null ? Math.round(secondHalfAcc - firstHalfAcc) : null

  const timeoutMistakes = mistakes.filter((m) => !m.given || String(m.given).trim() === '').length
  const calcMistakes = Math.max(0, mistakes.length - timeoutMistakes)

  const toneCls: Record<string, string> = {
    red: 'bg-rose-50 border-rose-200 text-rose-800',
    amber: 'bg-amber-50 border-amber-200 text-amber-800',
    blue: 'bg-sky-50 border-sky-200 text-sky-800',
    green: 'bg-emerald-50 border-emerald-200 text-emerald-800',
  }
  const toneIcon: Record<string, string> = { red: '🔴', amber: '🟡', blue: '⏱️', green: '🟢' }

  // ด่านที่มีประวัติทำลายสถิติ
  const stagesWithRecords = personalRecords.filter((st) => Array.isArray(st.records) && st.records.length > 0)

  // ---- ข้อมูลพัฒนาการ/นิสัยการฝึก (จาก admin_monster_user_progress) ----
  const pw: any[] = p?.weekly || []
  const maxWk = Math.max(1, ...pw.map((w) => Number(w.answers) || 0))
  const calMap: Record<string, any> = {}
  ;(p?.calendar || []).forEach((c: any) => {
    calMap[c.day] = c
  })
  const baseMs = nowMs || Date.now()
  const calDays: string[] = Array.from({ length: 35 }, (_, i) => new Date(baseMs + 7 * 3600e3 - (34 - i) * 86400e3).toISOString().slice(0, 10))
  const hb = p?.habits
  const tips: string[] = []
  if (hb) {
    if ((hb.guess_rate ?? 0) >= 20) tips.push(`ตอบผิดเร็วมาก (ไม่ถึง 1.5 วิ) ${hb.guess_rate}% ของข้อทั้งหมด — น่าจะเดา แนะนำให้ชะลอและทวนคำตอบก่อนส่ง`)
    if ((hb.timeout_rate ?? 0) >= 15) tips.push(`หมดเวลาโดยไม่ตอบ ${hb.timeout_rate}% — ลองลดระดับความยาก หรือฝึกความคล่องพื้นฐานก่อน`)
    if (hb.avg_seconds_correct != null && hb.avg_seconds_wrong != null && Number(hb.avg_seconds_wrong) > Number(hb.avg_seconds_correct) * 1.6)
      tips.push(`ข้อที่ตอบผิดใช้เวลานานกว่าข้อที่ถูกมาก (${hb.avg_seconds_wrong} วิ เทียบ ${hb.avg_seconds_correct} วิ) — เนื้อหาตรงนี้ยังไม่แน่น ควรทบทวนวิธีคิด`)
  }
  if (p && (p.streak_days ?? 0) >= 3) tips.push(`ฝึกต่อเนื่อง ${p.streak_days} วันติดกัน — ชมเชยเพื่อรักษานิสัยนี้`)

  return (
    <div className="space-y-5">
      {/* Header โปรไฟล์ + ตัวชี้วัดพัฒนาการ */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-4">
          {d.user && <AvatarDisplay user={d.user} size="md" />}
          <div>
            <p className="text-base font-black text-gray-800">{d.user?.display_name}</p>
            <p className="text-xs font-bold text-gray-500">
              {d.user?.group_name || 'ทั่วไป'} • Lv.{d.user?.level} • ตอบแล้ว {d.summary?.answers ?? 0} ข้อ • แม่นยำ {d.summary?.accuracy ?? '-'}% • ชนะ {d.summary?.wins ?? 0}/{d.summary?.runs ?? 0} เกม
            </p>
            <p className="text-[11px] font-bold text-gray-400">เล่นล่าสุด {fmtDate(d.summary?.last_played)}</p>
          </div>
        </div>
        {deltaAcc != null && (
          <span
            className={`px-3 py-1.5 rounded-2xl text-xs font-black border ${
              deltaAcc >= 0 ? 'bg-emerald-50 border-emerald-200 text-emerald-700' : 'bg-amber-50 border-amber-200 text-amber-700'
            }`}
          >
            {deltaAcc >= 0 ? `📈 พัฒนาขึ้น +${deltaAcc}%` : `📉 แม่นยำลดลง ${deltaAcc}%`}
          </span>
        )}
      </div>

      {/* การ์ด KPI พัฒนาการเรียนรู้ */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
        <div className="rounded-2xl bg-indigo-50 py-2.5 px-2">
          <p className="text-base font-black text-indigo-700">{daily.length} วัน</p>
          <p className="text-[10px] font-bold text-gray-500">ความสม่ำเสมอ (วันที่ฝึก)</p>
        </div>
        <div className="rounded-2xl bg-sky-50 py-2.5 px-2">
          <p className="text-base font-black text-sky-700">{d.summary?.avg_seconds ?? '-'} วิ</p>
          <p className="text-[10px] font-bold text-gray-500">ความเร็วเฉลี่ย/ข้อ</p>
        </div>
        <div className="rounded-2xl bg-orange-50 py-2.5 px-2">
          <p className="text-base font-black text-orange-700">x{d.summary?.max_combo ?? 0}</p>
          <p className="text-[10px] font-bold text-gray-500">คอมโบสูงสุดตลอดกาล</p>
        </div>
        <div className="rounded-2xl bg-amber-50 py-2.5 px-2">
          <p className="text-base font-black text-amber-700">{d.summary?.week_records ?? 0} ครั้ง</p>
          <p className="text-[10px] font-bold text-gray-500">ทำลายสถิติสัปดาห์นี้ (นับจากเสาร์)</p>
        </div>
      </div>


      {/* พัฒนาการและนิสัยการฝึก */}
      {p && (
        <div className="rounded-2xl border border-sky-200 bg-sky-50/50 p-4 space-y-3">
          <p className="text-xs font-black text-gray-800">🌱 พัฒนาการและนิสัยการฝึก</p>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl bg-white py-2 px-1">
              <p className="text-base font-black text-orange-600">{p.streak_days ?? 0} วัน</p>
              <p className="text-[10px] font-bold text-gray-500">ฝึกต่อเนื่องตอนนี้ (สูงสุด {p.best_streak ?? 0})</p>
            </div>
            <div className="rounded-xl bg-white py-2 px-1">
              <p className="text-base font-black text-indigo-600">{p.active_days_total ?? 0} วัน</p>
              <p className="text-[10px] font-bold text-gray-500">วันที่เคยฝึกทั้งหมด</p>
            </div>
            <div className="rounded-xl bg-white py-2 px-1">
              <p className="text-base font-black text-sky-600">
                {p.habits?.avg_seconds_correct ?? '-'} / {p.habits?.avg_seconds_wrong ?? '-'} วิ
              </p>
              <p className="text-[10px] font-bold text-gray-500">เวลาเฉลี่ย ข้อถูก / ข้อผิด</p>
            </div>
            <div className="rounded-xl bg-white py-2 px-1">
              <p className={`text-base font-black ${(p.habits?.guess_rate ?? 0) >= 20 ? 'text-rose-600' : 'text-emerald-600'}`}>{p.habits?.guess_rate ?? 0}%</p>
              <p className="text-[10px] font-bold text-gray-500">ตอบผิดเร็ว (เสี่ยงเดา) • หมดเวลา {p.habits?.timeout_rate ?? 0}%</p>
            </div>
          </div>

          <div>
            <p className="text-[11px] font-black text-gray-600 mb-1">📆 ปฏิทินการฝึก 35 วันล่าสุด (สีเข้ม = ตอบมาก)</p>
            <div className="grid grid-cols-7 gap-1 max-w-xs">
              {calDays.map((day) => {
                const c = calMap[day]
                const n = Number(c?.answers || 0)
                const acc = n > 0 ? Math.round((100 * Number(c.correct || 0)) / n) : null
                return (
                  <div
                    key={day}
                    title={`${fmtDay(day)} • ${n > 0 ? `${n} ข้อ แม่นยำ ${acc}%` : 'ไม่ได้ฝึก'}`}
                    className={`h-6 rounded-md text-[9px] font-black flex items-center justify-center ${
                      n === 0 ? 'bg-gray-100 text-gray-300' : n < 10 ? 'bg-emerald-100 text-emerald-800' : n < 30 ? 'bg-emerald-300 text-emerald-900' : 'bg-emerald-500 text-white'
                    }`}
                  >
                    {Number(day.slice(8, 10))}
                  </div>
                )
              })}
            </div>
          </div>

          {pw.length > 0 && (
            <div>
              <p className="text-[11px] font-black text-gray-600 mb-1">📈 8 สัปดาห์ล่าสุด (ความสูง = จำนวนข้อ, สี = ความแม่นยำ, 🏅 = ทำลายสถิติ)</p>
              <div className="flex items-end gap-1.5">
                {pw.map((w) => {
                  const a = Number(w.answers) || 0
                  return (
                    <div key={w.week_start} className="flex-1 min-w-0 text-center" title={`สัปดาห์เริ่ม ${fmtDay(w.week_start)}`}>
                      <p className="text-[9px] font-black text-gray-500">{w.accuracy != null ? `${w.accuracy}%` : '-'}</p>
                      <div className="h-16 flex items-end justify-center">
                        <div
                          className={`w-full rounded-t-md ${a === 0 ? 'bg-gray-200' : (w.accuracy ?? 0) >= 75 ? 'bg-emerald-400' : (w.accuracy ?? 0) >= 50 ? 'bg-amber-400' : 'bg-rose-400'}`}
                          style={{ height: `${Math.max(a === 0 ? 4 : 10, (a / maxWk) * 100)}%` }}
                        />
                      </div>
                      <p className="text-[9px] font-bold text-gray-400">{new Date(w.week_start + 'T00:00:00+07:00').toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })}</p>
                      <p className="text-[9px] font-black text-gray-600">
                        {a}ข้อ{Number(w.records) > 0 ? ` 🏅${w.records}` : ''}
                      </p>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {(p.topic_trend || []).filter((x: any) => x.n_now > 0).length > 0 && (
            <div>
              <p className="text-[11px] font-black text-gray-600 mb-1">🧭 แนวโน้มรายหัวข้อ (14 วันล่าสุด เทียบช่วงก่อนหน้า)</p>
              <div className="flex flex-wrap gap-1.5">
                {(p.topic_trend || [])
                  .filter((x: any) => x.n_now > 0)
                  .map((x: any) => (
                    <span
                      key={x.topic}
                      className={`px-2.5 py-1 rounded-full text-[10px] font-black ${
                        x.delta == null ? 'bg-gray-100 text-gray-600' : x.delta >= 5 ? 'bg-emerald-100 text-emerald-800' : x.delta <= -5 ? 'bg-rose-100 text-rose-800' : 'bg-sky-100 text-sky-800'
                      }`}
                    >
                      {x.label} {x.acc_now ?? '-'}%{' '}
                      {x.delta == null ? '(ข้อมูลยังน้อย)' : x.delta >= 5 ? `▲ +${x.delta}` : x.delta <= -5 ? `▼ ${x.delta}` : '▬ ทรงตัว'}
                    </span>
                  ))}
              </div>
            </div>
          )}

          {tips.length > 0 && (
            <div className="rounded-xl bg-white border border-sky-100 p-3 space-y-1">
              <p className="text-[11px] font-black text-sky-800">💡 ข้อสังเกตจากนิสัยการตอบ</p>
              {tips.map((x, i) => (
                <p key={i} className="text-[11px] font-bold text-gray-600">• {x}</p>
              ))}
            </div>
          )}

          {(p.awards || []).length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-black text-gray-600">🎁 รางวัลที่เคยได้:</span>
              {(p.awards || []).map((a: any, i: number) => (
                <span key={i} className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black" title={a.note || ''}>
                  {AWARD_LABEL[a.award_type] || a.award_type} • {fmtDay(a.week_start)}
                </span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ประวัติทำลายสถิติส่วนตัว 3 ครั้งล่าสุดของแต่ละเกม/ด่าน */}
      <div className="rounded-2xl bg-gradient-to-br from-amber-50/90 to-purple-50/70 border border-amber-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs font-black text-gray-800">🏅 ประวัติทำลายสถิติส่วนตัว (3 ครั้งล่าสุดของแต่ละด่าน/เกม)</p>
          <span className="text-[10px] font-extrabold text-amber-900 bg-amber-200/80 px-2.5 py-0.5 rounded-full">
            รอบแจกรางวัลวันเสาร์เริ่ม {satStartLabel}
          </span>
        </div>

        {stagesWithRecords.length === 0 ? (
          <p className="text-[11px] font-bold text-gray-400">ยังไม่มีประวัติการทำลายสถิติส่วนตัว (จะบันทึกอัตโนมัติเมื่อชนะด่านและทำคะแนนหรือเวลาดีกว่าเดิม)</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {stagesWithRecords.map((st: any) => (
              <div key={st.stage_id} className="rounded-2xl bg-white border border-purple-100 p-3 space-y-2 shadow-2xs">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-black text-gray-800">
                    {st.stage_emoji || '👹'} {st.stage_name}
                  </p>
                  <span className="text-[10px] font-extrabold text-purple-600">ล่าสุด {st.records.length}/3 ครั้ง</span>
                </div>
                <div className="space-y-1.5">
                  {st.records.map((rec: any, idx: number) => {
                    const isThisWeek = rec.broken_at && new Date(rec.broken_at).getTime() >= satStartMs
                    const badge = recordBadge(rec.record_type)
                    return (
                      <div
                        key={rec.id ?? idx}
                        className={`rounded-xl px-2.5 py-2 text-[11px] border space-y-1 ${
                          isThisWeek ? 'bg-amber-50/90 border-amber-300' : 'bg-gray-50 border-gray-100'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-black text-gray-800">
                            #{idx + 1} • {rec.score} แต้ม • ⏱️ {fmtSec(rec.duration_ms)}
                          </span>
                          <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-black shrink-0 ${badge.cls}`}>
                            {badge.label}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] font-bold text-gray-500">
                          <span>🗓️ {fmtDate(rec.broken_at)}</span>
                          <div className="flex items-center gap-1">
                            {rec.prev_best_score != null && (
                              <span className="text-emerald-700">
                                (เดิม {rec.prev_best_score} แต้ม{rec.prev_best_ms != null ? ` / ${fmtSec(rec.prev_best_ms)}` : ''})
                              </span>
                            )}
                            {isThisWeek && (
                              <span className="px-1.5 py-0.2 rounded-full bg-amber-400 text-amber-950 font-black">
                                🎁 รอบเสาร์นี้
                              </span>
                            )}
                          </div>
                        </div>
                      </div>
                    )
                  })}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* สรุปคำแนะนำเชิงการสอน */}
      <div>
        <p className="text-xs font-black text-gray-700 mb-2">🎯 สรุป: ควรเสริมเรื่องอะไร</p>
        {advice.length === 0 ? (
          <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อสังเกตพิเศษ</p>
        ) : (
          <div className="space-y-1.5">
            {advice.map((a, i) => (
              <div key={i} className={`rounded-xl border px-3 py-2 text-xs font-bold ${toneCls[a.tone]}`}>
                {toneIcon[a.tone]} {a.text}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ความเก่งรายหัวข้อ */}
      <div>
        <p className="text-xs font-black text-gray-700 mb-2">📚 ความเก่งรายหัวข้อ (แท่งทึบ = นักเรียน, ขีดดำ = เฉลี่ยห้อง)</p>
        {topics.length === 0 ? (
          <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อมูล</p>
        ) : (
          <div className="space-y-1.5">
            {topics.map((t) => (
              <div key={t.topic} className="flex items-center gap-3">
                <span className="w-32 text-xs font-bold text-gray-700 truncate">{t.label}</span>
                <div className="relative flex-1 h-3.5 rounded-full bg-gray-100 overflow-hidden">
                  <div className={`h-full ${t.accuracy >= 75 ? 'bg-emerald-500' : t.accuracy >= 50 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${t.accuracy}%` }} />
                  {t.class_accuracy != null && <div className="absolute top-0 bottom-0 w-0.5 bg-gray-800" style={{ left: `${t.class_accuracy}%` }} />}
                </div>
                <span className="w-36 text-right text-[11px] font-black text-gray-600">
                  {t.accuracy}% • {t.attempts} ข้อ • {t.avg_seconds}s
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ตารางหัวข้อ x ระดับความยาก */}
      <div>
        <p className="text-xs font-black text-gray-700 mb-2">🧱 ตารางหัวข้อ x ระดับความยาก (ดูว่าเริ่มสะดุดที่ระดับไหน)</p>
        <div className="overflow-x-auto">
          <table className="text-[11px] w-full">
            <thead>
              <tr className="text-gray-500">
                <th className="text-left py-1 pr-2 font-extrabold">หัวข้อ</th>
                {[1, 2, 3, 4, 5].map((lv) => (
                  <th key={lv} className="px-1 font-extrabold">ระดับ {lv}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {topics.map((t) => (
                <tr key={t.topic}>
                  <td className="py-1 pr-2 font-bold text-gray-700 whitespace-nowrap">{t.label}</td>
                  {[1, 2, 3, 4, 5].map((lv) => {
                    const c = byLevel.find((b) => b.topic === t.topic && b.level === lv)
                    return (
                      <td key={lv} className="px-1 py-0.5">
                        <div className={`rounded-lg text-center py-1 font-black ${accColor(c?.accuracy)}`}>
                          {c ? `${c.accuracy}%` : '-'}
                          {c && <span className="block text-[9px] font-bold opacity-70">{c.attempts} ข้อ</span>}
                        </div>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* แนวโน้มรายวัน */}
      <div>
        <p className="text-xs font-black text-gray-700 mb-2">📈 แนวโน้มรายวัน (ความสูง = จำนวนข้อ, สี = ความแม่นยำ)</p>
        {daily.length === 0 ? (
          <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อมูล</p>
        ) : (
          <div className="flex items-end gap-1 h-24 overflow-x-auto">
            {daily.map((x) => (
              <div key={x.day} className="flex flex-col items-center justify-end h-full" title={`${x.day}: ${x.answers} ข้อ แม่นยำ ${x.accuracy}% (${x.avg_seconds ?? '-'} วิ/ข้อ)`}>
                <div className={`w-4 rounded-t ${x.accuracy >= 80 ? 'bg-emerald-500' : x.accuracy >= 60 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ height: `${Math.max(6, (Number(x.answers) / maxAns) * 80)}px` }} />
                <span className="text-[8px] font-bold text-gray-400 mt-0.5">{x.day.slice(8)}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ความคืบหน้ารายด่าน */}
      <div>
        <p className="text-xs font-black text-gray-700 mb-2">🏹 ความคืบหน้ารายด่าน</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
          {(d.stages || []).map((st: any) => (
            <div key={st.id} className="rounded-xl bg-gray-50 border border-gray-100 px-3 py-2 text-xs font-bold text-gray-700">
              {st.emoji} {st.name}:{' '}
              {st.wins > 0 ? (
                <span className="text-emerald-700">
                  ชนะ {st.wins}/{st.runs} • สูงสุด {st.best_score ?? '-'} แต้ม • ผิดน้อยสุด {st.best_wrong} ข้อ • {fmtSec(st.best_ms)}
                </span>
              ) : st.runs > 0 ? (
                <span className="text-rose-600">เล่น {st.runs} ครั้ง ยังไม่ชนะ</span>
              ) : (
                <span className="text-gray-400">ยังไม่เคยเล่น</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* วิเคราะห์ข้อที่ตอบผิดล่าสุด */}
      <div>
        <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
          <p className="text-xs font-black text-gray-700">❌ ข้อที่ตอบผิดล่าสุด ({mistakes.length} ข้อ)</p>
          {mistakes.length > 0 && (
            <span className="text-[10px] font-extrabold text-gray-500">
              คำนวณพลาด {calcMistakes} ข้อ • ⏰ หมดเวลา {timeoutMistakes} ข้อ
            </span>
          )}
        </div>
        {mistakes.length === 0 ? (
          <p className="text-[11px] font-bold text-gray-400">ไม่มีข้อที่ผิด 🎉</p>
        ) : (
          <div className="space-y-1">
            {mistakes.map((m: any, i: number) => (
              <div key={i} className="rounded-xl bg-rose-50/60 border border-rose-100 px-3 py-1.5 text-xs font-bold text-gray-700 flex flex-wrap gap-x-3">
                <span className="text-gray-400">{m.topic} (ระดับ {m.level})</span>
                <span>{m.question}</span>
                <span className="text-rose-600">ตอบ: {m.given || '(ไม่ตอบ/หมดเวลา)'}</span>
                <span className="text-emerald-700">เฉลย: {m.correct_answer}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

export default function AdminMonsterPage() {
  const router = useRouter()
  const [admin, setAdmin] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('stages')
  const [toast, setToast] = useState('')
  const [busy, setBusy] = useState('')

  const [topics, setTopics] = useState<Topic[]>([])
  const [stageDrafts, setStageDrafts] = useState<StageDraft[]>([])
  const [topicDrafts, setTopicDrafts] = useState<Record<string, { enabled: boolean; levels: Record<string, Record<string, string>> }>>({})
  const [settings, setSettings] = useState({ daily_coin_cap: '30', xp_full_runs: '5', xp_decay_percent: '50' })
  const [mp, setMp] = useState({
    mp_enabled: true,
    mp_max_players: '60',
    versus_first_percent: '100',
    versus_podium_percent: '75',
    versus_part_percent: '50',
    coop_reward_percent: '100',
    coop_min_correct: '1',
  })
  const [stats, setStats] = useState<any>(null)
  const [samples, setSamples] = useState<Record<string, any[]>>({})
  const [openTopic, setOpenTopic] = useState('')

  const [statsView, setStatsView] = useState<'saturday' | 'class' | 'users'>('saturday')
  const [satGroupFilter, setSatGroupFilter] = useState('ALL')
  const [days, setDays] = useState(30)
  const [userList, setUserList] = useState<any[]>([])
  const [usersLoading, setUsersLoading] = useState(false)
  const [userSearch, setUserSearch] = useState('')
  const [groupFilter, setGroupFilter] = useState('ALL')
  const [sortKey, setSortKey] = useState<'weak' | 'records' | 'recent' | 'acc' | 'answers'>('weak')
  const [detail, setDetail] = useState<any>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [nowMs, setNowMs] = useState(0)

  // รางวัลประจำสัปดาห์ / ข้อมูลเชิงลึกห้อง / พัฒนาการรายบุคคล
  const [weekOffset, setWeekOffset] = useState(-1)
  const [weekly, setWeekly] = useState<any>(null)
  const [weeklyLoading, setWeeklyLoading] = useState(false)
  const [minDays, setMinDays] = useState('2')
  const [minAnswers, setMinAnswers] = useState('30')
  const [awardNote, setAwardNote] = useState('')
  const [openStudent, setOpenStudent] = useState('')
  const [history, setHistory] = useState<any>(null)
  const [showHistory, setShowHistory] = useState(false)
  const [insights, setInsights] = useState<any>(null)
  const [insightsLoading, setInsightsLoading] = useState(false)
  const [insightDays, setInsightDays] = useState(30)
  const [progress, setProgress] = useState<any>(null)

  const showToast = (m: string) => {
    setToast(m)
    setTimeout(() => setToast(''), 3500)
  }

  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    if (u.role !== 'admin') {
      router.push('/dashboard')
      return
    }
    setAdmin(u)
    loadAll(u.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadAll = async (adminId: string) => {
    try {
      const [{ data: cfg, error: e1 }, { data: st }] = await Promise.all([
        supabase.rpc('admin_get_monster_config', { p_admin_id: adminId }),
        supabase.rpc('admin_monster_stats', { p_admin_id: adminId }),
      ])
      if (e1) throw e1
      if (!cfg?.ok) throw new Error(cfg?.error || 'load_failed')
      const tps: Topic[] = cfg.topics || []
      setTopics(tps)
      setStageDrafts((cfg.stages || []).map((s: any) => stageToDraft(s, tps)))
      setTopicDrafts(
        Object.fromEntries(
          tps.map((t) => [
            t.topic,
            {
              enabled: t.enabled,
              levels: Object.fromEntries(
                [1, 2, 3, 4, 5].map((lv) => [
                  String(lv),
                  Object.fromEntries(t.param_schema.map((f: any) => [f.key, String(t.levels?.[String(lv)]?.[f.key] ?? (f.type === 'select' ? f.options?.[0]?.value ?? '' : ''))])),
                ])
              ),
            },
          ])
        )
      )
      setSettings({
        daily_coin_cap: String(cfg.settings.daily_coin_cap),
        xp_full_runs: String(cfg.settings.xp_full_runs),
        xp_decay_percent: String(cfg.settings.xp_decay_percent),
      })
      if (st?.ok) {
        setStats(st)
        setNowMs(Date.now())
      }
      const cs = cfg.settings || {}
      setMp({
        mp_enabled: cs.mp_enabled ?? true,
        mp_max_players: String(cs.mp_max_players ?? 60),
        versus_first_percent: String(cs.versus_first_percent ?? 100),
        versus_podium_percent: String(cs.versus_podium_percent ?? 75),
        versus_part_percent: String(cs.versus_part_percent ?? 50),
        coop_reward_percent: String(cs.coop_reward_percent ?? 100),
        coop_min_correct: String(cs.coop_min_correct ?? 1),
      })
    } catch (err: any) {
      console.error(err)
      showToast('โหลดไม่สำเร็จ: ' + (err?.message || 'ลองใหม่') + ' (รัน monster_game_v2.sql แล้วหรือยัง?)')
    } finally {
      setLoading(false)
    }
  }

  const call = async (key: string, fn: string, args: Record<string, unknown>, okMsg: string) => {
    if (!admin) return null
    setBusy(key)
    try {
      const { data, error } = await supabase.rpc(fn, { p_admin_id: admin.id, ...args })
      if (error) throw error
      if (!data?.ok) {
        const extra = data?.field ? ` (ระดับ ${data.level} ช่อง ${data.field})` : ''
        showToast('❌ ' + (data?.error === 'not_admin' ? 'เฉพาะแอดมินเท่านั้น' : (data?.error || 'ไม่สำเร็จ') + extra))
        return null
      }
      if (okMsg) showToast(okMsg)
      return data
    } catch (err: any) {
      console.error(err)
      showToast('❌ ' + (err?.message || 'ไม่สำเร็จ'))
      return null
    } finally {
      setBusy('')
    }
  }

  const patchStage = (idx: number, patch: Partial<StageDraft>) =>
    setStageDrafts((prev) => prev.map((d, i) => (i === idx ? { ...d, ...patch } : d)))

  const applyPresetWeights = (idx: number, preset: 'add_only' | 'add_sub' | 'mul_div' | 'all_basic' | 'prime_only' | 'poly_only' | 'fraction_only') => {
    const map: Record<string, string> = {}
    topics.forEach((t) => {
      if (preset === 'add_only') map[t.topic] = t.topic === 'add' ? '10' : '0'
      else if (preset === 'add_sub') map[t.topic] = t.topic === 'add' || t.topic === 'sub' ? '5' : '0'
      else if (preset === 'mul_div') map[t.topic] = t.topic === 'mul' || t.topic === 'div' ? '5' : '0'
      else if (preset === 'all_basic') map[t.topic] = ['add', 'sub', 'mul', 'div'].includes(t.topic) ? '5' : '0'
      else if (preset === 'prime_only') map[t.topic] = t.topic === 'prime' ? '10' : '0'
      else if (preset === 'poly_only') map[t.topic] = t.topic === 'poly_factor' ? '10' : '0'
      else if (preset === 'fraction_only') map[t.topic] = t.topic === 'fraction' ? '10' : '0'
    })
    patchStage(idx, { weights: map })
  }

  const saveStage = async (idx: number) => {
    const d = stageDrafts[idx]
    const payload: any = {
      id: d.id,
      name: d.name,
      emoji: d.emoji,
      description: d.description,
      sort_order: Number(d.sort_order),
      enabled: d.enabled,
      level_min: Number(d.level_min),
      level_max: Number(d.level_max),
      input_mode: d.input_mode,
      topic_weights: Object.fromEntries(Object.entries(d.weights).filter(([, v]) => Number(v) > 0).map(([k, v]) => [k, Math.round(Number(v))])),
    }
    STAGE_NUM_FIELDS.forEach((f) => (payload[f.k] = Math.round(Number(d[f.k as keyof StageDraft] as string))))
    if (Object.keys(payload.topic_weights).length === 0) {
      showToast('ต้องเลือกหัวข้ออย่างน้อย 1 หัวข้อ (ใส่น้ำหนัก > 0)')
      return
    }
    const data = await call('stage-' + idx, 'admin_save_monster_stage', { p_stage: payload }, '✅ บันทึกด่านแล้ว')
    if (data) loadAll(admin.id)
  }

  const deleteStage = async (idx: number) => {
    const d = stageDrafts[idx]
    if (d.id === null) {
      setStageDrafts((prev) => prev.filter((_, i) => i !== idx))
      return
    }
    if (!window.confirm(`ลบด่าน "${d.name}" ?`)) return
    const data = await call('del-' + idx, 'admin_delete_monster_stage', { p_stage_id: d.id }, 'ลบด่านแล้ว')
    if (data) loadAll(admin.id)
  }

  const saveTopic = async (t: Topic) => {
    const d = topicDrafts[t.topic]
    const levels: Record<string, Record<string, any>> = {}
    for (const [lv, params] of Object.entries(d.levels)) {
      levels[lv] = {}
      for (const f of t.param_schema as any[]) {
        const raw = params[f.key]
        if (raw === undefined || raw === '') {
          showToast(`❌ ระดับ ${lv}: ช่อง "${f.label}" ยังว่างอยู่`)
          return
        }
        if (f.type === 'number') {
          const n = Number(raw)
          if (!Number.isFinite(n) || (f.min != null && n < f.min) || (f.max != null && n > f.max)) {
            showToast(`❌ ระดับ ${lv}: "${f.label}" ต้องอยู่ระหว่าง ${f.min} ถึง ${f.max}`)
            return
          }
          levels[lv][f.key] = Math.round(n)
        } else {
          levels[lv][f.key] = raw
        }
      }
      if (t.topic === 'prime' && levels[lv].min_num >= levels[lv].max_num) {
        showToast(`❌ ระดับ ${lv}: เลขต่ำสุดต้องน้อยกว่าเลขสูงสุด`)
        return
      }
    }
    const data = await call('topic-' + t.topic, 'admin_save_monster_topic', { p_topic: t.topic, p_enabled: d.enabled, p_levels: levels }, '✅ บันทึกหัวข้อแล้ว')
    if (data) loadAll(admin.id)
  }

  const previewTopic = async (t: Topic, lv: number) => {
    const data = await call('prev-' + t.topic + lv, 'admin_preview_monster_question', { p_topic: t.topic, p_level: lv }, '')
    if (data) setSamples((prev) => ({ ...prev, [`${t.topic}-${lv}`]: data.samples }))
  }

  const saveMp = async () => {
    const data = await call(
      'mp',
      'admin_save_monster_mp_settings',
      {
        p_enabled: mp.mp_enabled,
        p_max_players: Math.round(Number(mp.mp_max_players)),
        p_first: Math.round(Number(mp.versus_first_percent)),
        p_podium: Math.round(Number(mp.versus_podium_percent)),
        p_part: Math.round(Number(mp.versus_part_percent)),
        p_coop_percent: Math.round(Number(mp.coop_reward_percent)),
        p_coop_min: Math.round(Number(mp.coop_min_correct)),
      },
      '✅ บันทึกการตั้งค่าโหมดหลายคนแล้ว'
    )
    if (data) loadAll(admin.id)
  }

  const loadUsers = async (d = days) => {
    if (!admin) return
    setUsersLoading(true)
    try {
      const { data, error } = await supabase.rpc('admin_monster_users', { p_admin_id: admin.id, p_days: d })
      if (error) throw error
      if (data?.ok) {
        setUserList(data.users || [])
        setNowMs(Date.now())
      }
    } catch (err: any) {
      showToast('โหลดรายชื่อไม่สำเร็จ: ' + (err?.message || ''))
    } finally {
      setUsersLoading(false)
    }
  }

  const openDetail = async (userId: string, d = days) => {
    if (!admin) return
    setDetailLoading(true)
    setDetail({ loading: true })
    setProgress(null)
    try {
      const [res, prog] = await Promise.all([
        supabase.rpc('admin_monster_user_detail', { p_admin_id: admin.id, p_user_id: userId, p_days: d }),
        Promise.resolve(supabase.rpc('admin_monster_user_progress', { p_admin_id: admin.id, p_user_id: userId })).catch(() => ({ data: null })),
      ])
      if (res.error) throw res.error
      if (res.data?.ok) {
        setNowMs(Date.now())
        setDetail(res.data)
        setProgress((prog as any)?.data?.ok ? (prog as any).data : null)
      } else setDetail(null)
    } catch (err: any) {
      showToast('โหลดรายละเอียดไม่สำเร็จ: ' + (err?.message || ''))
      setDetail(null)
    } finally {
      setDetailLoading(false)
    }
  }

  const loadWeekly = async (off = weekOffset, md = minDays, ma = minAnswers) => {
    if (!admin) return
    setWeeklyLoading(true)
    try {
      const { data, error } = await supabase.rpc('admin_monster_weekly_report', {
        p_admin_id: admin.id,
        p_week_offset: off,
        p_min_days: Number(md) || 0,
        p_min_answers: Number(ma) || 0,
      })
      if (error) throw error
      if (data?.ok) {
        setWeekly(data)
        setNowMs(Date.now())
      } else throw new Error(data?.error || 'load_failed')
    } catch (err: any) {
      showToast('โหลดรายงานรางวัลไม่สำเร็จ: ' + (err?.message || '') + ' (รัน monster_stats_v2.sql แล้วหรือยัง?)')
    } finally {
      setWeeklyLoading(false)
    }
  }

  const loadHistory = async () => {
    if (!admin) return
    try {
      const { data, error } = await supabase.rpc('admin_monster_awards_history', { p_admin_id: admin.id, p_weeks: 12 })
      if (error) throw error
      if (data?.ok) setHistory(data)
    } catch (err: any) {
      showToast('โหลดประวัติรางวัลไม่สำเร็จ: ' + (err?.message || ''))
    }
  }

  const loadInsights = async (d = insightDays) => {
    if (!admin) return
    setInsightsLoading(true)
    try {
      const { data, error } = await supabase.rpc('admin_monster_class_insights', { p_admin_id: admin.id, p_days: d })
      if (error) throw error
      if (data?.ok) {
        setInsights(data)
        setNowMs(Date.now())
      }
    } catch (err: any) {
      showToast('โหลดข้อมูลเชิงลึกไม่สำเร็จ: ' + (err?.message || '') + ' (รัน monster_stats_v2.sql แล้วหรือยัง?)')
    } finally {
      setInsightsLoading(false)
    }
  }

  const awardOf = (userId: string, type: string) => (weekly?.awards || []).find((x: any) => x.user_id === userId && x.award_type === type)

  const toggleAward = async (type: string, userId: string, points?: number | null, rank?: number | null) => {
    if (!admin || !weekly) return
    const given = !awardOf(userId, type)
    setBusy('aw-' + type + userId)
    try {
      const { data, error } = await supabase.rpc('admin_monster_award_set', {
        p_admin_id: admin.id,
        p_week_start: weekly.week_start_date,
        p_user_id: userId,
        p_award_type: type,
        p_given: given,
        p_note: awardNote.trim() || null,
        p_points: points ?? null,
        p_rank: rank ?? null,
      })
      if (error) throw error
      if (!data?.ok) throw new Error(data?.error || 'failed')
      await loadWeekly(weekOffset)
      if (history) loadHistory()
      showToast(given ? '🎁 บันทึกการมอบรางวัลแล้ว' : 'ยกเลิกการมอบรางวัลแล้ว')
    } catch (err: any) {
      showToast('บันทึกไม่สำเร็จ: ' + (err?.message || ''))
    } finally {
      setBusy('')
    }
  }

  // โหลดข้อมูลสถิติแบบเลื่อนโหลด เมื่อเปิดแท็บ/มุมมองนั้นครั้งแรก
  useEffect(() => {
    if (!admin || tab !== 'stats') return
    if (statsView === 'saturday' && !weekly && !weeklyLoading) loadWeekly()
    if (statsView === 'class' && !insights && !insightsLoading) loadInsights()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [admin, tab, statsView])

  const saveSettings = async () => {
    const data = await call(
      'settings',
      'admin_save_monster_settings',
      {
        p_coin_cap: Math.round(Number(settings.daily_coin_cap)),
        p_xp_full_runs: Math.round(Number(settings.xp_full_runs)),
        p_xp_decay: Math.round(Number(settings.xp_decay_percent)),
      },
      '✅ บันทึกรางวัลรวมแล้ว'
    )
    if (data) loadAll(admin.id)
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50">
        <p className="text-sm font-bold text-gray-500">⏳ กำลังโหลด...</p>
      </div>
    )
  }

  const inputCls = 'w-full px-3 py-2 rounded-xl border border-gray-200 text-sm font-bold outline-none focus:ring-2 focus:ring-purple-400 bg-white'
  const weeklyStudents: any[] = weekly?.students || []
  const rankedStudents = weeklyStudents.filter((w) => satGroupFilter === 'ALL' || (w.group_name || 'ทั่วไป') === satGroupFilter)
  const weekRangeText = weekly ? `เสาร์ ${fmtDay(weekly.week_start_date)} – ศุกร์ ${fmtDay(weekly.week_end_date)}` : ''
  const studentName = (id: string) => weeklyStudents.find((s) => s.user_id === id)?.display_name || id
  const catMetric = (type: string, c: any) =>
    type === 'records'
      ? `ทำลายสถิติ ${c.metric} ด่าน (${c.extra} ครั้ง)`
      : type === 'diligence'
        ? `ฝึก ${c.metric} วัน • ตอบ ${c.extra} ข้อ`
        : type === 'improved'
          ? `แม่นยำ +${c.metric} จุด (เป็น ${c.extra}%)`
          : `พิชิตด่านใหม่ ${c.metric} ด่าน`

  const copyAnnouncement = () => {
    if (!weekly) return
    const lines: string[] = [`🎁 ประกาศรางวัลประจำสัปดาห์ (${weekRangeText})`, '']
    for (const c of weekly.categories || []) {
      const given = (weekly.awards || []).filter((x: any) => x.award_type === c.type)
      const names = given.length ? given.map((x: any) => studentName(x.user_id)) : (c.candidates || []).slice(0, 1).map((x: any) => x.display_name)
      if (names.length) lines.push(`${c.label}: ${names.join(', ')}${given.length ? '' : ' (ผู้เข้าชิงอันดับ 1)'}`)
    }
    lines.push('', '⭐ คะแนนขยัน 10 อันดับแรก')
    weeklyStudents
      .filter((s) => s.eligible)
      .slice(0, 10)
      .forEach((s, i) => lines.push(`${i + 1}. ${s.display_name} (${s.group_name || 'ทั่วไป'}) ${s.points} คะแนน — ฝึก ${s.practice_days} วัน, ทำลายสถิติ ${s.records} ครั้ง`))
    navigator.clipboard?.writeText(lines.join('\n'))
    showToast('📋 คัดลอกประกาศรางวัลแล้ว')
  }

  const exportRanking = () => {
    if (!weekly) return
    const rows: (string | number | null | undefined)[][] = [
      ['อันดับ', 'ชื่อ', 'กลุ่มเรียน', 'เลเวล', 'ถึงเกณฑ์', 'คะแนนขยัน', 'วันที่ฝึก', 'ข้อที่ตอบ', 'ความแม่นยำ%', 'ความแม่นยำสัปดาห์ก่อน%', 'ทำลายสถิติ(ครั้ง)', 'ด่านที่ทำลายสถิติ', 'พิชิตครั้งแรก', 'รางวัลที่ได้รับ'],
    ]
    weeklyStudents.forEach((s, i) =>
      rows.push([
        i + 1, s.display_name, s.group_name, s.level, s.eligible ? 'ใช่' : 'ไม่', s.points, s.practice_days, s.answers, s.accuracy, s.prev_accuracy,
        s.records, s.record_stages, s.first_clears, (s.awards || []).map((a: any) => AWARD_LABEL[a.award_type] || a.award_type).join(' / '),
      ])
    )
    downloadCsv(`รางวัลประจำสัปดาห์_${weekly.week_start_date}.csv`, rows)
  }

  const exportRecordLog = () => {
    if (!weekly) return
    const rows: (string | number | null | undefined)[][] = [['ชื่อ', 'กลุ่มเรียน', 'ด่าน', 'ชนิด', 'คะแนนที่ทำได้', 'คะแนนเดิม', 'เวลาที่ใช้(วินาที)', 'เวลาเดิม(วินาที)', 'วัน-เวลาที่ทำได้']]
    weeklyStudents.forEach((s) =>
      (s.top_records || []).forEach((r: any) =>
        rows.push([s.display_name, s.group_name, `${r.stage_emoji || ''}${r.stage_name}`, recordBadge(r.record_type).label, r.score, r.prev_best_score, r.duration_ms != null ? (r.duration_ms / 1000).toFixed(1) : '', r.prev_best_ms != null ? (r.prev_best_ms / 1000).toFixed(1) : '', fmtDate(r.broken_at)])
      )
    )
    downloadCsv(`บันทึกการทำลายสถิติ_${weekly.week_start_date}.csv`, rows)
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 pb-16">
      <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-purple-100 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-3">
          <button type="button" onClick={() => router.push('/dashboard')} className="text-sm font-bold text-purple-600 hover:underline cursor-pointer">
            ← กลับหน้าหลัก
          </button>
          <h1 className="font-extrabold text-gray-800 text-base">👹 ตั้งค่าเกมปราบอสูรเลขคณิต</h1>
          <span />
        </div>
      </header>

      {toast && <div className="fixed top-20 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 bg-gray-900 text-white text-xs font-bold rounded-full shadow-xl max-w-[90vw]">{toast}</div>}

      <main className="max-w-5xl mx-auto px-4 sm:px-6 mt-5 space-y-5">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['stages', '⚔️ ด่านและอสูร'],
              ['topics', '🧮 ความยากรายหัวข้อ'],
              ['rewards', '🎁 รางวัลรวม'],
              ['stats', '📊 สถิติ'],
            ] as [Tab, string][]
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTab(k)}
              className={`px-4 py-2 rounded-2xl text-xs font-extrabold border-2 cursor-pointer transition ${
                tab === k ? 'bg-purple-600 text-white border-purple-600' : 'bg-white text-gray-700 border-gray-200 hover:border-purple-300'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        {/* ===== ด่าน ===== */}
        {tab === 'stages' && (
          <section className="space-y-4">
            <p className="text-[11px] font-bold text-gray-500">
              ระดับความยาก 1-5 ของแต่ละหัวข้อตั้งที่แท็บ "ความยากรายหัวข้อ" — น้ำหนักหัวข้อ = โอกาสที่หัวข้อนั้นจะออก (0 = ไม่ออก, ใส่ค่ามากกว่า 0 เฉพาะเรื่องที่ต้องการฝึกหรือผสมได้อิสระ)
            </p>
            {stageDrafts.map((d, idx) => (
              <div key={d.id ?? `new-${idx}`} className={`rounded-3xl border p-4 space-y-3 ${d.enabled ? 'bg-white/95 border-purple-100' : 'bg-gray-50 border-gray-200'}`}>
                <div className="grid grid-cols-12 gap-2 items-end">
                  <label className="col-span-3 sm:col-span-1 space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">อีโมจิ</span>
                    <input className={inputCls} value={d.emoji} maxLength={8} onChange={(e) => patchStage(idx, { emoji: e.target.value })} />
                  </label>
                  <label className="col-span-9 sm:col-span-4 space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">ชื่อด่าน/อสูร</span>
                    <input className={inputCls} value={d.name} maxLength={40} onChange={(e) => patchStage(idx, { name: e.target.value })} />
                  </label>
                  <label className="col-span-8 sm:col-span-4 space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">คำอธิบายสั้น</span>
                    <input className={inputCls} value={d.description} maxLength={120} onChange={(e) => patchStage(idx, { description: e.target.value })} />
                  </label>
                  <label className="col-span-4 sm:col-span-1 space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">ลำดับ</span>
                    <input type="number" className={inputCls} value={d.sort_order} onChange={(e) => patchStage(idx, { sort_order: e.target.value })} />
                  </label>
                  <label className="col-span-12 sm:col-span-2 flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer pb-2">
                    <input type="checkbox" checked={d.enabled} onChange={(e) => patchStage(idx, { enabled: e.target.checked })} className="w-4 h-4 accent-purple-600" />
                    เปิดให้เล่น
                  </label>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STAGE_NUM_FIELDS.map((f) => (
                    <label key={f.k} className="space-y-1">
                      <span className="text-[11px] font-extrabold text-gray-600">{f.label}</span>
                      <input
                        type="number"
                        min={f.min}
                        max={f.max}
                        className={inputCls}
                        value={d[f.k as keyof StageDraft] as string}
                        onChange={(e) => patchStage(idx, { [f.k]: e.target.value } as any)}
                      />
                    </label>
                  ))}
                  <label className="space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">ระดับความยาก เริ่ม (1-5)</span>
                    <input type="number" min={1} max={5} className={inputCls} value={d.level_min} onChange={(e) => patchStage(idx, { level_min: e.target.value })} />
                  </label>
                  <label className="space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">ระดับความยาก สูงสุด (1-5)</span>
                    <input type="number" min={1} max={5} className={inputCls} value={d.level_max} onChange={(e) => patchStage(idx, { level_max: e.target.value })} />
                  </label>
                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] font-extrabold text-gray-600">วิธีตอบ</span>
                    <select className={inputCls} value={d.input_mode} onChange={(e) => patchStage(idx, { input_mode: e.target.value })}>
                      <option value="type">⌨️ พิมพ์ตอบ (แป้นตัวเลข / คีย์บอร์ด)</option>
                      <option value="choice">👆 เลือกตอบ 4 ตัวเลือก</option>
                    </select>
                  </label>
                </div>

                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-[11px] font-extrabold text-gray-600">น้ำหนักหัวข้อที่ออกในด่านนี้ (0 = ไม่ออก, สูง = ออกบ่อย)</p>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['add_only', 'เฉพาะบวก'],
                          ['add_sub', 'ผสม บวก-ลบ'],
                          ['mul_div', 'ผสม คูณ-หาร'],
                          ['all_basic', 'ผสม 4 เครื่องหมาย'],
                          ['prime_only', 'เฉพาะจำนวนเฉพาะ'],
                          ['poly_only', 'เฉพาะแยกตัวประกอบ'],
                          ['fraction_only', 'เฉพาะเศษส่วนและจำนวนคละ'],
                        ] as [any, string][]
                      ).map(([pKey, pLabel]) => (
                        <button
                          key={pKey}
                          type="button"
                          onClick={() => applyPresetWeights(idx, pKey)}
                          className="px-2 py-0.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 text-[10px] font-extrabold cursor-pointer"
                        >
                          {pLabel}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
                    {topics.map((t) => (
                      <label key={t.topic} className={`rounded-xl border px-2 py-1.5 space-y-1 ${Number(d.weights[t.topic]) > 0 ? 'border-emerald-300 bg-emerald-50' : 'border-gray-200 bg-gray-50'}`}>
                        <span className="block text-[10px] font-extrabold text-gray-700 leading-tight">{t.label}{!t.enabled && ' (ปิด)'}</span>
                        <input
                          type="number"
                          min={0}
                          max={20}
                          className="w-full px-2 py-1 rounded-lg border border-gray-200 text-xs font-bold bg-white"
                          value={d.weights[t.topic] ?? '0'}
                          onChange={(e) => patchStage(idx, { weights: { ...d.weights, [t.topic]: e.target.value } })}
                        />
                      </label>
                    ))}
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => saveStage(idx)}
                    disabled={busy === 'stage-' + idx}
                    className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl cursor-pointer"
                  >
                    {busy === 'stage-' + idx ? 'กำลังบันทึก...' : d.id === null ? '💾 สร้างด่านนี้' : '💾 บันทึกด่าน'}
                  </button>
                  <button
                    type="button"
                    onClick={() => patchStage(idx, { reward_coins: d.reward_xp, perfect_bonus_coins: d.perfect_bonus_xp })}
                    className="px-4 py-2.5 bg-amber-100 hover:bg-amber-200 text-amber-800 font-extrabold text-xs rounded-2xl cursor-pointer"
                  >
                    ⚖️ ให้เหรียญ = XP
                  </button>
                  <button type="button" onClick={() => deleteStage(idx)} className="px-4 py-2.5 bg-rose-100 hover:bg-rose-200 text-rose-700 font-extrabold text-xs rounded-2xl cursor-pointer">
                    🗑️ {d.id === null ? 'ยกเลิก' : 'ลบด่าน'}
                  </button>
                </div>
              </div>
            ))}
            <button
              type="button"
              onClick={() => setStageDrafts((prev) => [...prev, newStageDraft(topics)])}
              className="w-full py-3 rounded-2xl border-2 border-dashed border-purple-300 text-purple-700 hover:bg-purple-50 font-extrabold text-sm cursor-pointer"
            >
              + เพิ่มด่านใหม่
            </button>
          </section>
        )}

        {/* ===== ความยากรายหัวข้อ ===== */}
        {tab === 'topics' && (
          <section className="space-y-3">
            <p className="text-[11px] font-bold text-gray-500">
              แต่ละหัวข้อมี 5 ระดับความยาก ตั้งจำนวนหลัก จำนวนติดลบ เพดานตัวเลข และกด "🎲 ตัวอย่าง" เพื่อสุ่มดูโจทย์จริงได้ทันที
            </p>
            {topics.map((t) => {
              const d = topicDrafts[t.topic]
              if (!d) return null
              const open = openTopic === t.topic
              return (
                <div key={t.topic} className="rounded-3xl bg-white/95 border border-purple-100 p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button type="button" onClick={() => setOpenTopic(open ? '' : t.topic)} className="text-sm font-black text-gray-800 cursor-pointer text-left">
                      {open ? '▼' : '▶'} {t.label}
                    </button>
                    <label className="flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={d.enabled}
                        onChange={(e) => setTopicDrafts((prev) => ({ ...prev, [t.topic]: { ...prev[t.topic], enabled: e.target.checked } }))}
                        className="w-4 h-4 accent-purple-600"
                      />
                      เปิดใช้หัวข้อนี้
                    </label>
                  </div>

                  {open && (
                    <>
                      <div className="overflow-x-auto">
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="text-left text-gray-500">
                              <th className="py-1 pr-2 font-extrabold">ค่า</th>
                              {[1, 2, 3, 4, 5].map((lv) => (
                                <th key={lv} className="py-1 px-1 font-extrabold text-center">ระดับ {lv}</th>
                              ))}
                            </tr>
                          </thead>
                          <tbody>
                            {t.param_schema.map((f: any) => (
                              <tr key={f.key}>
                                <td className="py-1 pr-2 font-bold text-gray-700 whitespace-nowrap">{f.label}</td>
                                {[1, 2, 3, 4, 5].map((lv) => (
                                  <td key={lv} className="py-1 px-1">
                                    {f.type === 'number' ? (
                                      <input
                                        type="number"
                                        min={f.min}
                                        max={f.max}
                                        className="w-20 px-2 py-1.5 rounded-lg border border-gray-200 font-bold bg-white"
                                        value={d.levels[String(lv)]?.[f.key] ?? ''}
                                        onChange={(e) =>
                                          setTopicDrafts((prev) => ({
                                            ...prev,
                                            [t.topic]: { ...prev[t.topic], levels: { ...prev[t.topic].levels, [String(lv)]: { ...prev[t.topic].levels[String(lv)], [f.key]: e.target.value } } },
                                          }))
                                        }
                                      />
                                    ) : (
                                      <select
                                        className="px-1.5 py-1.5 rounded-lg border border-gray-200 font-bold bg-white"
                                        value={d.levels[String(lv)]?.[f.key] ?? ''}
                                        onChange={(e) =>
                                          setTopicDrafts((prev) => ({
                                            ...prev,
                                            [t.topic]: { ...prev[t.topic], levels: { ...prev[t.topic].levels, [String(lv)]: { ...prev[t.topic].levels[String(lv)], [f.key]: e.target.value } } },
                                          }))
                                        }
                                      >
                                        {f.options.map((o: any) => (
                                          <option key={o.value} value={o.value}>
                                            {o.label}
                                          </option>
                                        ))}
                                      </select>
                                    )}
                                  </td>
                                ))}
                              </tr>
                            ))}
                            <tr>
                              <td className="py-1.5 pr-2" />
                              {[1, 2, 3, 4, 5].map((lv) => (
                                <td key={lv} className="py-1.5 px-1 text-center">
                                  <button
                                    type="button"
                                    onClick={() => previewTopic(t, lv)}
                                    disabled={busy === 'prev-' + t.topic + lv}
                                    className="px-2 py-1 rounded-lg bg-amber-100 hover:bg-amber-200 text-amber-800 font-extrabold cursor-pointer"
                                  >
                                    🎲 ตัวอย่าง
                                  </button>
                                </td>
                              ))}
                            </tr>
                          </tbody>
                        </table>
                      </div>

                      {[1, 2, 3, 4, 5].map((lv) =>
                        samples[`${t.topic}-${lv}`] ? (
                          <div key={lv} className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs font-bold text-amber-900">
                            <span className="font-black">ระดับ {lv}:</span>{' '}
                            {samples[`${t.topic}-${lv}`].map((q: any, i: number) => (
                              <span key={i} className="inline-block mr-3">
                                {q.text.includes('?') ? q.text.replace('?', q.answer) : `${q.text} → ${q.answer}`}
                              </span>
                            ))}
                          </div>
                        ) : null
                      )}
                    </>
                  )}

                  <button
                    type="button"
                    onClick={() => saveTopic(t)}
                    disabled={busy === 'topic-' + t.topic}
                    className="px-5 py-2 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl cursor-pointer"
                  >
                    {busy === 'topic-' + t.topic ? 'กำลังบันทึก...' : '💾 บันทึกหัวข้อนี้'}
                  </button>
                </div>
              )
            })}
          </section>
        )}

        {/* ===== รางวัลรวม ===== */}
        {tab === 'rewards' && (
          <section className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-4">
            <h2 className="text-sm font-black text-gray-800 flex items-center gap-1.5"><CoinIcon className="w-4 h-4 inline-block align-text-bottom" /> กติการางวัลรวมของเกมนี้</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-xs font-extrabold text-gray-600">เหรียญจากเกมนี้สูงสุดต่อวัน (ต่อคน)</span>
                <input type="number" min={0} className={inputCls} value={settings.daily_coin_cap} onChange={(e) => setSettings((p) => ({ ...p, daily_coin_cap: e.target.value }))} />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-extrabold text-gray-600">ชนะกี่ครั้ง/วัน ที่ยังได้ XP เต็ม</span>
                <input type="number" min={0} className={inputCls} value={settings.xp_full_runs} onChange={(e) => setSettings((p) => ({ ...p, xp_full_runs: e.target.value }))} />
              </label>
              <label className="space-y-1">
                <span className="text-xs font-extrabold text-gray-600">หลังจากนั้นได้ XP กี่ %</span>
                <input type="number" min={0} max={100} className={inputCls} value={settings.xp_decay_percent} onChange={(e) => setSettings((p) => ({ ...p, xp_decay_percent: e.target.value }))} />
              </label>
            </div>
            <button
              type="button"
              onClick={saveSettings}
              disabled={busy === 'settings'}
              className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl cursor-pointer"
            >
              {busy === 'settings' ? 'กำลังบันทึก...' : '💾 บันทึกรางวัลรวม'}
            </button>
            <div className="border-t border-dashed border-purple-200 pt-4 space-y-3">
              <h3 className="text-sm font-black text-gray-800">👥 โหมดหลายคน (แข่งกัน / ช่วยกันสู้)</h3>
              <label className="flex items-center gap-2 text-xs font-extrabold text-gray-700 cursor-pointer">
                <input type="checkbox" checked={mp.mp_enabled} onChange={(e) => setMp((p) => ({ ...p, mp_enabled: e.target.checked }))} className="w-4 h-4 accent-purple-600" />
                เปิดให้เล่นโหมดหลายคน
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                {(
                  [
                    ['mp_max_players', 'ผู้เล่นสูงสุดต่อห้อง (2-500)'],
                    ['versus_first_percent', 'แข่งกัน: อันดับ 1 ได้ (% ของรางวัลด่าน)'],
                    ['versus_podium_percent', 'แข่งกัน: อันดับ 2-3 ได้ (%)'],
                    ['versus_part_percent', 'แข่งกัน: อันดับอื่นที่ตอบถูก ≥1 ข้อ ได้ (%)'],
                    ['coop_reward_percent', 'ช่วยกันสู้ (ชนะ): ทุกคนที่มีส่วนร่วมได้เท่ากัน (%)'],
                    ['coop_min_correct', 'ช่วยกันสู้: ต้องตอบถูกอย่างน้อยกี่ข้อถึงจะได้รางวัล'],
                  ] as [keyof typeof mp, string][]
                ).map(([k, label]) => (
                  <label key={k} className="space-y-1">
                    <span className="text-[11px] font-extrabold text-gray-600">{label}</span>
                    <input type="number" min={0} className={inputCls} value={mp[k] as string} onChange={(e) => setMp((p) => ({ ...p, [k]: e.target.value }))} />
                  </label>
                ))}
              </div>
              <button
                type="button"
                onClick={saveMp}
                disabled={busy === 'mp'}
                className="px-5 py-2.5 bg-purple-600 hover:bg-purple-700 disabled:opacity-50 text-white font-extrabold text-xs rounded-2xl cursor-pointer"
              >
                {busy === 'mp' ? 'กำลังบันทึก...' : '💾 บันทึกการตั้งค่าโหมดหลายคน'}
              </button>
            </div>
          </section>
        )}

        {/* ===== สถิติ ===== */}
        {tab === 'stats' && (
          <section className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              {(
                [
                  ['saturday', '🎁 รางวัลประจำสัปดาห์'],
                  ['class', '🏫 ภาพรวมห้อง & ควรช่วยใคร'],
                  ['users', '👤 รายบุคคล & พัฒนาการ'],
                ] as ['saturday' | 'class' | 'users', string][]
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => {
                    setStatsView(k)
                    if (k === 'users' && userList.length === 0) loadUsers()
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-extrabold border-2 cursor-pointer transition ${
                    statsView === k ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-700 border-gray-200 hover:border-indigo-300'
                  }`}
                >
                  {label}
                </button>
              ))}
              {statsView === 'users' && (
                <select
                  value={days}
                  onChange={(e) => {
                    const v = Number(e.target.value)
                    setDays(v)
                    loadUsers(v)
                    setDetail(null)
                  }}
                  className="px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer"
                >
                  <option value={7}>7 วันล่าสุด</option>
                  <option value={30}>30 วันล่าสุด</option>
                  <option value={90}>90 วันล่าสุด</option>
                </select>
              )}
            </div>

            {/* มุมมอง 1: รางวัลประจำสัปดาห์ (เสาร์–ศุกร์) */}
            {statsView === 'saturday' && (
              <div className="space-y-4">
                <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <h2 className="text-sm font-black text-gray-800">🎁 รางวัลประจำสัปดาห์ (แจกทุกวันเสาร์)</h2>
                      <p className="text-[11px] font-bold text-gray-500">
                        {weekly ? `รอบ ${weekRangeText}${weekly.is_current ? ' • สัปดาห์นี้ ยังไม่จบ ผลอาจเปลี่ยน' : ''}` : weeklyLoading ? '⏳ กำลังคำนวณ...' : ''}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {(
                        [
                          [-1, 'รอบที่จบล่าสุด'],
                          [0, 'สัปดาห์นี้'],
                          [-2, '2 สัปดาห์ก่อน'],
                          [-3, '3 สัปดาห์ก่อน'],
                          [-4, '4 สัปดาห์ก่อน'],
                        ] as [number, string][]
                      ).map(([v, label]) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => {
                            setWeekOffset(v)
                            loadWeekly(v)
                          }}
                          className={`px-3 py-1.5 rounded-full text-[11px] font-black border cursor-pointer ${
                            weekOffset === v ? 'bg-amber-500 text-white border-amber-500' : 'bg-white text-gray-600 border-gray-200 hover:border-amber-300'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <details className="rounded-2xl bg-amber-50/70 border border-amber-100 px-4 py-2.5">
                    <summary className="text-xs font-black text-amber-900 cursor-pointer">📏 เกณฑ์การให้รางวัลและวิธีคิดคะแนนขยัน</summary>
                    <div className="mt-2 space-y-2 text-[11px] font-bold text-gray-600">
                      <p>
                        <span className="font-black text-gray-800">สิทธิ์เข้าชิง:</span> ฝึกอย่างน้อย{' '}
                        <input value={minDays} onChange={(e) => setMinDays(e.target.value.replace(/\D/g, ''))} className="w-10 px-1 py-0.5 rounded border border-gray-300 text-center font-black" /> วัน
                        และตอบอย่างน้อย{' '}
                        <input value={minAnswers} onChange={(e) => setMinAnswers(e.target.value.replace(/\D/g, ''))} className="w-14 px-1 py-0.5 rounded border border-gray-300 text-center font-black" /> ข้อ ในสัปดาห์นั้น
                        <button type="button" onClick={() => loadWeekly()} className="ml-2 px-2.5 py-1 rounded-lg bg-amber-500 text-white font-black cursor-pointer">
                          คำนวณใหม่
                        </button>
                      </p>
                      <p>
                        <span className="font-black text-gray-800">คะแนนขยัน (เต็ม 195):</span> 10 ต่อวันที่ฝึก (สูงสุด 7 วัน) + 15 ต่อด่านที่ทำลายสถิติได้ (นับด่านละครั้ง สูงสุด 5 ด่าน) + 10 ต่อการพิชิตด่านใหม่ครั้งแรก (สูงสุด 3) + 20 ถ้าตอบ
                        ≥ 50 ข้อและแม่นยำ ≥ 80%
                      </p>
                      <p>
                        <span className="font-black text-gray-800">ทำไมนับด่านละครั้ง:</span> กันการเล่นด่านง่ายซ้ำๆ เพื่อทำลายสถิติเล็กๆ น้อยๆ สะสมแต้ม — รางวัลจะตกกับคนที่ฝึกหลากหลายและสม่ำเสมอ
                      </p>
                      <p>
                        <span className="font-black text-gray-800">ทำลายสถิติ =</span> คะแนนสูงกว่าเดิมของตัวเองในด่านนั้น หรือเวลาเร็วกว่าเดิม (นับเฉพาะรอบที่ชนะ) ส่วนการชนะด่านนั้นครั้งแรกนับแยกเป็น "พิชิตครั้งแรก"
                      </p>
                    </div>
                  </details>
                </div>

                {weeklyLoading && !weekly && <p className="text-center text-xs font-bold text-gray-400 py-8">⏳ กำลังคำนวณรางวัล...</p>}

                {weekly && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-center">
                      {[
                        ['นักเรียนที่ฝึก', `${weekly.summary?.active_students ?? 0}/${weekly.summary?.total_students ?? 0}`, weekly.summary?.prev_active != null ? `สัปดาห์ก่อน ${weekly.summary.prev_active} คน` : ''],
                        ['ข้อที่ตอบรวม', weekly.summary?.answers ?? 0, `สัปดาห์ก่อน ${weekly.summary?.prev_answers ?? 0}`],
                        ['ความแม่นยำรวม', weekly.summary?.accuracy != null ? `${weekly.summary.accuracy}%` : '-', ''],
                        ['ทำลายสถิติรวม', `${weekly.summary?.records ?? 0} ครั้ง`, `พิชิตใหม่ ${weekly.summary?.first_clears ?? 0} ด่าน`],
                        ['ถึงเกณฑ์ชิงรางวัล', `${weekly.summary?.eligible_students ?? 0} คน`, ''],
                      ].map(([l, v, sub]) => (
                        <div key={l as string} className="rounded-2xl bg-white/95 border border-purple-100 py-2.5 px-1">
                          <p className="text-lg font-black text-purple-700">{v as any}</p>
                          <p className="text-[10px] font-bold text-gray-500">{l}</p>
                          {sub ? <p className="text-[9px] font-bold text-gray-400">{sub as string}</p> : null}
                        </div>
                      ))}
                    </div>

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-800">🏅 ผู้เข้าชิงรางวัล (แนะนำอัตโนมัติ — ผู้ใหญ่เป็นผู้ตัดสินสุดท้าย)</h3>
                        <input
                          value={awardNote}
                          onChange={(e) => setAwardNote(e.target.value)}
                          placeholder="ของรางวัล/หมายเหตุ เช่น สติกเกอร์ทอง (ถ้ามี)"
                          className="w-full sm:w-72 px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold outline-none focus:ring-2 focus:ring-amber-300"
                        />
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {(weekly.categories || []).map((c: any) => (
                          <div key={c.type} className="rounded-2xl border border-amber-200 bg-gradient-to-br from-amber-50/60 to-white p-3.5 space-y-2">
                            <div>
                              <p className="text-sm font-black text-gray-800">{c.label}</p>
                              <p className="text-[10px] font-bold text-gray-500">{c.rule}</p>
                            </div>
                            {(c.candidates || []).length === 0 ? (
                              <p className="text-[11px] font-bold text-gray-400 py-2">ยังไม่มีผู้เข้าชิงที่ถึงเกณฑ์ในสัปดาห์นี้</p>
                            ) : (
                              <div className="space-y-1.5">
                                {(c.candidates || []).map((cand: any) => {
                                  const got = awardOf(cand.user_id, c.type)
                                  return (
                                    <div key={cand.user_id} className="flex items-center justify-between gap-2 rounded-xl bg-white border border-gray-100 px-2.5 py-1.5">
                                      <div className="min-w-0">
                                        <p className="text-xs font-black text-gray-800 truncate">
                                          {cand.rk === 1 ? '🥇' : cand.rk === 2 ? '🥈' : '🥉'} {cand.display_name}{' '}
                                          <span className="text-[10px] font-bold text-gray-400">({cand.group_name || 'ทั่วไป'})</span>
                                        </p>
                                        <p className="text-[10px] font-bold text-gray-500">{catMetric(c.type, cand)}</p>
                                      </div>
                                      <button
                                        type="button"
                                        disabled={busy === 'aw-' + c.type + cand.user_id}
                                        onClick={() => toggleAward(c.type, cand.user_id, cand.points, cand.rk)}
                                        className={`shrink-0 px-2.5 py-1 rounded-lg text-[10px] font-black cursor-pointer disabled:opacity-50 ${
                                          got ? 'bg-emerald-500 text-white' : 'bg-amber-100 hover:bg-amber-200 text-amber-900'
                                        }`}
                                        title={got?.note ? `หมายเหตุ: ${got.note}` : ''}
                                      >
                                        {got ? '✓ มอบแล้ว' : '🎁 มอบรางวัล'}
                                      </button>
                                    </div>
                                  )
                                })}
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-800">⭐ อันดับคะแนนขยัน และบันทึกการทำลายสถิติ</h3>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            value={satGroupFilter}
                            onChange={(e) => setSatGroupFilter(e.target.value)}
                            className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer"
                          >
                            <option value="ALL">ทุกกลุ่มเรียน ({weeklyStudents.length} คน)</option>
                            {Array.from(new Set(weeklyStudents.map((w) => w.group_name || 'ทั่วไป')))
                              .sort()
                              .map((g) => (
                                <option key={g as string} value={g as string}>
                                  {g as string}
                                </option>
                              ))}
                          </select>
                          <button type="button" onClick={copyAnnouncement} className="px-3 py-1.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-black cursor-pointer">
                            📋 คัดลอกประกาศ
                          </button>
                          <button type="button" onClick={exportRanking} className="px-3 py-1.5 rounded-xl bg-indigo-500 hover:bg-indigo-600 text-white text-xs font-black cursor-pointer">
                            ⬇️ CSV อันดับ
                          </button>
                          <button type="button" onClick={exportRecordLog} className="px-3 py-1.5 rounded-xl bg-purple-500 hover:bg-purple-600 text-white text-xs font-black cursor-pointer">
                            ⬇️ CSV บันทึกสถิติ
                          </button>
                        </div>
                      </div>

                      {rankedStudents.length === 0 ? (
                        <div className="rounded-2xl bg-gray-50 border border-gray-100 p-8 text-center space-y-1">
                          <p className="text-2xl">🌱</p>
                          <p className="text-sm font-black text-gray-700">ยังไม่มีนักเรียนฝึกในรอบนี้</p>
                          <p className="text-xs font-bold text-gray-400">เมื่อเด็กเล่นและตอบคำถาม ข้อมูลจะขึ้นอัตโนมัติที่นี่</p>
                        </div>
                      ) : (
                        <div className="space-y-2">
                          {rankedStudents.map((s: any, idx: number) => {
                            const open = openStudent === s.user_id
                            const custom = awardOf(s.user_id, 'custom')
                            return (
                              <div key={s.user_id} className={`rounded-2xl border p-3 space-y-2 ${s.eligible ? 'border-amber-200 bg-amber-50/40' : 'border-gray-100 bg-gray-50/60'}`}>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="w-7 h-7 rounded-full bg-white border border-amber-200 text-[11px] font-black flex items-center justify-center shrink-0">
                                      {s.eligible ? (idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : idx + 1) : '–'}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="text-sm font-black text-gray-800 truncate">
                                        {s.display_name} <span className="text-[11px] font-bold text-gray-400">({s.group_name || 'ทั่วไป'} • Lv.{s.level})</span>
                                      </p>
                                      <div className="flex flex-wrap gap-1 mt-0.5">
                                        <span className="px-1.5 py-0.5 rounded-full bg-indigo-100 text-indigo-800 text-[10px] font-black">📆 {s.practice_days}/7 วัน</span>
                                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${accColor(s.accuracy)}`}>
                                          ✍️ {s.answers} ข้อ • {s.accuracy ?? '-'}%
                                        </span>
                                        <span className="px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-black">
                                          🏅 {s.records} ครั้ง/{s.record_stages} ด่าน
                                        </span>
                                        {s.first_clears > 0 && <span className="px-1.5 py-0.5 rounded-full bg-emerald-100 text-emerald-800 text-[10px] font-black">🌟 พิชิตใหม่ {s.first_clears}</span>}
                                        {s.acc_delta != null && s.acc_delta !== 0 && (
                                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${s.acc_delta > 0 ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                                            {s.acc_delta > 0 ? '▲' : '▼'} {Math.abs(s.acc_delta)} จุดจากสัปดาห์ก่อน
                                          </span>
                                        )}
                                        {(s.awards || []).map((a: any, i: number) => (
                                          <span key={i} className="px-1.5 py-0.5 rounded-full bg-yellow-200 text-yellow-900 text-[10px] font-black">
                                            {AWARD_LABEL[a.award_type] || a.award_type}
                                          </span>
                                        ))}
                                      </div>
                                      {!s.eligible && (
                                        <p className="text-[10px] font-bold text-gray-400 mt-0.5">
                                          ยังไม่ถึงเกณฑ์ (ฝึก {s.practice_days}/{weekly.params?.min_days} วัน, ตอบ {s.answers}/{weekly.params?.min_answers} ข้อ)
                                        </p>
                                      )}
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-2 shrink-0">
                                    <div className="text-right" title={`วันฝึก ${s.pts_days} + ทำลายสถิติ ${s.pts_records} + พิชิตใหม่ ${s.pts_first} + แม่นยำ ${s.pts_acc}`}>
                                      <p className="text-lg font-black text-amber-700 leading-none">{s.points}</p>
                                      <p className="text-[9px] font-bold text-gray-400">คะแนนขยัน</p>
                                    </div>
                                    <button
                                      type="button"
                                      onClick={() => setOpenStudent(open ? '' : s.user_id)}
                                      className="px-2.5 py-1 rounded-lg bg-white border border-amber-200 text-[10px] font-black text-amber-800 cursor-pointer"
                                    >
                                      {open ? 'ซ่อน' : 'ดูบันทึกสถิติ'}
                                    </button>
                                  </div>
                                </div>

                                {open && (
                                  <div className="space-y-2">
                                    <p className="text-[10px] font-bold text-gray-500">
                                      ที่มาของคะแนน: วันฝึก {s.pts_days} + ทำลายสถิติ {s.pts_records} + พิชิตด่านใหม่ {s.pts_first} + แม่นยำสูง {s.pts_acc}
                                    </p>
                                    {(s.top_records || []).length === 0 ? (
                                      <p className="text-[11px] font-bold text-gray-400">ไม่มีการทำลายสถิติในสัปดาห์นี้</p>
                                    ) : (
                                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                        {(s.top_records || []).slice(0, 3).map((rec: any, i: number) => {
                                          const badge = recordBadge(rec.record_type)
                                          return (
                                            <div key={i} className="rounded-xl bg-white border border-amber-100 p-2.5 text-[11px] space-y-0.5">
                                              <div className="flex items-center justify-between gap-1">
                                                <span className="font-black text-gray-800 truncate">
                                                  {rec.stage_emoji || '👹'} {rec.stage_name}
                                                </span>
                                                <span className={`px-1.5 rounded-full text-[9px] font-black shrink-0 ${badge.cls}`}>{badge.label}</span>
                                              </div>
                                              <p className="font-extrabold text-indigo-700">
                                                🏅 {rec.score} แต้ม • ⏱️ {fmtSec(rec.duration_ms)}
                                                {rec.prev_best_score != null && <span className="text-[10px] font-bold text-gray-400"> (เดิม {rec.prev_best_score} แต้ม / {fmtSec(rec.prev_best_ms)})</span>}
                                              </p>
                                              <p className="text-[10px] font-bold text-gray-500">🗓️ {fmtDate(rec.broken_at)}</p>
                                            </div>
                                          )
                                        })}
                                      </div>
                                    )}
                                    <div className="flex flex-wrap gap-2">
                                      <button
                                        type="button"
                                        disabled={busy === 'aw-custom' + s.user_id}
                                        onClick={() => toggleAward('custom', s.user_id, s.points, null)}
                                        className={`px-3 py-1.5 rounded-lg text-[11px] font-black cursor-pointer disabled:opacity-50 ${custom ? 'bg-emerald-500 text-white' : 'bg-white border border-amber-200 text-amber-800'}`}
                                      >
                                        {custom ? '✓ มอบรางวัลพิเศษแล้ว' : '🎁 มอบรางวัลพิเศษ (ตามดุลยพินิจ)'}
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setStatsView('users')
                                          if (userList.length === 0) loadUsers()
                                          openDetail(s.user_id)
                                        }}
                                        className="px-3 py-1.5 rounded-lg bg-purple-100 hover:bg-purple-200 text-purple-800 text-[11px] font-black cursor-pointer"
                                      >
                                        ดูวิเคราะห์รายบุคคล →
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="text-sm font-black text-gray-800">📜 ประวัติผู้ได้รับรางวัลย้อนหลัง</h3>
                        <button
                          type="button"
                          onClick={() => {
                            const next = !showHistory
                            setShowHistory(next)
                            if (next && !history) loadHistory()
                          }}
                          className="px-3 py-1.5 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-800 text-xs font-black cursor-pointer"
                        >
                          {showHistory ? 'ซ่อน' : 'แสดง 12 สัปดาห์ล่าสุด'}
                        </button>
                      </div>
                      {showHistory &&
                        (!history ? (
                          <p className="text-[11px] font-bold text-gray-400">⏳ กำลังโหลด...</p>
                        ) : (history.weeks || []).length === 0 ? (
                          <p className="text-[11px] font-bold text-gray-400">ยังไม่เคยบันทึกการมอบรางวัล</p>
                        ) : (
                          <div className="space-y-3">
                            {(history.totals || []).length > 0 && (
                              <div className="flex flex-wrap gap-1.5">
                                <span className="text-[11px] font-black text-gray-600">ได้รางวัลสะสมมากสุด:</span>
                                {(history.totals || []).slice(0, 5).map((x: any) => (
                                  <span key={x.user_id} className="px-2 py-0.5 rounded-full bg-yellow-100 text-yellow-900 text-[10px] font-black">
                                    {x.name} × {x.n}
                                  </span>
                                ))}
                              </div>
                            )}
                            {(history.weeks || []).map((w: any) => (
                              <div key={w.week_start} className="rounded-2xl border border-gray-100 bg-gray-50/70 p-3 space-y-1">
                                <p className="text-[11px] font-black text-gray-700">รอบเสาร์ {fmtDay(w.week_start)}</p>
                                {(w.awards || []).map((a: any, i: number) => (
                                  <p key={i} className="text-[11px] font-bold text-gray-600">
                                    {AWARD_LABEL[a.award_type] || a.award_type} — <span className="font-black text-gray-800">{a.name}</span> ({a.group_name || 'ทั่วไป'})
                                    {a.note ? ` • ${a.note}` : ''}
                                  </p>
                                ))}
                              </div>
                            ))}
                          </div>
                        ))}
                    </div>
                  </>
                )}
              </div>
            )}

            {/* มุมมอง 2: ภาพรวมห้อง */}
            {statsView === 'class' && (
              <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-4">
                <h2 className="text-sm font-black text-gray-800">📊 ภาพรวมห้อง 30 วันล่าสุด</h2>
                {stats ? (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-6 gap-2 text-center">
                      {[
                        ['ผู้เล่น', stats.totals.players],
                        ['เล่นจบ', stats.totals.runs],
                        ['ชนะ', stats.totals.wins],
                        ['ทำลายสถิติสัปดาห์นี้', stats.totals.records_broken_week ?? 0],
                        ['เหรียญที่แจก', stats.totals.coins],
                        ['XP ที่แจก', stats.totals.xp],
                      ].map(([l, v]) => (
                        <div key={l as string} className="rounded-2xl bg-purple-50 py-2.5 px-1">
                          <p className="text-lg font-black text-purple-700">{v as number}</p>
                          <p className="text-[10px] font-bold text-gray-500">{l}</p>
                        </div>
                      ))}
                    </div>
                    <div>
                      <p className="text-xs font-black text-gray-700 mb-2">ความแม่นยำรายหัวข้อ (เรียงตามจำนวนข้อที่ฝึก)</p>
                      {stats.topics.length === 0 ? (
                        <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อมูล</p>
                      ) : (
                        <div className="space-y-1.5">
                          {stats.topics.map((t: any) => (
                            <div key={t.topic} className="flex items-center gap-3">
                              <span className="w-36 text-xs font-bold text-gray-700 truncate">{t.label || t.topic}</span>
                              <div className="flex-1 h-3 rounded-full bg-gray-100 overflow-hidden">
                                <div className={`h-full ${t.accuracy >= 75 ? 'bg-emerald-500' : t.accuracy >= 50 ? 'bg-amber-400' : 'bg-rose-500'}`} style={{ width: `${t.accuracy}%` }} />
                              </div>
                              <span className="w-28 text-right text-[11px] font-black text-gray-600">
                                {t.accuracy}% • {t.attempts} ข้อ • {t.avg_seconds}s
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </>
                ) : (
                  <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อมูล</p>
                )}
              </div>
            )}

            {/* มุมมอง 2 (ต่อ): ข้อมูลเชิงลึกสำหรับครู */}
            {statsView === 'class' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-sm font-black text-gray-800">🔎 ข้อมูลเชิงลึกเพื่อพัฒนาการเรียนรู้</h2>
                  <select
                    value={insightDays}
                    onChange={(e) => {
                      const v = Number(e.target.value)
                      setInsightDays(v)
                      loadInsights(v)
                    }}
                    className="px-3 py-1.5 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer"
                  >
                    <option value={7}>7 วันล่าสุด</option>
                    <option value={30}>30 วันล่าสุด</option>
                    <option value={90}>90 วันล่าสุด</option>
                  </select>
                </div>
                {insightsLoading && !insights && <p className="text-center text-xs font-bold text-gray-400 py-6">⏳ กำลังวิเคราะห์...</p>}
                {insights && (
                  <>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
                      {[
                        ['นักเรียนทั้งหมด', insights.engagement?.total_students ?? 0, 'bg-purple-50 text-purple-700'],
                        ['ฝึกในช่วงนี้', insights.engagement?.active_students ?? 0, 'bg-emerald-50 text-emerald-700'],
                        ['ไม่ได้ฝึกเกิน 7 วัน', insights.engagement?.inactive_7d ?? 0, 'bg-gray-100 text-gray-700'],
                        ['ควรช่วยเหลือ', new Set((insights.attention || []).map((x: any) => x.user_id)).size, 'bg-rose-50 text-rose-700'],
                      ].map(([l, v, cls]) => (
                        <div key={l as string} className={`rounded-2xl py-2.5 px-1 ${cls}`}>
                          <p className="text-lg font-black">{v as any}</p>
                          <p className="text-[10px] font-bold text-gray-500">{l}</p>
                        </div>
                      ))}
                    </div>

                    {(insights.engagement?.daily || []).length > 0 && (
                      <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-2">
                        <h3 className="text-xs font-black text-gray-700">📈 การมีส่วนร่วมรายวัน (ความสูง = จำนวนข้อที่ตอบ, สี = ความแม่นยำ)</h3>
                        <div className="flex items-end gap-[3px] h-24 overflow-x-auto">
                          {(() => {
                            const dd: any[] = insights.engagement.daily
                            const mx = Math.max(1, ...dd.map((x) => Number(x.answers)))
                            return dd.map((x) => (
                              <div
                                key={x.day}
                                title={`${fmtDay(x.day)} • ${x.active} คน • ${x.answers} ข้อ • แม่นยำ ${x.accuracy}%`}
                                className={`flex-1 min-w-[6px] rounded-t ${x.accuracy >= 75 ? 'bg-emerald-400' : x.accuracy >= 50 ? 'bg-amber-400' : 'bg-rose-400'}`}
                                style={{ height: `${Math.max(6, (Number(x.answers) / mx) * 100)}%` }}
                              />
                            ))
                          })()}
                        </div>
                      </div>
                    )}

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                      <h3 className="text-xs font-black text-gray-700">🚨 นักเรียนที่ควรช่วยเหลือ ({(insights.attention || []).length} รายการ)</h3>
                      {(insights.attention || []).length === 0 ? (
                        <p className="text-[11px] font-bold text-emerald-600">🎉 ไม่พบนักเรียนที่ต้องเฝ้าระวังในช่วงนี้</p>
                      ) : (
                        <div className="space-y-1.5 max-h-80 overflow-y-auto pr-1">
                          {(insights.attention || []).map((x: any, i: number) => {
                            const r = REASON[x.reason] || { label: x.reason, cls: 'bg-gray-100 text-gray-700' }
                            return (
                              <button
                                key={x.user_id + x.reason + i}
                                type="button"
                                onClick={() => {
                                  setStatsView('users')
                                  if (userList.length === 0) loadUsers()
                                  openDetail(x.user_id)
                                }}
                                className="w-full text-left flex flex-wrap items-center gap-2 rounded-xl border border-gray-100 bg-gray-50 hover:border-purple-200 px-3 py-1.5 cursor-pointer"
                              >
                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-black ${r.cls}`}>{r.label}</span>
                                <span className="text-xs font-black text-gray-800">{x.name}</span>
                                <span className="text-[10px] font-bold text-gray-400">({x.group_name})</span>
                                <span className="text-[11px] font-bold text-gray-500">{x.detail}</span>
                              </button>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-3">
                      <h3 className="text-xs font-black text-gray-700">🧠 ความเข้าใจรายหัวข้อ (เรียงจากอ่อนที่สุด) — จำนวนคนที่เชี่ยวชาญ/กำลังพัฒนา/ยังสะดุด</h3>
                      {(insights.topics || []).length === 0 ? (
                        <p className="text-[11px] font-bold text-gray-400">ยังไม่มีข้อมูลพอ</p>
                      ) : (
                        <div className="space-y-2">
                          {(insights.topics || []).map((t2: any) => {
                            const tot = Math.max(1, Number(t2.mastered) + Number(t2.developing) + Number(t2.struggling))
                            return (
                              <div key={t2.topic} className="space-y-0.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-xs font-black text-gray-700 truncate">{t2.label}</span>
                                  <span className="text-[10px] font-bold text-gray-500 shrink-0">
                                    แม่นยำ {t2.accuracy}% • {t2.attempts} ข้อ • {t2.students} คน • {t2.avg_seconds} วิ/ข้อ
                                  </span>
                                </div>
                                <div className="flex h-3 rounded-full overflow-hidden bg-gray-100" title={`เชี่ยวชาญ ${t2.mastered} • กำลังพัฒนา ${t2.developing} • ยังสะดุด ${t2.struggling}`}>
                                  <div className="bg-emerald-500" style={{ width: `${(Number(t2.mastered) / tot) * 100}%` }} />
                                  <div className="bg-amber-400" style={{ width: `${(Number(t2.developing) / tot) * 100}%` }} />
                                  <div className="bg-rose-500" style={{ width: `${(Number(t2.struggling) / tot) * 100}%` }} />
                                </div>
                                <p className="text-[10px] font-bold text-gray-400">
                                  🟢 {t2.mastered} เชี่ยวชาญ (≥80%) • 🟡 {t2.developing} กำลังพัฒนา • 🔴 {t2.struggling} ยังสะดุด (&lt;50%) — นับเฉพาะคนที่ตอบหัวข้อนี้ ≥ 5 ข้อ
                                </p>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>

                    {(insights.heatmap || []).length > 0 && (
                      <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-2">
                        <h3 className="text-xs font-black text-gray-700">🧱 แผนที่ความยาก: ความแม่นยำของห้อง แยกหัวข้อ × ระดับ (ดูว่าห้องเริ่มสะดุดที่ระดับไหน)</h3>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] font-bold">
                            <thead>
                              <tr className="text-gray-500">
                                <th className="text-left py-1 pr-2">หัวข้อ</th>
                                {[1, 2, 3, 4, 5].map((lv) => (
                                  <th key={lv} className="px-1 text-center">
                                    ระดับ {lv}
                                  </th>
                                ))}
                              </tr>
                            </thead>
                            <tbody>
                              {Array.from(new Set((insights.heatmap || []).map((h: any) => h.topic))).map((tp) => {
                                const rows = (insights.heatmap || []).filter((h: any) => h.topic === tp)
                                return (
                                  <tr key={tp as string}>
                                    <td className="py-1 pr-2 text-gray-700 font-black">{rows[0]?.label}</td>
                                    {[1, 2, 3, 4, 5].map((lv) => {
                                      const c = rows.find((h: any) => h.level === lv)
                                      return (
                                        <td key={lv} className="px-1 py-1">
                                          <div className={`rounded-lg text-center py-1 ${heatCls(c?.accuracy)}`} title={c ? `${c.attempts} ข้อ` : 'ไม่มีข้อมูล'}>
                                            {c ? `${c.accuracy}%` : '–'}
                                          </div>
                                        </td>
                                      )
                                    })}
                                  </tr>
                                )
                              })}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}

                    <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-2">
                      <h3 className="text-xs font-black text-gray-700">❓ โจทย์ที่ผิดบ่อยที่สุด 10 อันดับ (ควรนำไปสอนซ้ำในห้อง)</h3>
                      {(insights.hard_questions || []).length === 0 ? (
                        <p className="text-[11px] font-bold text-gray-400">ยังไม่มีโจทย์ที่ถูกตอบซ้ำมากพอ (ต้องมีคนตอบ ≥ 5 ครั้งและผิด ≥ 3 ครั้ง)</p>
                      ) : (
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] font-bold text-gray-700">
                            <thead>
                              <tr className="text-gray-400 text-left">
                                <th className="py-1">โจทย์</th>
                                <th>เฉลย</th>
                                <th>คำตอบผิดที่พบบ่อย</th>
                                <th className="text-right">ผิด</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(insights.hard_questions || []).map((q: any, i: number) => (
                                <tr key={i} className="border-t border-gray-100">
                                  <td className="py-1.5 pr-2">
                                    <span className="text-[9px] text-purple-500 font-black">{q.topic}</span>
                                    <br />
                                    {q.question}
                                  </td>
                                  <td className="pr-2 text-emerald-700 font-black">{q.correct_answer}</td>
                                  <td className="pr-2 text-rose-600">{q.top_wrong ?? '-'}</td>
                                  <td className="text-right font-black text-rose-600">
                                    {q.wrong_rate}% <span className="text-gray-400">({q.wrong}/{q.attempts})</span>
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </div>

                    {(insights.stages || []).length > 0 && (
                      <div className="rounded-3xl bg-white/95 border border-purple-100 p-5 space-y-2">
                        <h3 className="text-xs font-black text-gray-700">🏹 ภาพรวมรายด่าน (ด่านที่อัตราชนะต่ำ = อาจยากเกินไป ควรปรับระดับ/หัวข้อ)</h3>
                        <div className="overflow-x-auto">
                          <table className="w-full text-[11px] font-bold text-gray-700">
                            <thead>
                              <tr className="text-gray-400 text-left">
                                <th className="py-1">ด่าน</th>
                                <th className="text-right">ผู้เล่น</th>
                                <th className="text-right">เล่นจบ</th>
                                <th className="text-right">อัตราชนะ</th>
                                <th className="text-right">ผิดเฉลี่ย (รอบชนะ)</th>
                                <th className="text-right">เวลาเฉลี่ย (รอบชนะ)</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(insights.stages || []).map((s: any) => (
                                <tr key={s.stage_id} className="border-t border-gray-100">
                                  <td className="py-1.5 font-black">
                                    {s.emoji} {s.name}
                                  </td>
                                  <td className="text-right">{s.players}</td>
                                  <td className="text-right">{s.runs}</td>
                                  <td className="text-right">
                                    <span className={`px-1.5 py-0.5 rounded-full ${s.win_rate == null ? 'bg-gray-100 text-gray-400' : s.win_rate >= 60 ? 'bg-emerald-100 text-emerald-800' : s.win_rate >= 35 ? 'bg-amber-100 text-amber-800' : 'bg-rose-100 text-rose-800'}`}>
                                      {s.win_rate != null ? `${s.win_rate}%` : '-'}
                                    </span>
                                  </td>
                                  <td className="text-right">{s.avg_wrong_win ?? '-'}</td>
                                  <td className="text-right">{s.avg_win_seconds != null ? `${s.avg_win_seconds} วิ` : '-'}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* มุมมอง 3: วิเคราะห์รายบุคคล */}
            {statsView === 'users' && (
              <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
                <div className="lg:col-span-2 rounded-3xl bg-white/95 border border-purple-100 p-4 space-y-3">
                  <div className="flex gap-2">
                    <input
                      value={userSearch}
                      onChange={(e) => setUserSearch(e.target.value)}
                      placeholder="ค้นหาชื่อ"
                      className="flex-1 min-w-0 px-3 py-2 rounded-xl border border-gray-200 text-xs font-bold outline-none focus:ring-2 focus:ring-purple-400"
                    />
                    <select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="px-2 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer">
                      <option value="ALL">ทุกกลุ่ม</option>
                      {Array.from(new Set(userList.map((u) => u.group_name || 'ทั่วไป'))).sort().map((g) => (
                        <option key={g as string} value={g as string}>
                          {g as string}
                        </option>
                      ))}
                    </select>
                  </div>
                  <select value={sortKey} onChange={(e) => setSortKey(e.target.value as any)} className="w-full px-2 py-2 rounded-xl border border-gray-200 text-xs font-bold bg-white cursor-pointer">
                    <option value="weak">เรียง: หัวข้อที่อ่อนที่สุดก่อน (ควรช่วยก่อน)</option>
                    <option value="records">เรียง: ทำลายสถิติสัปดาห์นี้มากสุดก่อน (แจกรางวัลเสาร์)</option>
                    <option value="acc">เรียง: ความแม่นยำรวมต่ำสุดก่อน</option>
                    <option value="recent">เรียง: เล่นล่าสุดก่อน</option>
                    <option value="answers">เรียง: ตอบมากสุดก่อน</option>
                  </select>

                  <div className="max-h-[70vh] overflow-y-auto space-y-1.5 pr-1">
                    {usersLoading && <p className="text-center text-xs font-bold text-gray-400 py-4">⏳ กำลังโหลด...</p>}
                    {!usersLoading &&
                      [...userList]
                        .filter((u) => (groupFilter === 'ALL' || (u.group_name || 'ทั่วไป') === groupFilter) && (!userSearch.trim() || String(u.display_name || '').toLowerCase().includes(userSearch.trim().toLowerCase())))
                        .sort((a, b) => {
                          if (sortKey === 'weak') return (a.weakest_acc ?? 999) - (b.weakest_acc ?? 999)
                          if (sortKey === 'records') return (b.week_records ?? 0) - (a.week_records ?? 0)
                          if (sortKey === 'acc') return (a.accuracy ?? 999) - (b.accuracy ?? 999)
                          if (sortKey === 'answers') return b.answers - a.answers
                          return (b.last_played ? new Date(b.last_played).getTime() : 0) - (a.last_played ? new Date(a.last_played).getTime() : 0)
                        })
                        .map((u) => {
                          const daysAgo = u.last_played && nowMs ? Math.floor((nowMs - new Date(u.last_played).getTime()) / 86400000) : null
                          return (
                            <button
                              key={u.user_id}
                              type="button"
                              onClick={() => openDetail(u.user_id)}
                              className={`w-full text-left rounded-2xl border px-3 py-2 cursor-pointer transition ${
                                detail?.user?.id === u.user_id ? 'border-purple-400 bg-purple-50' : 'border-gray-100 bg-gray-50 hover:border-purple-200'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-sm font-black text-gray-800 truncate">{u.display_name}</p>
                                <div className="flex items-center gap-1 shrink-0">
                                  {(u.week_records ?? 0) > 0 && (
                                    <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                                      🏅 {u.week_records}
                                    </span>
                                  )}
                                  <span className={`text-[10px] font-black px-2 py-0.5 rounded-full ${accColor(u.accuracy)}`}>{u.accuracy != null ? `${u.accuracy}%` : 'ยังไม่เล่น'}</span>
                                </div>
                              </div>
                              <p className="text-[11px] font-bold text-gray-500">
                                {u.group_name || 'ทั่วไป'} • ตอบ {u.answers} ข้อ • ชนะ {u.wins}
                                {daysAgo != null && ` • เล่นล่าสุด ${daysAgo === 0 ? 'วันนี้' : daysAgo + ' วันก่อน'}`}
                              </p>
                              {u.weakest_label && (
                                <p className="text-[11px] font-bold text-rose-600">
                                  ⚠️ อ่อน: {u.weakest_label} ({u.weakest_acc}%)
                                </p>
                              )}
                            </button>
                          )
                        })}
                  </div>
                </div>

                <div className="lg:col-span-3 rounded-3xl bg-white/95 border border-purple-100 p-5">
                  {!detail && <p className="text-center text-sm font-bold text-gray-400 py-16">เลือกนักเรียนทางซ้ายเพื่อดูการวิเคราะห์รายบุคคลและสถิติ 3 ครั้งล่าสุด</p>}
                  {detail?.loading && detailLoading && <p className="text-center text-sm font-bold text-gray-400 py-16">⏳ กำลังวิเคราะห์...</p>}
                  {detail && !detail.loading && <UserDetail d={detail} p={progress} nowMs={nowMs} />}
                </div>
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  )
}