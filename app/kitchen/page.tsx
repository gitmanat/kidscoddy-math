'use client'

/**
 * app/kitchen/page.tsx — เกม "ปฏิบัติการกู้วิกฤตครัวขนมหวานแห่งเมืองโค้ดดี้" (เศษส่วนและจำนวนคละ)
 *
 *  4 สถานี: ① ตวงวัตถุดิบ (มโนทัศน์) ② สืบสวนสูตรแยม (หาจุดผิด) ③ ออเดอร์ชุดใหญ่ (คำนวณแม่นยำ) ④ บอสนักชิม (โจทย์ประยุกต์)
 *  เฉลยและคำใบ้อยู่ฝั่งฐานข้อมูลทั้งหมด (kitchen_mission.sql) หน้านี้ได้รับเฉพาะโจทย์
 *  ตอบผิดไม่หักคะแนนสะสม: ขอคำใบ้เชิงหลักการได้ และมี "บันไดแบ่งขั้นตอนย่อย" ช่วยในข้อยาก
 */

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { AvatarDisplay, CompletedAvatarsBadge } from '@/components/AvatarDisplay'
import { CoinIcon } from '@/components/CoinIcon'
import AdventureMap from '@/components/AdventureMap'
import {
  CountUp,
  FractionAnswerBox,
  MathText,
  RaceStyles,
  ResultConfetti,
  fracCanNext,
  fracDel,
  fracDigit,
  fracNext,
  fracNextLabel,
  fracReady,
  fracRule,
  fracCompose,
  fracStep,
  playSfx,
  type SfxName,
} from '@/components/MonsterRace'

const AXES: { key: 'concept' | 'accuracy' | 'applied'; label: string; icon: string; tip: string }[] = [
  { key: 'concept', label: 'ความเข้าใจมโนทัศน์', icon: '🧠', tip: 'ลองวาดภาพแบ่งส่วน และเทียบ "ส่วนขนาดเท่ากัน" ก่อนคำนวณทุกครั้ง' },
  { key: 'accuracy', label: 'ความแม่นยำในการคำนวณ', icon: '🎯', tip: 'ฝึกคำนวณให้แม่นในเกมจอมเวทย์ ในหัวข้อเดียวกับภารกิจนี้ แล้วกลับมาทบทวนสถานีที่ยังไม่แม่น' },
  { key: 'applied', label: 'การแก้โจทย์ประยุกต์', icon: '🧩', tip: 'แบ่งโจทย์เป็นขั้นตอนย่อย และเช็กว่า "ส่วนที่โจทย์บอก" เทียบกับอะไรอยู่ (ฐานเดียวกันหรือไม่)' },
]

/* ───────── ภาพช่วยคิด ───────── */

function Radar({ values }: { values: [number, number, number] }) {
  const labels = ['มโนทัศน์', 'แม่นยำ', 'ประยุกต์']
  const cx = 100
  const cy = 100
  const R = 68
  const ang = [-90, 30, 150].map((a) => (a * Math.PI) / 180)
  const pt = (i: number, f: number): [number, number] => [cx + R * f * Math.cos(ang[i]), cy + R * f * Math.sin(ang[i])]
  const poly = (f: number[]) => f.map((v, i) => pt(i, v).map((n) => n.toFixed(1)).join(',')).join(' ')
  return (
    <svg viewBox="0 0 200 200" className="w-full max-w-[230px] mx-auto" role="img" aria-label="คะแนน 3 ด้าน">
      {[1, 0.66, 0.33].map((g) => (
        <polygon key={g} points={poly([g, g, g])} fill="none" stroke="#e5e7eb" strokeWidth="1" />
      ))}
      {[0, 1, 2].map((i) => (
        <line key={i} x1={cx} y1={cy} x2={pt(i, 1)[0]} y2={pt(i, 1)[1]} stroke="#e5e7eb" />
      ))}
      <polygon points={poly(values.map((v) => Math.max(0.04, v / 100)))} fill="rgba(168,85,247,.35)" stroke="#9333ea" strokeWidth="2" />
      {[0, 1, 2].map((i) => {
        const [x, y] = pt(i, 1.22)
        return (
          <text key={i} x={x} y={y} textAnchor="middle" fontSize="11" fontWeight="800" fill="#4b5563">
            {labels[i]} {values[i]}
          </text>
        )
      })}
    </svg>
  )
}

function JarsLab({ visual }: { visual: any }) {
  const jars: any[] = visual.jars
  const parts: number = jars[0].parts
  const [a, setA] = useState<number>(jars[0].filled)
  const [b, setB] = useState<number>(jars[1].filled)
  const [bump, setBump] = useState(0)
  const pour = () => {
    if (a > 0 && b < parts) {
      setA(a - 1)
      setB(b + 1)
      setBump((x) => x + 1)
    }
  }
  const reset = () => {
    setA(jars[0].filled)
    setB(jars[1].filled)
  }
  const jar = (label: string, filled: number, pop: boolean) => (
    <div className="flex flex-col items-center gap-1">
      <p className="text-[11px] font-black text-gray-700 text-center max-w-[110px] leading-tight">{label}</p>
      <div
        className="relative w-20 h-40 rounded-b-2xl rounded-t-md ring-4 ring-sky-300 bg-white/80 overflow-hidden flex flex-col-reverse transition-transform duration-200"
        style={{ transform: pop ? 'scale(1.05)' : 'scale(1)' }}
      >
        {Array.from({ length: parts }).map((_, i) => (
          <div key={i} className={`flex-1 border-t ${(i + 1) % 2 === 0 ? 'border-sky-400' : 'border-sky-100'} transition-colors duration-300 ${i < filled ? 'bg-amber-300' : 'bg-transparent'}`} />
        ))}
      </div>
      <p className="text-[11px] font-black text-gray-600">
        {filled}/{parts} ช่อง
      </p>
    </div>
  )
  return (
    <div className="rounded-3xl bg-sky-50 border-2 border-sky-100 p-4 space-y-3">
      <div className="flex items-end justify-center gap-3">
        {jar(jars[0].label, a, false)}
        <div className="flex flex-col-reverse h-40 text-[9px] font-black text-gray-400 text-right leading-none pb-0 w-12 shrink-0">
          {Array.from({ length: parts }).map((_, i) => (
            <div key={i} className="flex-1 flex items-start justify-center border-t border-dashed border-gray-200 w-full">
              <span className={(i + 1) % 2 === 0 ? 'text-sky-600' : ''}>
                {i + 1}/{parts}
                {(i + 1) % 2 === 0 ? <br /> : null}
                {(i + 1) % 2 === 0 ? `=${(i + 1) / 2}/${parts / 2}` : null}
              </span>
            </div>
          ))}
        </div>
        {jar(jars[1].label, b, bump > 0)}
      </div>
      <div className="flex items-center justify-center gap-2">
        <button
          type="button"
          onClick={pour}
          disabled={a === 0 || b >= parts}
          className="px-4 py-2 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-white font-black text-sm shadow active:scale-95 disabled:opacity-40 cursor-pointer"
        >
          🫗 เทจากโหลใบที่ 1 → ใบที่ 2 (ทีละ 1 ช่อง)
        </button>
        <button type="button" onClick={reset} className="px-3 py-2 rounded-2xl bg-white border-2 border-gray-200 text-xs font-black text-gray-600 cursor-pointer">
          ↩ เริ่มใหม่
        </button>
      </div>
      <p className="text-center text-xs font-bold text-gray-600">
        {b >= parts ? '🎉 โหลดใบที่ 2 เต็มแล้ว! ดูว่าโหลดใบที่ 1 เหลือกี่ช่อง' : 'เส้นหนาคือ 1/4, 2/4 (= 1/2), 3/4 ของโหล ส่วนเส้นบางคือ 1/8'}
      </p>
    </div>
  )
}

const TONE: Record<string, string> = { amber: 'bg-amber-400', sky: 'bg-sky-400', rose: 'bg-rose-400', emerald: 'bg-emerald-400' }

const PT: Record<string, string> = { amber: 'bg-amber-200', sky: 'bg-sky-400', rose: 'bg-rose-400', emerald: 'bg-emerald-400', purple: 'bg-purple-400', orange: 'bg-orange-400' }

/** ห้องทดลองตัดส่วน: เลือกจำนวนส่วนที่จะตัด แล้วดูว่าเส้นตัดตรงกับเส้นเดิมของทุกเศษส่วนหรือไม่ (ฐานเดียวกัน) */
function SliceLab({ lab }: { lab: any }) {
  const fr: any[] = lab.fractions || []
  const cuts: number[] = lab.cuts || [5, 6, 10, 15, 30]
  const [n, setN] = useState<number | null>(null)
  const [combine, setCombine] = useState(false)
  const aligned = n !== null && fr.every((f) => n % f.den === 0)
  const sumNum = aligned ? fr.reduce((s, f) => s + (f.num * (n as number)) / f.den, 0) : 0
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">🔬 ห้องทดลอง: ตัดให้เป็นส่วนขนาดเท่ากัน (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {fr.map((f, i) => {
        const ok = n === null || n % f.den === 0
        return (
          <div key={i} className="space-y-0.5">
            <p className="text-[11px] font-bold text-gray-600">{f.label}</p>
            <div className="relative h-8 rounded-lg overflow-hidden border-2 border-gray-300 bg-gray-50">
              <div className={`absolute inset-y-0 left-0 ${TONE[f.tone] || 'bg-amber-400'}`} style={{ width: `${(f.num / f.den) * 100}%` }} />
              {Array.from({ length: f.den - 1 }).map((_, k) => (
                <div key={k} className="absolute inset-y-0 w-0.5 bg-gray-600/70" style={{ left: `${((k + 1) / f.den) * 100}%` }} />
              ))}
              {n !== null &&
                Array.from({ length: n - 1 }).map((_, k) => <div key={'c' + k} className="absolute inset-y-0 border-l border-dashed border-rose-500" style={{ left: `${((k + 1) / n) * 100}%` }} />)}
            </div>
            <p className={`text-[11px] font-black ${ok ? 'text-emerald-600' : 'text-rose-500'}`}>
              {n === null
                ? `เดิมแบ่ง ${f.den} ส่วน ระบายสี ${f.num} ส่วน`
                : ok
                  ? `✓ เส้นประตรงกับเส้นเดิมพอดี: ระบายสี ${(f.num * n) / f.den} จาก ${n} ส่วน`
                  : `✗ เส้นประไม่ตรงกับเส้นเดิม (${n} หารด้วย ${f.den} ไม่ลงตัว) จึงนับเป็นช่องเต็มไม่ได้`}
            </p>
          </div>
        )
      })}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-black text-gray-500">ตัดเป็น</span>
        {cuts.map((c) => (
          <button
            key={c}
            type="button"
            onClick={() => {
              setN(c)
              setCombine(false)
            }}
            className={`px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${n === c ? 'bg-purple-500 border-purple-500 text-white' : 'bg-white border-purple-200 text-purple-700'}`}
          >
            {c} ส่วน
          </button>
        ))}
        <button type="button" onClick={() => { setN(null); setCombine(false) }} className="px-2.5 py-1 rounded-xl bg-gray-100 text-xs font-black text-gray-600 cursor-pointer">
          ↩ เริ่มใหม่
        </button>
      </div>
      {aligned && (
        <div className="space-y-1">
          <button type="button" onClick={() => setCombine((v) => !v)} className="px-3 py-1.5 rounded-xl bg-emerald-100 border-2 border-emerald-300 text-xs font-black text-emerald-800 cursor-pointer">
            {combine ? 'ซ่อนการรวม' : '➕ ลองนำส่วนที่ระบายสีมารวมกัน'}
          </button>
          {combine && (
            <>
              <div className="flex h-7 rounded-lg overflow-hidden border-2 border-gray-300">
                {Array.from({ length: n as number }).map((_, k) => {
                  let acc = 0
                  let tone = 'bg-gray-50'
                  for (const f of fr) {
                    const c = (f.num * (n as number)) / f.den
                    if (k >= acc && k < acc + c) tone = TONE[f.tone] || 'bg-amber-400'
                    acc += c
                  }
                  return <div key={k} className={`flex-1 ${k > 0 ? 'border-l border-gray-300' : ''} ${tone}`} />
                })}
              </div>
              <p className="text-[11px] font-black text-emerald-700">
                ช่องที่ระบายสีรวมกัน {sumNum} ช่อง จากทั้งหมด {n} ช่อง (ส่วนขนาดเท่ากันจึงนับรวมกันได้)
              </p>
            </>
          )}
        </div>
      )}
    </div>
  )
}

/** ห้องทดลองตารางช่อง: เลือกขนาดกลุ่ม แล้วแตะกลุ่มเพื่อระบายสี ใช้ "ลงมือแบ่ง" โจทย์คูณ/หาร/ส่วนของส่วน */
function GridLab({ lab }: { lab: any }) {
  const total: number = lab.cells
  const rows: number = lab.rows || 1
  const sizes: number[] = lab.groupSizes || []
  const paints: any[] = lab.paints || []
  const [g, setG] = useState<number | null>(null)
  const [paint, setPaint] = useState<string>(paints[0]?.id || '')
  const [cells, setCells] = useState<string[]>(() => Array(total).fill(''))
  const [hist, setHist] = useState<string[][]>([])
  const [msg, setMsg] = useState('')
  const free = cells.map((c, i) => (c === '' ? i : -1)).filter((i) => i >= 0)
  const chunkOf = new Map<number, number>()
  if (g) free.forEach((idx, k) => { if (k < Math.floor(free.length / g) * g) chunkOf.set(idx, Math.floor(k / g)) })
  const tap = (i: number) => {
    if (!g) return setMsg('เลือกขนาดกลุ่มก่อนนะ (ปุ่ม "กลุ่มละ ... ช่อง")')
    if (cells[i] !== '') return setMsg('ช่องนี้ระบายสีแล้ว กด ↩ ย้อนกลับ ถ้าอยากแก้')
    const c = chunkOf.get(i)
    if (c === undefined) return setMsg(`ช่องที่เหลือไม่พอเป็นกลุ่มละ ${g} ช่อง ลองเปลี่ยนขนาดกลุ่มดู`)
    setHist((h) => [...h, cells])
    setCells(cells.map((v, idx) => (chunkOf.get(idx) === c && v === '' ? paint : v)))
    setMsg('')
  }
  const count = (id: string) => cells.filter((c) => c === id).length
  const fillAll = () => {
    if (!g) return setMsg('เลือกขนาดกลุ่มก่อนนะ (ปุ่ม "กลุ่มละ ... ช่อง")')
    if (chunkOf.size === 0) return setMsg(`ช่องที่เหลือไม่พอเป็นกลุ่มละ ${g} ช่อง`)
    setHist((h) => [...h, cells])
    setCells(cells.map((v, idx) => (v === '' && chunkOf.has(idx) ? paint : v)))
    setMsg('')
  }
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">🔬 ห้องทดลอง: ลงมือแบ่งช่อง (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      <div className="overflow-x-auto">
        <div className="mx-auto w-fit grid gap-[3px] p-1" style={{ gridAutoFlow: 'column', gridTemplateRows: `repeat(${rows}, 1.5rem)`, gridAutoColumns: '1.5rem' }}>
          {cells.map((c, i) => {
            const ch = chunkOf.get(i)
            const tone = c ? PT[paints.find((p) => p.id === c)?.tone] || 'bg-gray-300' : PT[lab.base || 'amber']
            return (
              <button
                key={i}
                type="button"
                aria-label={`ช่องที่ ${i + 1}`}
                onClick={() => tap(i)}
                className={`rounded-[5px] cursor-pointer transition-colors ${tone} ${ch !== undefined ? (ch % 2 === 0 ? 'border-2 border-indigo-600' : 'border-2 border-fuchsia-600') : 'border border-gray-300'}`}
              />
            )
          })}
        </div>
      </div>
      <p className="text-center text-[11px] font-black text-indigo-600">{lab.cellText}</p>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-black text-gray-500">แบ่งกลุ่ม</span>
        {sizes.map((s) => (
          <button key={s} type="button" onClick={() => { setG(s); setMsg('') }} className={`px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${g === s ? 'bg-indigo-500 border-indigo-500 text-white' : 'bg-white border-indigo-200 text-indigo-700'}`}>
            กลุ่มละ {s} ช่อง
          </button>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-black text-gray-500">แตะกลุ่มเพื่อระบายเป็น</span>
        {paints.map((p) => (
          <button key={p.id} type="button" onClick={() => setPaint(p.id)} className={`px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer flex items-center gap-1 ${paint === p.id ? 'border-gray-800 bg-gray-50' : 'border-gray-200 bg-white'}`}>
            <span className={`inline-block w-3 h-3 rounded ${PT[p.tone]}`} />
            {p.label}
          </button>
        ))}
        {lab.divide && (
          <button type="button" onClick={fillAll} className="px-2.5 py-1 rounded-xl bg-indigo-100 border-2 border-indigo-300 text-xs font-black text-indigo-800 cursor-pointer">
            ⚡ ใส่ให้ครบทุกกลุ่ม
          </button>
        )}
        <button type="button" disabled={hist.length === 0} onClick={() => { setCells(hist[hist.length - 1]); setHist((h) => h.slice(0, -1)) }} className="px-2.5 py-1 rounded-xl bg-gray-100 text-xs font-black text-gray-600 disabled:opacity-40 cursor-pointer">
          ↩ ย้อนกลับ
        </button>
        <button type="button" onClick={() => { setCells(Array(total).fill('')); setHist([]); setG(null); setMsg('') }} className="px-2.5 py-1 rounded-xl bg-gray-100 text-xs font-black text-gray-600 cursor-pointer">
          เริ่มใหม่
        </button>
      </div>
      <div className="rounded-xl bg-purple-50 border border-purple-100 px-3 py-2 text-[11px] font-black text-purple-800 space-y-0.5">
        {paints.map((p) => (
          <p key={p.id}>
            {p.label}: {count(p.id)} ช่อง
          </p>
        ))}
        <p>ยังไม่ได้ระบาย: {free.length} ช่อง{g ? ` (แบ่งได้ ${Math.floor(free.length / g)} กลุ่ม เหลือเศษ ${free.length % g} ช่อง)` : ''}</p>
        {lab.divide && g && free.length % g !== 0 && <p className="text-indigo-700">เศษที่เหลือ {free.length % g} ช่อง นับเป็น {free.length % g}/{g} ของ 1 กลุ่ม</p>}
      </div>
      {msg && <p className="text-[11px] font-bold text-rose-600">{msg}</p>}
    </div>
  )
}

/** แถบพับกระดาษ: พับแถบเป็นกี่ส่วนก็ได้ แตะเพื่อระบายสี แล้วเทียบความยาวสีของแต่ละแถบ (เศษส่วนที่เท่ากัน/เทียบเศษส่วน) */
function StripLab({ lab }: { lab: any }) {
  const strips: any[] = lab.strips || []
  const folds: number[] = lab.folds || [2, 3, 4, 5, 6, 8, 10, 12]
  const [st, setSt] = useState<{ den: number; num: number }[]>(() => strips.map((s) => ({ den: s.den || 2, num: s.num || 0 })))
  const fold = (i: number, d: number) => setSt((p) => p.map((x, k) => (k === i ? { den: d, num: Math.min(x.num, d) } : x)))
  const tap = (i: number, j: number) => setSt((p) => p.map((x, k) => (k === i ? { ...x, num: x.num === j + 1 ? j : j + 1 } : x)))
  const tones = ['bg-amber-400', 'bg-sky-400', 'bg-rose-400']
  const cmp = (a: { den: number; num: number }, b: { den: number; num: number }, i: number) => {
    if (a.num === 0 || b.num === 0) return null
    const l = a.num * b.den
    const r = b.num * a.den
    const nm = (k: number) => strips[k]?.label || `แถบที่ ${k + 1}`
    return (
      <p key={i} className={`text-[11px] font-black ${l === r ? 'text-emerald-600' : 'text-indigo-600'}`}>
        {l === r ? `✓ ${nm(i)} (${a.num}/${a.den}) ยาวเท่ากับ ${nm(i + 1)} (${b.num}/${b.den})` : l > r ? `${nm(i)} (${a.num}/${a.den}) ยาวกว่า ${nm(i + 1)} (${b.num}/${b.den})` : `${nm(i)} (${a.num}/${a.den}) สั้นกว่า ${nm(i + 1)} (${b.num}/${b.den})`}
      </p>
    )
  }
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-3">
      <p className="text-xs font-black text-purple-700">🧻 แถบพับกระดาษ: พับ แล้วแตะระบายสี (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      {st.map((x, i) => (
        <div key={i} className="space-y-1">
          <div className="flex items-center justify-between">
            <p className="text-[11px] font-black text-gray-700">{strips[i]?.label || `แถบที่ ${i + 1}`}</p>
            <p className="text-sm font-black text-purple-700">{x.num}/{x.den}</p>
          </div>
          <div className="flex h-10 rounded-lg overflow-hidden border-2 border-gray-400 bg-amber-50">
            {Array.from({ length: x.den }).map((_, j) => (
              <button key={j} type="button" aria-label={`ส่วนที่ ${j + 1}`} onClick={() => tap(i, j)} className={`flex-1 cursor-pointer ${j > 0 ? 'border-l-2 border-dashed border-gray-500' : ''} ${j < x.num ? tones[i % 3] : 'bg-transparent'}`} />
            ))}
          </div>
          <div className="flex flex-wrap gap-1">
            {folds.map((d) => (
              <button key={d} type="button" onClick={() => fold(i, d)} className={`px-2 py-0.5 rounded-lg border text-[11px] font-black cursor-pointer ${x.den === d ? 'bg-purple-500 border-purple-500 text-white' : 'bg-white border-purple-200 text-purple-700'}`}>
                พับ {d} ส่วน
              </button>
            ))}
          </div>
        </div>
      ))}
      <div className="space-y-0.5">{st.slice(0, -1).map((x, i) => cmp(x, st[i + 1], i))}</div>
    </div>
  )
}

/** ตารางพื้นที่: เศษส่วนของเศษส่วน (แถวส้ม × คอลัมน์ฟ้า = ส่วนซ้อนทับสีเขียว) */
function AreaLab({ lab }: { lab: any }) {
  const ini = lab.init || {}
  const [rd, setRd] = useState<number>(ini.rd ?? 2)
  const [rn, setRn] = useState<number>(ini.rn ?? 1)
  const [cd, setCd] = useState<number>(ini.cd ?? 2)
  const [cn, setCn] = useState<number>(ini.cn ?? 1)
  const stp = (label: string, v: number, set: (n: number) => void, min: number, max: number) => (
    <div className="flex items-center gap-1">
      <span className="text-[11px] font-black text-gray-600 w-24">{label}</span>
      <button type="button" onClick={() => set(Math.max(min, v - 1))} className="w-7 h-7 rounded-lg bg-white border-2 border-purple-200 font-black text-purple-700 cursor-pointer">−</button>
      <span className="w-6 text-center text-sm font-black">{v}</span>
      <button type="button" onClick={() => set(Math.min(max, v + 1))} className="w-7 h-7 rounded-lg bg-white border-2 border-purple-200 font-black text-purple-700 cursor-pointer">+</button>
    </div>
  )
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">🍰 ตารางพื้นที่: เศษส่วนของเศษส่วน (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      <div className="mx-auto w-48 h-48 grid border-2 border-gray-500 rounded-lg overflow-hidden" style={{ gridTemplateColumns: `repeat(${cd}, 1fr)`, gridTemplateRows: `repeat(${rd}, 1fr)` }}>
        {Array.from({ length: rd * cd }).map((_, k) => {
          const r = Math.floor(k / cd)
          const c = k % cd
          const a = r < rn
          const b = c < cn
          return <div key={k} className={`border border-gray-300 ${a && b ? 'bg-emerald-500' : a ? 'bg-amber-200' : b ? 'bg-sky-200' : 'bg-white'}`} />
        })}
      </div>
      <div className="space-y-1">
        {stp('แถวส้ม: ส่วนทั้งหมด', rd, (n) => { setRd(n); setRn((x) => Math.min(x, n)) }, 1, 8)}
        {stp('แถวส้ม: ระบาย', rn, setRn, 0, rd)}
        {stp('คอลัมน์ฟ้า: ส่วนทั้งหมด', cd, (n) => { setCd(n); setCn((x) => Math.min(x, n)) }, 1, 8)}
        {stp('คอลัมน์ฟ้า: ระบาย', cn, setCn, 0, cd)}
      </div>
      <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-black text-emerald-800">
        ส่วนซ้อนทับสีเขียว {rn * cn} ช่อง จากทั้งหมด {rd * cd} ช่อง → {rn}/{rd} ของ {cn}/{cd} (หรือ {rn}/{rd} × {cn}/{cd}) = {rn * cn}/{rd * cd} ของตารางทั้งหมด
      </p>
    </div>
  )
}

const fmtDec = (n: number, places = 3) => parseFloat(n.toFixed(places)).toString()

/** แถบสิบช่อง / ตารางร้อยช่อง: เริ่มจากส่วนสิบ (1 ช่อง = 0.1) แล้วซูมเป็นส่วนร้อย (1 ช่อง = 0.01) — อ่านเป็นทศนิยม/เศษส่วน/ร้อยละ เทียบ บวก ลบ */
function HundredLab({ lab }: { lab: any }) {
  const grids: any[] = lab.grids || [{ label: '' }]
  const modes: string[] = lab.modes || ['tenth', 'hundred']
  const [mode, setMode] = useState<string>(lab.mode && modes.includes(lab.mode) ? lab.mode : modes[modes.length - 1])
  const [cnt, setCnt] = useState<number[]>(() => grids.map((g) => g.painted || 0)) // เก็บเป็น "จำนวนส่วนร้อย" เสมอ
  const [show, setShow] = useState(false)
  const tapH = (gi: number, k: number) => setCnt((p) => p.map((v, i) => (i === gi ? (v === k + 1 ? k : k + 1) : v)))
  const tapT = (gi: number, k: number) => setCnt((p) => p.map((v, i) => (i === gi ? (v === (k + 1) * 10 ? k * 10 : (k + 1) * 10) : v)))
  const tones = ['bg-amber-400', 'bg-sky-400', 'bg-rose-400']
  const d = (n: number) => fmtDec(n / 100, 2)
  const tenth = mode === 'tenth'
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">
        {tenth ? '🟩 แถบสิบช่อง: 1 แถบ = 1 • 1 ช่อง = 0.1 (เล่นได้ฟรี ไม่เสียคะแนน)' : '🟩 ตารางร้อยช่อง: 1 ตาราง = 1 • 1 คอลัมน์ = 0.1 • 1 ช่อง = 0.01 (เล่นได้ฟรี ไม่เสียคะแนน)'}
      </p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      {modes.length > 1 && (
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-black text-gray-500">แบ่งเป็น</span>
          {modes.map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)} className={`px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${mode === m ? 'bg-purple-500 border-purple-500 text-white' : 'bg-white border-purple-200 text-purple-700'}`}>
              {m === 'tenth' ? '10 ช่อง (ส่วนสิบ)' : '100 ช่อง (ส่วนร้อย)'}
            </button>
          ))}
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-4">
        {grids.map((g, gi) => (
          <div key={gi} className="space-y-1">
            <p className="text-[11px] font-black text-gray-700 text-center">{g.label || `ตารางที่ ${gi + 1}`}</p>
            {tenth ? (
              <div className="space-y-0.5">
                <div className="mx-auto flex w-fit border-2 border-gray-500 rounded-lg overflow-hidden bg-gray-400 gap-px">
                  {Array.from({ length: 10 }).map((_, k) => {
                    const fill = Math.max(0, Math.min(10, cnt[gi] - k * 10)) / 10
                    return (
                      <button key={k} type="button" aria-label={`ช่องที่ ${k + 1}`} onClick={() => tapT(gi, k)} className="relative w-8 h-14 bg-white cursor-pointer overflow-hidden">
                        <span className={`absolute left-0 right-0 bottom-0 ${tones[gi % 3]}`} style={{ height: `${fill * 100}%` }} />
                      </button>
                    )
                  })}
                </div>
                <div className="mx-auto flex w-fit">
                  {Array.from({ length: 10 }).map((_, k) => (
                    <span key={k} className="w-8 text-center text-[9px] font-black text-gray-400" style={{ marginRight: 1 }}>
                      {fmtDec((k + 1) / 10, 1)}
                    </span>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mx-auto w-fit grid gap-px bg-gray-400 border-2 border-gray-500 rounded" style={{ gridAutoFlow: 'column', gridTemplateRows: 'repeat(10, 1rem)', gridAutoColumns: '1rem' }}>
                {Array.from({ length: 100 }).map((_, k) => (
                  <button key={k} type="button" aria-label={`ช่องที่ ${k + 1}`} onClick={() => tapH(gi, k)} className={`cursor-pointer ${k < cnt[gi] ? tones[gi % 3] : 'bg-white'}`} />
                ))}
              </div>
            )}
            {tenth && cnt[gi] % 10 === 0 ? (
              <>
                <p className="text-center text-[11px] font-black text-purple-700">
                  {cnt[gi] / 10} ช่อง จาก 10 ช่อง = {cnt[gi] / 10}/10 = {d(cnt[gi])}
                  {lab.percent ? ` = ${cnt[gi]}%` : ''}
                </p>
                <p className="text-center text-[10px] font-bold text-gray-500">{cnt[gi] / 10} ส่วนสิบ</p>
              </>
            ) : (
              <>
                <p className="text-center text-[11px] font-black text-purple-700">
                  {cnt[gi]} ช่อง = {cnt[gi]}/100 = {d(cnt[gi])}
                  {lab.percent ? ` = ${cnt[gi]}%` : ''}
                </p>
                <p className="text-center text-[10px] font-bold text-gray-500">
                  {Math.floor(cnt[gi] / 10)} ส่วนสิบ + {cnt[gi] % 10} ส่วนร้อย
                  {tenth ? ' (มีส่วนร้อยด้วย ลองสลับเป็น 100 ช่อง)' : ''}
                </p>
              </>
            )}
          </div>
        ))}
      </div>
      {grids.length >= 2 && !lab.op && cnt[0] > 0 && cnt[1] > 0 && (
        <div className="space-y-0.5">
          {cnt.slice(0, -1).map((c, i) => {
            const n = cnt[i + 1]
            if (!c || !n) return null
            return (
              <p key={i} className={`text-center text-[11px] font-black ${c === n ? 'text-emerald-600' : 'text-indigo-600'}`}>
                {c === n ? `✓ ${d(c)} เท่ากับ ${d(n)}` : c > n ? `${d(c)} มากกว่า ${d(n)}` : `${d(c)} น้อยกว่า ${d(n)}`}
              </p>
            )
          })}
        </div>
      )}
      {lab.op && grids.length >= 2 && (
        <div className="space-y-1 text-center">
          <button type="button" onClick={() => setShow((v) => !v)} className="px-3 py-1.5 rounded-xl bg-emerald-100 border-2 border-emerald-300 text-xs font-black text-emerald-800 cursor-pointer">
            {show ? 'ซ่อนผล' : lab.op === 'sub' ? '➖ ลองนำตารางที่ 2 ออกจากตารางที่ 1' : '➕ ลองรวมตารางทั้งสอง'}
          </button>
          {show && (
            <p className="text-[11px] font-black text-emerald-700">
              {lab.op === 'sub'
                ? cnt[0] >= cnt[1]
                  ? `${d(cnt[0])} − ${d(cnt[1])} = ${d(cnt[0] - cnt[1])} (เหลือ ${cnt[0] - cnt[1]} ช่อง)`
                  : 'ตารางที่ 2 มากกว่าตารางที่ 1 ลบออกไม่ได้'
                : `${d(cnt[0])} + ${d(cnt[1])} = ${d(cnt[0] + cnt[1])} (รวม ${cnt[0] + cnt[1]} ช่อง${cnt[0] + cnt[1] >= 100 ? ` = เต็ม 1 ตาราง กับอีก ${cnt[0] + cnt[1] - 100} ช่อง` : ''})`}
            </p>
          )}
        </div>
      )}
      <button type="button" onClick={() => setCnt(grids.map(() => 0))} className="px-2.5 py-1 rounded-xl bg-gray-100 text-xs font-black text-gray-600 cursor-pointer">
        ↩ ล้างทั้งหมด
      </button>
    </div>
  )
}

/** กระดานค่าประจำหลัก: ปรับตัวเลขแต่ละหลัก ดูรูปกระจาย และเลื่อนจุดทศนิยม (× 10 / ÷ 10) */
function PlaceLab({ lab }: { lab: any }) {
  const heads = ['สิบ', 'หน่วย', 'ส่วนสิบ', 'ส่วนร้อย', 'ส่วนพัน']
  const w = [10, 1, 0.1, 0.01, 0.001]
  const [d, setD] = useState<number[]>(lab.init || [0, 0, 0, 0, 0])
  const [msg, setMsg] = useState('')
  const setDigit = (i: number, v: number) => setD((p) => p.map((x, k) => (k === i ? (v + 10) % 10 : x)))
  const val = d.reduce((s, x, i) => s + x * w[i], 0)
  const terms = d.map((x, i) => (x ? fmtDec(x * w[i]) : '')).filter(Boolean)
  const shiftL = () => (d[0] !== 0 ? setMsg('หลักสิบเต็มแล้ว เลื่อนซ้ายต่อไม่ได้ในกระดานนี้') : (setD([...d.slice(1), 0]), setMsg('')))
  const shiftR = () => (d[4] !== 0 ? setMsg('ส่วนพันมีเลขอยู่ เลื่อนขวาต่อจะหลุดกระดาน') : (setD([0, ...d.slice(0, -1)]), setMsg('')))
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">🔢 กระดานค่าประจำหลัก (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      <div className="flex justify-center items-end gap-1">
        {d.map((x, i) => (
          <div key={i} className="flex items-end">
            {i === 2 && <span className="text-3xl font-black text-rose-500 pb-6 px-0.5">.</span>}
            <div className="flex flex-col items-center gap-1">
              <button type="button" aria-label="เพิ่ม" onClick={() => setDigit(i, x + 1)} className="w-10 h-6 rounded-lg bg-purple-100 text-purple-700 text-xs font-black cursor-pointer">▲</button>
              <div className={`w-10 h-12 rounded-xl border-2 flex items-center justify-center text-2xl font-black ${i < 2 ? 'bg-amber-50 border-amber-300 text-amber-800' : 'bg-sky-50 border-sky-300 text-sky-800'}`}>{x}</div>
              <button type="button" aria-label="ลด" onClick={() => setDigit(i, x - 1)} className="w-10 h-6 rounded-lg bg-purple-100 text-purple-700 text-xs font-black cursor-pointer">▼</button>
              <span className="text-[10px] font-black text-gray-500">{heads[i]}</span>
            </div>
          </div>
        ))}
      </div>
      <p className="text-center text-lg font-black text-purple-800">= {fmtDec(val)}</p>
      <p className="text-center text-[11px] font-bold text-gray-500">{terms.length ? terms.join(' + ') : '0'}</p>
      {lab.shift && (
        <div className="flex justify-center gap-2">
          <button type="button" onClick={shiftL} className="px-3 py-1.5 rounded-xl bg-indigo-100 border-2 border-indigo-300 text-xs font-black text-indigo-800 cursor-pointer">× 10 (เลื่อนเลขไปทางซ้าย)</button>
          <button type="button" onClick={shiftR} className="px-3 py-1.5 rounded-xl bg-indigo-100 border-2 border-indigo-300 text-xs font-black text-indigo-800 cursor-pointer">÷ 10 (เลื่อนเลขไปทางขวา)</button>
        </div>
      )}
      {msg && <p className="text-center text-[11px] font-bold text-rose-600">{msg}</p>}
    </div>
  )
}

/** เส้นจำนวนการปัดเศษ: ลากค่า เลือกตำแหน่งที่จะปัด ดูว่าอยู่ใกล้จำนวนใดมากกว่า */
function RoundLab({ lab }: { lab: any }) {
  const maxT = Math.round((lab.max ?? 10) * 1000)
  const [v, setV] = useState<number>(Math.round((lab.init ?? 1.234) * 1000))
  const places: number[] = lab.places || [0, 1, 2]
  const [place, setPlace] = useState<number>(lab.place ?? places[places.length - 1])
  const u = place === 0 ? 1000 : place === 1 ? 100 : 10
  const lower = Math.floor(v / u) * u
  const upper = lower + u
  const mid = lower + u / 2
  const up = v >= mid
  const f = (t: number) => fmtDec(t / 1000)
  const names = ['จำนวนเต็ม', 'ทศนิยม 1 ตำแหน่ง', 'ทศนิยม 2 ตำแหน่ง']
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">📏 เส้นจำนวนการปัดเศษ (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] font-black text-gray-500">ปัดเป็น</span>
        {places.map((pl) => (
          <button key={pl} type="button" onClick={() => setPlace(pl)} className={`px-2.5 py-1 rounded-xl border-2 text-xs font-black cursor-pointer ${place === pl ? 'bg-purple-500 border-purple-500 text-white' : 'bg-white border-purple-200 text-purple-700'}`}>
            {names[pl]}
          </button>
        ))}
      </div>
      <input type="range" min={0} max={maxT} step={lab.step ?? 1} value={v} onChange={(e) => setV(Number(e.target.value))} className="w-full" aria-label="เลือกค่า" />
      <p className="text-center text-xl font-black text-purple-800">{f(v)}</p>
      <div className="relative h-10 mx-4">
        <div className="absolute left-0 right-0 top-4 h-1.5 rounded bg-gray-300" />
        <div className="absolute top-2 w-0.5 h-6 bg-gray-600" style={{ left: '0%' }} />
        <div className="absolute top-2 w-0.5 h-6 bg-gray-600" style={{ left: '100%' }} />
        <div className="absolute top-3 h-4 border-l-2 border-dashed border-rose-500" style={{ left: '50%' }} />
        <div className="absolute top-1.5 w-4 h-4 -ml-2 rounded-full bg-orange-500 border-2 border-white shadow" style={{ left: `${((v - lower) / u) * 100}%` }} />
      </div>
      <div className="flex justify-between text-[11px] font-black text-gray-600 mx-1">
        <span>{f(lower)}</span>
        <span className="text-rose-500">กึ่งกลาง {f(mid)}</span>
        <span>{f(upper)}</span>
      </div>
      <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-black text-emerald-800">
        {f(v)} อยู่{up ? 'ถึงหรือเลยจุดกึ่งกลางแล้ว จึงปัดขึ้น' : 'ก่อนถึงจุดกึ่งกลาง จึงปัดลง'} → ปัดเป็น {f(up ? upper : lower)}
      </p>
    </div>
  )
}

/** ตารางพื้นที่ทศนิยม: ความสูง (ส่วนสิบ) × ความกว้าง (ส่วนสิบ) = ส่วนซ้อนทับ (ส่วนร้อย) */
function DecAreaLab({ lab }: { lab: any }) {
  const [rn, setRn] = useState<number>(lab.init?.rn ?? 5)
  const [cn, setCn] = useState<number>(lab.init?.cn ?? 5)
  const stp = (label: string, v: number, set: (n: number) => void) => (
    <div className="flex items-center gap-1">
      <span className="text-[11px] font-black text-gray-600 w-40">{label}</span>
      <button type="button" onClick={() => set(Math.max(0, v - 1))} className="w-7 h-7 rounded-lg bg-white border-2 border-purple-200 font-black text-purple-700 cursor-pointer">−</button>
      <span className="w-14 text-center text-sm font-black">{fmtDec(v / 10, 1)}</span>
      <button type="button" onClick={() => set(Math.min(10, v + 1))} className="w-7 h-7 rounded-lg bg-white border-2 border-purple-200 font-black text-purple-700 cursor-pointer">+</button>
    </div>
  )
  return (
    <div className="rounded-2xl bg-white border-2 border-purple-100 p-3 space-y-2.5">
      <p className="text-xs font-black text-purple-700">🟩 ตารางพื้นที่: ทศนิยม × ทศนิยม (เล่นได้ฟรี ไม่เสียคะแนน)</p>
      {lab.note && <p className="text-[11px] font-bold text-gray-500">{lab.note}</p>}
      <div className="mx-auto w-48 h-48 grid border-2 border-gray-500 rounded-lg overflow-hidden" style={{ gridTemplateColumns: 'repeat(10, 1fr)', gridTemplateRows: 'repeat(10, 1fr)' }}>
        {Array.from({ length: 100 }).map((_, k) => {
          const a = Math.floor(k / 10) < rn
          const b = k % 10 < cn
          return <div key={k} className={`border border-gray-300 ${a && b ? 'bg-emerald-500' : a ? 'bg-amber-200' : b ? 'bg-sky-200' : 'bg-white'}`} />
        })}
      </div>
      <div className="space-y-1">
        {stp('แถวสีส้ม (ความสูง)', rn, setRn)}
        {stp('คอลัมน์สีฟ้า (ความกว้าง)', cn, setCn)}
      </div>
      <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-[11px] font-black text-emerald-800">
        ส่วนซ้อนทับสีเขียว {rn * cn} ช่อง จาก 100 ช่อง (1 ช่อง = 0.01) → {fmtDec(rn / 10, 1)} × {fmtDec(cn / 10, 1)} = {fmtDec((rn * cn) / 100, 2)}
      </p>
    </div>
  )
}

const decKey = (p: string, k: string) => {
  if (k === '.') return p.includes('.') ? p : (p || '0') + '.'
  if (p.length >= 8) return p
  if (p === '0') return k
  return p + k
}
const decReady = (p: string) => /^\d+(\.\d+)?$/.test(p) && !p.endsWith('.')

function DecPad({ input, setInput, disabled, onSend }: { input: string; setInput: (f: (p: string) => string) => void; disabled: boolean; onSend: () => void }) {
  const btn = 'h-12 rounded-2xl bg-white border-2 border-purple-200 text-xl font-black text-purple-800 active:scale-95 disabled:opacity-40 cursor-pointer'
  return (
    <div className="grid grid-cols-3 gap-2">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
        <button key={k} type="button" disabled={disabled} onClick={() => setInput((p) => decKey(p, k))} className={btn}>
          {k}
        </button>
      ))}
      <button type="button" disabled={disabled} onClick={() => setInput((p) => p.slice(0, -1))} className={btn} aria-label="ลบ">
        ⌫
      </button>
      <button type="button" disabled={disabled} onClick={() => setInput((p) => decKey(p, '0'))} className={btn}>
        0
      </button>
      <button type="button" disabled={disabled} onClick={() => setInput((p) => decKey(p, '.'))} className={btn} aria-label="จุดทศนิยม">
        .
      </button>
      <button type="button" disabled={disabled || !decReady(input)} onClick={onSend} className="col-span-3 py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-base font-black shadow active:scale-95 disabled:opacity-40 cursor-pointer">
        ✓ ส่งคำตอบ
      </button>
    </div>
  )
}

function Logbook({ lines, pickable, picked, onPick, wrongId }: { lines: any[]; pickable: boolean; picked: string; onPick: (id: string) => void; wrongId?: string }) {
  return (
    <div className="rounded-2xl bg-amber-50 border-2 border-amber-200 p-3 space-y-2" style={{ backgroundImage: 'repeating-linear-gradient(transparent 0 30px, rgba(217,119,6,.12) 30px 31px)' }}>
      <p className="text-xs font-black text-amber-800">📒 สมุดบันทึกของผู้ช่วยฝึกหัด</p>
      {lines.map((l) => {
        const sel = picked === l.id
        const isWrong = wrongId === l.id
        return (
          <button
            key={l.id}
            type="button"
            disabled={!pickable}
            onClick={() => onPick(l.id)}
            className={`w-full text-left rounded-xl px-3 py-2 text-sm font-bold border-2 transition-all ${
              isWrong ? 'bg-rose-100 border-rose-400 text-rose-900' : sel ? 'bg-purple-100 border-purple-500 text-purple-900 scale-[1.01]' : 'bg-white/90 border-amber-100 text-gray-800'
            } ${pickable ? 'cursor-pointer active:scale-[0.99] hover:border-purple-300' : 'cursor-default'}`}
          >
            <MathText text={l.text} />
            {isWrong && <span className="ml-1 text-[11px] font-black text-rose-600">← จุดที่เริ่มผิด</span>}
          </button>
        )
      })}
    </div>
  )
}

function FracPad({ input, setInput, form, disabled, onSend }: { input: string; setInput: (f: (p: string) => string) => void; form?: string; disabled: boolean; onSend: () => void }) {
  const btn = 'h-12 rounded-2xl bg-white border-2 border-purple-200 text-xl font-black text-purple-800 active:scale-95 disabled:opacity-40 cursor-pointer'
  return (
    <div className="grid grid-cols-3 gap-2">
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((k) => (
        <button key={k} type="button" disabled={disabled} onClick={() => setInput((p) => fracDigit(p, k, form))} className={btn}>
          {k}
        </button>
      ))}
      <button type="button" disabled={disabled} onClick={() => setInput((p) => fracDel(p, form))} className={btn} aria-label="ลบ">
        ⌫
      </button>
      <button type="button" disabled={disabled} onClick={() => setInput((p) => fracDigit(p, '0', form))} className={btn}>
        0
      </button>
      <button
        type="button"
        disabled={disabled || !fracCanNext(input, form)}
        onClick={() => setInput((p) => fracNext(p, form))}
        style={fracStep(input, form) === 'next' ? { animation: 'mr-nudge 1s ease-in-out infinite' } : undefined}
        className="h-12 rounded-2xl bg-indigo-100 border-2 border-indigo-300 text-sm font-black text-indigo-800 active:scale-95 disabled:opacity-40 cursor-pointer"
      >
        {fracNextLabel(input, form)}
      </button>
      <button
        type="button"
        disabled={disabled || !fracReady(input, form).ok}
        onClick={onSend}
        style={fracStep(input, form) === 'send' ? { animation: 'mr-nudge 1s ease-in-out infinite' } : undefined}
        className="col-span-3 py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-base font-black shadow active:scale-95 disabled:opacity-40 cursor-pointer"
      >
        ✓ ส่งคำตอบ
      </button>
    </div>
  )
}

/* ───────── หน้าเกม ───────── */

export default function KitchenPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [view, setView] = useState<'hub' | 'play' | 'result'>('hub')
  const [missions, setMissions] = useState<any[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [rewardEdit, setRewardEdit] = useState<Record<number, { coin: string; xp: string }>>({})
  const [adminMsg, setAdminMsg] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [sound, setSound] = useState(true)

  const [run, setRun] = useState<any>(null)
  const [content, setContent] = useState<any>(null)
  const [state, setState] = useState<Record<string, any>>({})
  const [phaseNo, setPhaseNo] = useState(1)
  const [mode, setMode] = useState<'intro' | 'question' | 'explain'>('intro')
  const [input, setInput] = useState('')
  const [choice, setChoice] = useState('')
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<any>(null)
  const [subNote, setSubNote] = useState<any>(null)
  const [scaffoldOn, setScaffoldOn] = useState(false)
  const [nudge, setNudge] = useState('')
  const [showViz, setShowViz] = useState(false)
  const [summary, setSummary] = useState<any>(null)

  const isAdmin = student?.role === 'admin'

  const audioRef = useRef<AudioContext | null>(null)
  const solvedChoice = useRef<Record<string, string>>({})

  const ensureAudio = () => {
    if (!audioRef.current) {
      const AC = window.AudioContext || (window as any).webkitAudioContext
      if (AC) audioRef.current = new AC()
    }
    audioRef.current?.resume?.()
  }
  const sfx = (n: SfxName, k = 0) => playSfx(audioRef.current, sound, n, k)

  useEffect(() => {
    const stored = localStorage.getItem('kidscoddy_user')
    if (!stored) {
      router.push('/login')
      return
    }
    const u = JSON.parse(stored)
    setStudent(u)
    loadHub(u.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const loadHub = async (uid: string) => {
    setLoading(true)
    setError('')
    try {
      const ms = await supabase.rpc('kitchen_list_missions', { p_user_id: uid })
      if (ms.error) throw ms.error
      if (!ms.data?.ok) throw new Error(ms.data?.error || 'load_failed')
      setMissions(ms.data.missions || [])
    } catch (err: any) {
      setError('โหลดภารกิจไม่สำเร็จ: ' + (err?.message || '') + ' (ต้องรัน kitchen_mission.sql ในฐานข้อมูลก่อน)')
    } finally {
      setLoading(false)
    }
  }

  const saveReward = async (m: any) => {
    if (!student) return
    const e = rewardEdit[m.id] || { coin: String(m.reward_coin ?? 0), xp: String(m.reward_xp ?? 0) }
    const coin = parseInt(e.coin, 10)
    const xp = parseInt(e.xp, 10)
    if (!(coin >= 0) || !(xp >= 0)) return setAdminMsg('กรอก coin และ XP เป็นจำนวนเต็มตั้งแต่ 0 ขึ้นไป')
    const { data, error: er } = await supabase.rpc('admin_kitchen_set_reward', { p_admin_id: student.id, p_mission_id: m.id, p_coin: coin, p_xp: xp })
    if (er || !data?.ok) return setAdminMsg('บันทึกไม่สำเร็จ: ' + (er?.message || data?.error || ''))
    setAdminMsg(`บันทึกแล้ว: "${m.title}" = ${coin} coin / ${xp} XP`)
    loadHub(student.id)
  }

  const applyRun = (data: any) => {
    const st = data.state || {}
    const ph: any[] = data.content.phases
    let target = ph.length
    for (let i = 0; i < ph.length; i++) {
      if (data.run?.phase_only) break
      if (ph[i].steps.some((s: any) => !st[s.id]?.solved)) {
        target = i + 1
        break
      }
    }
    setRun(data.run)
    setContent(data.content)
    setState(st)
    setPhaseNo(data.run?.phase_only || target)
    setMode('intro')
    setInput('')
    setChoice('')
    setFeedback(null)
    setSubNote(null)
    setScaffoldOn(false)
    setNudge('')
    setShowViz(false)
    setSummary(null)
    setView('play')
  }

  const startRun = async (m: any, restart = false, phase?: number) => {
    if (!student) return
    ensureAudio()
    if (restart && !phase && !window.confirm('เริ่มภารกิจใหม่ตั้งแต่ต้น? ความคืบหน้าของรอบนี้จะถูกทิ้งนะ')) return
    setBusy(true)
    try {
      const { data, error: e } = await supabase.rpc('kitchen_start_run', { p_user_id: student.id, p_mission_id: m.id, p_restart: restart, p_phase: phase ?? null })
      if (e) throw e
      if (!data?.ok) throw new Error(data?.error || 'start_failed')
      sfx('go')
      applyRun(data)
    } catch (err: any) {
      setError(err?.message === 'review_locked' ? 'ต้องพิชิตภารกิจนี้ก่อน จึงจะทบทวนรายสถานีได้' : 'เริ่มภารกิจไม่สำเร็จ: ' + (err?.message || ''))
    } finally {
      setBusy(false)
    }
  }

  /* ----- สถานะปัจจุบัน ----- */
  const phases: any[] = content?.phases || []
  const phase = phases[phaseNo - 1]
  const steps: any[] = phase?.steps || []
  const curStep = steps.find((s) => !state[s.id]?.solved)
  const st = curStep ? state[curStep.id] : null
  const hintsShown: string[] = st?.hints || []
  const wrong: number = st?.wrong || 0
  const subSolved: string[] = st?.sub_solved || []
  const scaffold: any[] = curStep?.scaffold || []
  const curSub = scaffoldOn ? scaffold.find((s) => !subSolved.includes(s.id)) : null
  const canScaffold = scaffold.length > 0 && (wrong >= 2 || hintsShown.length >= 2) && !scaffoldOn
  const activeKind: string | undefined = curSub ? curSub.kind : curStep?.kind
  const reviewPhase: number | null = run?.phase_only || null
  const scopePhases = reviewPhase ? phases.filter((p) => p.no === reviewPhase) : phases
  const totalSteps = scopePhases.reduce((n, p) => n + p.steps.length, 0)
  const solvedSteps = scopePhases.reduce((n, p) => n + p.steps.filter((s: any) => state[s.id]?.solved).length, 0)
  const stepForm = curSub ? undefined : curStep?.form

  const credit = (stepId: string) => {
    const x = state[stepId]
    if (!x) return 1
    return Math.max(0.4, 1 - 0.15 * (x.wrong || 0) - 0.15 * (x.hints || []).length - ((x.sub_solved || []).length > 0 ? 0.3 : 0))
  }

  /* ----- ตอบ / ขอคำใบ้ ----- */
  const submit = async (answer: string) => {
    if (!run || !curStep || busy) return
    ensureAudio()
    const sub = curSub?.id ?? null
    setBusy(true)
    setNudge('')
    try {
      const { data, error: e } = await supabase.rpc('kitchen_answer', {
        p_user_id: student.id,
        p_run_id: run.id,
        p_phase: phaseNo,
        p_step: curStep.id,
        p_answer: answer,
        p_sub: sub,
      })
      if (e) throw e
      if (!data?.ok) {
        setNudge('เกิดข้อผิดพลาด: ' + (data?.error || 'ลองใหม่อีกครั้ง'))
        return
      }
      const id = curStep.id
      setState((prev) => {
        const cur = prev[id] || { solved: false, wrong: 0, hints: [], sub_solved: [] }
        if (sub) return { ...prev, [id]: { ...cur, sub_solved: data.correct ? Array.from(new Set([...(cur.sub_solved || []), sub])) : cur.sub_solved } }
        return { ...prev, [id]: { ...cur, solved: data.correct ? true : cur.solved, wrong: data.wrong ?? cur.wrong } }
      })
      if (data.correct) {
        sfx('ding', sub ? 0 : 3)
        if (sub) {
          setSubNote({ text: data.explain })
          setInput('')
          const left = scaffold.filter((s) => s.id !== sub && !subSolved.includes(s.id)).length
          if (left === 0) {
            setScaffoldOn(false)
            setNudge('ขั้นตอนย่อยครบแล้ว! ตอนนี้ลองตอบโจทย์หลักอีกครั้ง 💪')
          }
        } else {
          solvedChoice.current[id] = choice
          setFeedback({ ...data, stepId: id })
          setSubNote(null)
          setMode('explain')
        }
      } else {
        sfx('buzz')
        setNudge('ยังไม่ถูก ไม่เป็นไรนะ! ลองใหม่ หรือกด "ขอคำใบ้" ก็ได้ — ไม่เสียคะแนนรวมที่สะสมมา')
      }
    } catch (err: any) {
      setNudge('ส่งคำตอบไม่สำเร็จ: ' + (err?.message || ''))
    } finally {
      setBusy(false)
    }
  }

  const askHint = async () => {
    if (!run || !curStep || busy) return
    ensureAudio()
    setBusy(true)
    try {
      const { data, error: e } = await supabase.rpc('kitchen_hint', { p_user_id: student.id, p_run_id: run.id, p_phase: phaseNo, p_step: curStep.id })
      if (e) throw e
      if (data?.ok && data.hint) {
        sfx('tick')
        const id = curStep.id
        setState((prev) => {
          const cur = prev[id] || { solved: false, wrong: 0, hints: [], sub_solved: [] }
          return { ...prev, [id]: { ...cur, hints: [...(cur.hints || []), data.hint] } }
        })
      } else if (data?.none) {
        setNudge(scaffold.length ? 'คำใบ้ของข้อนี้หมดแล้ว ลองแบ่งโจทย์เป็นขั้นตอนย่อยดูนะ' : 'คำใบ้ของข้อนี้หมดแล้ว ลองอ่านโจทย์อีกรอบ แล้วคิดทีละขั้นนะ')
      }
    } catch (err: any) {
      setNudge('ขอคำใบ้ไม่สำเร็จ: ' + (err?.message || ''))
    } finally {
      setBusy(false)
    }
  }

  const goNext = () => {
    const f = feedback
    if (f?.run_done) {
      if (f.summary?.first_time && f.summary?.reward_ok !== false) {
        try {
          const raw = localStorage.getItem('kidscoddy_user')
          if (raw) {
            const u = JSON.parse(raw)
            u.coins = (u.coins || 0) + (f.summary.reward_coin || 0)
            u.xp = (u.xp || 0) + (f.summary.reward_xp || 0)
            u.level = Math.floor(u.xp / 50) + 1
            localStorage.setItem('kidscoddy_user', JSON.stringify(u))
            setStudent(u)
          }
        } catch {}
      }
      setSummary(f.summary)
      setView('result')
      sfx('win')
      if (student) loadHub(student.id)
      return
    }
    setFeedback(null)
    setSubNote(null)
    setInput('')
    setChoice('')
    setScaffoldOn(false)
    setNudge('')
    setShowViz(false)
    if (f?.phase_done) {
      setPhaseNo((n) => n + 1)
      setMode('intro')
      sfx('combo')
    } else setMode('question')
  }

  /* ----- แป้นพิมพ์จริง ----- */
  useEffect(() => {
    if (view !== 'play' || mode !== 'question' || (activeKind !== 'fraction' && activeKind !== 'decimal')) return
    const form = stepForm
    const onKey = (e: KeyboardEvent) => {
      if (busy) return
      if (activeKind === 'decimal') {
        if (/^[0-9]$/.test(e.key)) setInput((p) => decKey(p, e.key))
        else if (e.key === '.' || e.key === ',') setInput((p) => decKey(p, '.'))
        else if (e.key === 'Backspace') setInput((p) => p.slice(0, -1))
        else if (e.key === 'Enter' && decReady(input)) submit(input)
        return
      }
      if (/^[0-9]$/.test(e.key)) setInput((p) => fracDigit(p, e.key, form))
      else if (e.key === 'Backspace') setInput((p) => fracDel(p, form))
      else if (e.key === '/' || e.key === ' ' || e.key === 'Tab') {
        e.preventDefault()
        setInput((p) => fracNext(p, form))
      } else if (e.key === 'Enter') {
        if (fracReady(input, form).ok) submit(fracCompose(input, form))
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, mode, activeKind, input, busy, stepForm, curStep?.id, curSub?.id])

  const styles = (
    <>
      <RaceStyles />
      <style>{`
        @keyframes kt-pop{0%{transform:scale(.7);opacity:0}60%{transform:scale(1.08);opacity:1}100%{transform:scale(1)}}
        @keyframes kt-steam{0%{transform:translateY(0);opacity:.7}100%{transform:translateY(-18px);opacity:0}}
      `}</style>
    </>
  )

  /* ───────── หน้าหลักของภารกิจ ───────── */
  if (loading && view === 'hub') {
    return (
      <div className="min-h-screen flex items-center justify-center bg-amber-50">
        {styles}
        <p className="text-lg font-black text-amber-700 animate-pulse">🍰 กำลังเปิดร้านขนม...</p>
      </div>
    )
  }

  if (view === 'hub') {
    const myStars: Record<string, { stars: number }> = {}
    const clearedBy: Record<string, any[]> = {}
    const gradeEmoji: Record<string, string> = { 'ป.4': '🥐', 'ป.5': '🍰', 'ป.6': '🏆' }
    const stages = missions.map((m) => {
      const pr = m.progress
      const done = !!pr?.first_done_at
      if (done) myStars[String(m.id)] = { stars: Math.max(1, pr.stars || 1) }
      clearedBy[String(m.id)] = [...(m.conquerors || [])].sort((x: any, y: any) => (y.coinsEarned || 0) - (x.coinsEarned || 0))
      return {
        id: m.id,
        name: m.title,
        emoji: m.emoji || gradeEmoji[m.grade] || '👨‍🍳',
        is_boss: m.grade === 'ป.6',
        min_player_level: 0,
        wins: done ? 1 : 0,
        reward_coins: m.reward_coin || 0,
        reward_xp: m.reward_xp || 0,
        progress: { done: m.active_run?.solved_steps || 0, total: m.total_steps || 0 },
      }
    })
    const currentId = missions.find((m) => m.active_run)?.id ?? missions.find((m) => !m.progress?.first_done_at)?.id ?? null
    const sel = missions.find((m) => m.id === selectedId) || null
    const selPr = sel?.progress
    const selDone = !!selPr?.first_done_at
    const edit = sel ? rewardEdit[sel.id] || { coin: String(sel.reward_coin ?? 0), xp: String(sel.reward_xp ?? 0) } : { coin: '0', xp: '0' }
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-rose-50 to-orange-50 pb-12">
        {styles}
        <header className="bg-white/85 backdrop-blur-md shadow-sm border-b border-amber-100 px-6 py-4 sticky top-0 z-30">
          <div className="w-full flex justify-between items-center">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-orange-500 to-rose-500 text-white flex items-center justify-center text-lg shadow-md shadow-orange-200">👨‍🍳</div>
              <div>
                <h1 className="font-extrabold text-gray-800 text-base">ครัวคณิตศาสตร์แห่งเมืองโค้ดดี้</h1>
                <p className="text-xs text-orange-600 font-bold">แตะด่านเพื่อดูรายละเอียดและลุยได้เลย</p>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => setSound((v) => !v)} className="w-9 h-9 rounded-full bg-white shadow text-sm cursor-pointer">
                {sound ? '🔊' : '🔇'}
              </button>
              <button type="button" onClick={() => router.push('/dashboard')} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer">
                🏠 กลับหน้าหลัก
              </button>
            </div>
          </div>
        </header>

        <main className="w-full max-w-[1000px] mx-auto px-2 sm:px-4 mt-4 sm:mt-6 space-y-3">
          {error && <p className="rounded-2xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs font-bold text-rose-700">{error}</p>}
          {adminMsg && <p className="rounded-2xl bg-sky-50 border border-sky-200 px-4 py-3 text-xs font-bold text-sky-800">{adminMsg}</p>}
          {missions.length === 0 ? (
            !error && <p className="text-center text-sm font-bold text-gray-500 py-10">ยังไม่มีภารกิจในตอนนี้</p>
          ) : (
            <AdventureMap responsive strictPath compact currentId={currentId} stages={stages} level={student?.level ?? 1} student={student} stars={myStars} clearedBy={clearedBy} onSelect={(s: any) => setSelectedId(s.id)} />
          )}
          <p className="text-center text-[11px] font-bold text-gray-500">🎁 รับ coin และ XP เฉพาะการพิชิตครั้งแรกของแต่ละภารกิจ • เล่นซ้ำคือการทบทวน ฝึกให้เก่งขึ้น</p>
        </main>

        {sel && (
          <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" onClick={() => setSelectedId(null)}>
            <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
              <div className="bg-gradient-to-r from-orange-500 to-rose-500 text-white px-6 py-5 flex items-start gap-4">
                <div className="text-5xl leading-none">{sel.emoji || gradeEmoji[sel.grade] || '👨‍🍳'}</div>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-bold text-orange-100">
                    {sel.grade ? `ระดับ ${sel.grade} • ` : ''}{sel.topic || 'เศษส่วนและจำนวนคละ'} • {sel.phases} สถานี • {sel.total_steps} ข้อ
                  </p>
                  <h2 className="text-lg font-black leading-snug">{sel.title}</h2>
                </div>
                <button onClick={() => setSelectedId(null)} aria-label="ปิด" className="w-8 h-8 shrink-0 rounded-full bg-white/25 text-sm font-bold cursor-pointer">
                  ✕
                </button>
              </div>

              <div className="p-6 space-y-4">
                <p className="text-sm text-gray-600 leading-relaxed">{sel.intro || 'ผ่านด่านตรวจทั้ง 4 สถานีเพื่อกอบกู้ครัวและรับรางวัลพิเศษ'}</p>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1 text-xs font-bold text-yellow-700 bg-yellow-50 px-2.5 py-1 rounded-xl border border-yellow-200">
                    <CoinIcon className="w-4 h-4" />
                    <span>+{sel.reward_coin ?? 0}</span>
                  </div>
                  <div className="text-xs font-bold px-2.5 py-1 rounded-xl border text-purple-700 bg-purple-50 border-purple-200">✨ +{sel.reward_xp ?? 0} XP</div>
                </div>

                {selDone ? (
                  <p className="text-xs font-black text-emerald-700">
                    ✅ พิชิตแล้ว! {[1, 2, 3].map((n) => (n <= (selPr.stars || 0) ? '⭐' : '☆')).join('')} คะแนนสูงสุด {selPr.best_total} • เล่นอีกครั้งเป็นการทบทวน (ไม่ได้ coin/XP เพิ่ม)
                  </p>
                ) : (
                  <p className="text-[11px] font-bold text-gray-500">🎯 พิชิตครั้งแรก (ผ่านครบทุกสถานี) รับรางวัลนี้ได้ครั้งเดียว ตอบผิดไม่ถูกหักคะแนนสะสม</p>
                )}

                {sel.active_run && (
                  <div className="p-3 rounded-2xl bg-orange-50 border border-orange-200 space-y-1.5">
                    <div className="flex justify-between text-xs font-black text-orange-800">
                      <span>📝 ผ่านแล้ว {sel.active_run.solved_steps}/{sel.total_steps} ข้อ</span>
                      <span>เหลืออีก {Math.max(0, sel.total_steps - sel.active_run.solved_steps)} ข้อ</span>
                    </div>
                    <div className="h-2 rounded-full bg-white overflow-hidden border border-orange-100">
                      <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${(sel.active_run.solved_steps / Math.max(1, sel.total_steps)) * 100}%` }} />
                    </div>
                  </div>
                )}

                {selPr && (
                  <div className="rounded-2xl bg-purple-50 border border-purple-100 p-3 grid grid-cols-[auto_1fr] gap-3 items-center">
                    <div className="w-28">
                      <Radar values={[selPr.best_concept, selPr.best_accuracy, selPr.best_applied]} />
                    </div>
                    <p className="text-[11px] font-bold text-gray-500">เล่นจบแล้ว {selPr.runs_done} ครั้ง กราฟแสดงคะแนนดีที่สุดของ 3 ด้าน</p>
                  </div>
                )}

                <CompletedAvatarsBadge completedUsers={clearedBy[String(sel.id)] || []} />

                {(selDone || isAdmin) && (sel.stations || []).length > 0 && (
                  <div className="rounded-2xl bg-sky-50 border-2 border-sky-200 p-3 space-y-2">
                    <p className="text-xs font-black text-sky-800">📚 โหมดทบทวน: เลือกสถานีที่อยากฝึกได้เลย {!selDone && isAdmin ? '(แอดมินทดลองได้)' : ''}</p>
                    {(() => {
                      const axVal: Record<string, number | null> = selPr ? { concept: selPr.best_concept, accuracy: selPr.best_accuracy, applied: selPr.best_applied } : {}
                      const axisOf = new Set((sel.stations as any[]).map((x) => x.axis))
                      const cand = Object.entries(axVal).filter(([k, v]) => axisOf.has(k) && typeof v === 'number') as [string, number][]
                      const weak = cand.length ? cand.reduce((m, c) => (c[1] < m[1] ? c : m)) : null
                      const axName: Record<string, string> = { concept: 'ความเข้าใจ', accuracy: 'ความแม่นยำ', applied: 'การประยุกต์' }
                      return (sel.stations as any[]).map((s) => (
                        <button
                          key={s.no}
                          type="button"
                          disabled={busy}
                          onClick={() => {
                            setSelectedId(null)
                            startRun(sel, false, s.no)
                          }}
                          className="w-full text-left rounded-2xl bg-white border-2 border-sky-100 hover:border-sky-300 px-3 py-2.5 flex items-center gap-3 cursor-pointer active:scale-[.99] disabled:opacity-50"
                        >
                          <span className="text-3xl">{s.emoji}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-sm font-black text-gray-800 leading-snug">{s.title}</span>
                            <span className="block text-[11px] font-bold text-gray-500">
                              {s.subtitle} • {s.steps} ข้อ • ฝึก{axName[s.axis] || ''}
                            </span>
                          </span>
                          <span className="shrink-0 text-right space-y-0.5">
                            {weak && weak[0] === s.axis && weak[1] < 90 && <span className="block text-[10px] font-black text-orange-600 bg-orange-50 border border-orange-200 rounded-full px-2">💡 แนะนำ</span>}
                            {s.best != null && <span className="block text-[10px] font-black text-emerald-700">ดีที่สุด {s.best}%</span>}
                          </span>
                        </button>
                      ))
                    })()}
                  </div>
                )}

                <div className="flex flex-col gap-2">
                  {(sel.active_run || !selDone) && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedId(null)
                        startRun(sel, false)
                      }}
                      className="w-full py-3.5 bg-gradient-to-r from-orange-500 to-rose-500 text-white text-sm font-black rounded-2xl shadow-lg shadow-orange-200 transition active:scale-95 disabled:opacity-50 cursor-pointer"
                    >
                      {sel.active_run ? `🍳 ทำต่อ (ผ่านแล้ว ${sel.active_run.solved_steps}/${sel.total_steps} ข้อ)` : '🚀 ลุยด่านนี้เลย!'}
                    </button>
                  )}
                  {sel.active_run && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedId(null)
                        startRun(sel, true)
                      }}
                      className="py-2 rounded-2xl bg-gray-100 text-xs font-black text-gray-600 cursor-pointer"
                    >
                      เริ่มใหม่ตั้งแต่ต้น
                    </button>
                  )}
                  {selDone && !sel.active_run && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setSelectedId(null)
                        startRun(sel, false)
                      }}
                      className="py-2.5 rounded-2xl bg-amber-100 text-xs font-black text-amber-800 cursor-pointer"
                    >
                      🔁 ทบทวนทั้งภารกิจตั้งแต่สถานีที่ 1
                    </button>
                  )}
                </div>

                {isAdmin && (
                  <div className="rounded-2xl bg-indigo-50 border-2 border-indigo-200 p-3 space-y-2">
                    <p className="text-[11px] font-black text-indigo-800">🛠️ Admin: กำหนดรางวัลครั้งแรกของภารกิจนี้</p>
                    <div className="flex items-end gap-2">
                      <label className="text-[11px] font-black text-gray-600">
                        🪙 Coin
                        <input type="number" min={0} value={edit.coin} onChange={(e) => setRewardEdit((r) => ({ ...r, [sel.id]: { ...edit, coin: e.target.value } }))} className="block w-24 rounded-xl border-2 border-indigo-200 px-2 py-1 text-sm font-black" />
                      </label>
                      <label className="text-[11px] font-black text-gray-600">
                        ✨ XP
                        <input type="number" min={0} value={edit.xp} onChange={(e) => setRewardEdit((r) => ({ ...r, [sel.id]: { ...edit, xp: e.target.value } }))} className="block w-24 rounded-xl border-2 border-indigo-200 px-2 py-1 text-sm font-black" />
                      </label>
                      <button type="button" onClick={() => saveReward(sel)} className="px-3 py-2 rounded-xl bg-indigo-500 text-white text-xs font-black cursor-pointer">
                        บันทึก
                      </button>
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

  /* ───────── หน้าสรุปผล ───────── */
  if (view === 'result' && summary?.review) {
    const AXN: Record<string, string> = { concept: 'ความเข้าใจ', accuracy: 'ความแม่นยำ', applied: 'การประยุกต์' }
    void AXN
    return (
      <div className="min-h-screen bg-gradient-to-br from-sky-50 via-amber-50 to-purple-50 flex items-center justify-center p-4">
        {styles}
        <ResultConfetti active count={summary.stars >= 3 ? 50 : 24} />
        <div className="w-full max-w-md bg-white rounded-[2rem] shadow-2xl border-4 border-sky-300 p-6 space-y-4 text-center" style={{ animation: 'kt-pop .5s ease-out' }}>
          <div className="text-6xl">📚</div>
          <h2 className="text-xl font-black text-gray-800">ทบทวนเสร็จแล้ว!</h2>
          <p className="text-sm font-extrabold text-purple-600">{summary.phase_title}</p>
          <div className="text-4xl tracking-widest">
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= summary.stars ? '' : 'grayscale opacity-25'}>⭐</span>
            ))}
          </div>
          <p className="text-3xl font-black text-orange-600">
            <CountUp to={summary.score} ms={900} />% <span className="text-base text-gray-500">รอบนี้</span>
          </p>
          <p className="text-xs font-black text-sky-700">
            {summary.improved ? `🎉 ทำได้ดีขึ้นกว่าเดิม! คะแนนดีที่สุดของสถานีนี้ ${summary.best}%` : summary.first_review ? `คะแนนดีที่สุดของสถานีนี้ ${summary.best}%` : `คะแนนดีที่สุดของสถานีนี้ ${summary.best}% (ลองทำให้ดีกว่านี้อีกนะ)`}
          </p>
          <p className="text-[11px] font-bold text-gray-500">การทบทวนไม่ได้ coin/XP และไม่เปลี่ยนคะแนนภารกิจ แต่ช่วยให้แม่นขึ้น</p>
          <div className="flex flex-col gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setSelectedId(run?.mission_id ?? null)
                setView('hub')
                setSummary(null)
              }}
              className="py-3 rounded-2xl bg-gradient-to-br from-sky-500 to-indigo-500 text-white text-sm font-black shadow cursor-pointer"
            >
              📚 ทบทวนสถานีอื่นต่อ
            </button>
            <button type="button" disabled={busy} onClick={() => startRun({ id: run?.mission_id }, false, summary.phase)} className="py-2.5 rounded-2xl bg-amber-100 text-amber-800 text-xs font-black cursor-pointer">
              🔁 ทบทวนสถานีนี้อีกครั้ง
            </button>
            <button
              type="button"
              onClick={() => {
                setView('hub')
                setSummary(null)
              }}
              className="py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-black cursor-pointer"
            >
              กลับแผนที่ภารกิจ
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (view === 'result' && summary) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-amber-50 via-rose-50 to-purple-50 flex items-center justify-center p-4">
        {styles}
        <ResultConfetti active count={summary.stars >= 3 ? 70 : 44} />
        <div className="w-full max-w-md bg-white rounded-[2rem] shadow-2xl border-4 border-amber-300 p-6 space-y-4 text-center" style={{ animation: 'kt-pop .5s ease-out' }}>
          <div className="text-7xl" style={{ animation: 'mr-hero .9s ease-out both' }}>
            👨‍🍳
          </div>
          <h2 className="text-xl font-black text-gray-800">ภารกิจสำเร็จ!</h2>
          <div className="text-4xl tracking-widest">
            {[1, 2, 3].map((n) => (
              <span key={n} className={n <= summary.stars ? '' : 'grayscale opacity-25'} style={n <= summary.stars ? { display: 'inline-block', animation: `mr-hero .6s ease-out ${0.4 + n * 0.25}s both` } : undefined}>
                ⭐
              </span>
            ))}
          </div>
          <p className="text-3xl font-black text-orange-600">
            <CountUp to={summary.total} ms={1200} /> <span className="text-base text-gray-500">คะแนนรวม</span>
          </p>

          <Radar values={[summary.concept, summary.accuracy, summary.applied]} />

          <div className="space-y-2 text-left">
            {AXES.map((a) => {
              const v = summary[a.key] as number
              return (
                <div key={a.key} className="rounded-2xl bg-gray-50 border border-gray-100 p-3 space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-black text-gray-700">
                      {a.icon} {a.label}
                    </span>
                    <span className={`text-sm font-black ${v >= 80 ? 'text-emerald-600' : v >= 50 ? 'text-amber-600' : 'text-rose-600'}`}>{v}</span>
                  </div>
                  <div className="h-2 rounded-full bg-gray-200 overflow-hidden">
                    <div className={`h-full ${v >= 80 ? 'bg-emerald-500' : v >= 50 ? 'bg-amber-400' : 'bg-rose-400'} transition-all duration-1000`} style={{ width: `${v}%` }} />
                  </div>
                  <p className="text-[11px] font-bold text-gray-500">{v >= 80 ? 'แข็งแรงมาก! รักษาไว้นะ' : v >= 50 ? 'กำลังไปได้ดี ฝึกอีกนิดจะเก่งขึ้นอีก' : `ฝึกเพิ่มได้ เคล็ดลับ: ${a.tip}`}</p>
                </div>
              )
            })}
          </div>

          {summary.first_time ? (
            <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-3 space-y-1" style={{ animation: 'mr-glow 1.6s ease-in-out infinite' }}>
              <p className="text-sm font-black text-amber-800">🎁 พิชิตภารกิจครั้งแรก! ได้รับรางวัล</p>
              <p className="text-lg font-black text-orange-600">
                🪙 +{summary.reward_coin ?? 0} coin &nbsp; ⭐ +{summary.reward_xp ?? 0} XP
              </p>
              {summary.reward_ok === false && <p className="text-[11px] font-black text-rose-600">บันทึกรางวัลลงบัญชียังไม่สำเร็จ ลองเล่นภารกิจนี้อีกครั้ง หรือแจ้งครูนะ</p>}
            </div>
          ) : (
            <p className="rounded-2xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs font-black text-sky-800">📚 นี่คือการเล่นทบทวน ไม่ได้ coin/XP เพิ่ม แต่คะแนนและดาวที่ดีที่สุดยังถูกบันทึกไว้</p>
          )}
          {summary.resilient && <p className="text-xs font-black text-purple-700">💪 คุณคือนักแก้ปัญหาไม่ยอมแพ้ — ผิดแล้วกลับมาแก้ได้ นั่นแหละคือเชฟนักคิด!</p>}

          <div className="flex flex-col gap-2 pt-1">
            <button type="button" onClick={() => router.push('/monster')} className="py-3 rounded-2xl bg-gradient-to-br from-purple-500 to-fuchsia-500 text-white text-sm font-black shadow cursor-pointer">
              ⚔️ ไปฝึกต่อในเกมจอมเวทย์
            </button>
            <button
              type="button"
              onClick={() => {
                setView('hub')
                setSummary(null)
              }}
              className="py-2.5 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-black cursor-pointer"
            >
              กลับหน้าภารกิจ
            </button>
          </div>
        </div>
      </div>
    )
  }

  /* ───────── หน้าเล่นภารกิจ ───────── */
  if (!content || !phase) return null
  const visual = phase.visual || {}
  const pickedWrongLine = solvedChoice.current['p2s1']
  const renderLab = (v: any, k: string) =>
    v?.type === 'grid' ? <GridLab key={k} lab={v} /> : v?.type === 'slice' ? <SliceLab key={k} lab={v} /> : v?.type === 'strips' ? <StripLab key={k} lab={v} /> : v?.type === 'area' ? <AreaLab key={k} lab={v} /> : v?.type === 'hundreds' ? <HundredLab key={k} lab={v} /> : v?.type === 'place' ? <PlaceLab key={k} lab={v} /> : v?.type === 'round' ? <RoundLab key={k} lab={v} /> : v?.type === 'decarea' ? <DecAreaLab key={k} lab={v} /> : null
  const bossHp = phase.visual?.type === 'boss' ? (state[curStep?.id || '']?.solved || !curStep ? 0 : Math.max(15, 100 - subSolved.length * (scaffold.length ? 85 / scaffold.length : 0))) : 0

  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 via-rose-50 to-orange-50 pb-16">
      {styles}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur border-b border-amber-100 px-3 py-2">
        <div className="max-w-xl mx-auto space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setView('hub')
                if (student) loadHub(student.id)
              }}
              className="text-xs font-black text-purple-600 cursor-pointer"
            >
              ← พักก่อน (ความคืบหน้าถูกเก็บไว้)
            </button>
            <div className="flex items-center gap-2">
              {student && <AvatarDisplay user={student} size="xs" />}
              <button type="button" onClick={() => setSound((v) => !v)} className="w-8 h-8 rounded-full bg-amber-50 border border-amber-100 text-sm cursor-pointer">
                {sound ? '🔊' : '🔇'}
              </button>
            </div>
          </div>
          {reviewPhase && <p className="text-center text-[11px] font-black text-sky-600">📚 โหมดทบทวน • ไม่ได้ coin/XP และไม่กระทบคะแนนภารกิจ</p>}
          <div className="flex items-center gap-1.5">
            {scopePhases.map((p) => {
              const done = p.steps.every((s: any) => state[s.id]?.solved)
              const cur = p.no === phaseNo
              return (
                <div key={p.no} className={`flex-1 rounded-xl py-1 text-center border-2 text-lg ${done ? 'bg-emerald-100 border-emerald-300' : cur ? 'bg-amber-100 border-amber-400 scale-105' : 'bg-gray-50 border-gray-100 grayscale opacity-60'}`}>
                  {done ? '✅' : p.emoji}
                </div>
              )
            })}
          </div>
          <div className="h-1.5 rounded-full bg-amber-100 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500 transition-all duration-500" style={{ width: `${(solvedSteps / Math.max(1, totalSteps)) * 100}%` }} />
          </div>
        </div>
      </header>

      <main className="max-w-xl mx-auto px-4 pt-4 space-y-4">
        {mode === 'intro' && (
          <div className="rounded-[2rem] bg-white shadow-xl border-4 border-amber-200 p-6 text-center space-y-3" style={{ animation: 'kt-pop .4s ease-out' }}>
            <div className="text-7xl">{phase.emoji}</div>
            <p className="text-[11px] font-black text-orange-500 tracking-widest">สถานีที่ {phase.no}/{phases.length}</p>
            <h2 className="text-xl font-black text-gray-800">{phase.title.replace(/^สถานีที่ \d+: /, '')}</h2>
            <p className="text-sm font-extrabold text-purple-600">{phase.subtitle}</p>
            <p className="text-sm font-bold text-gray-600 leading-relaxed">
              <MathText text={phase.story} />
            </p>
            <button
              type="button"
              onClick={() => {
                ensureAudio()
                setMode('question')
                sfx('go')
              }}
              className="px-8 py-3 rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white text-base font-black shadow-lg active:scale-95 cursor-pointer"
            >
              เริ่มสถานีนี้ ▶
            </button>
          </div>
        )}

        {mode !== 'intro' && (
          <>
            {/* ภาพประกอบสถานี */}
            {visual.type === 'jars' && <JarsLab visual={visual} />}
            {visual.type === 'order' && (
              <div className="rounded-3xl bg-orange-50 border-2 border-orange-100 p-4 space-y-2">
                {(visual.items || []).map((it: any, i: number) => (
                  <div key={i} className="flex items-center gap-3 rounded-2xl bg-white border border-orange-100 px-3 py-2">
                    <span className="text-3xl">{it.emoji}</span>
                    <p className="text-sm font-bold text-gray-700">
                      <MathText text={it.text} />
                    </p>
                  </div>
                ))}
              </div>
            )}
            {visual.type === 'boss' && (
              <div className="rounded-3xl bg-gradient-to-br from-purple-100 to-rose-100 border-2 border-purple-200 p-4 text-center space-y-2">
                <div className="text-7xl" style={{ animation: bossHp === 0 ? 'mr-ko 1.1s ease-in forwards' : 'mr-bob 2s ease-in-out infinite' }}>
                  {visual.emoji}
                </div>
                <p className="text-sm font-black text-purple-800">{visual.name}</p>
                <div className="h-3 rounded-full bg-white/80 border border-purple-200 overflow-hidden max-w-[260px] mx-auto">
                  <div className="h-full bg-gradient-to-r from-rose-500 to-orange-400 transition-all duration-700" style={{ width: `${bossHp}%` }} />
                </div>
                <p className="text-[11px] font-bold text-purple-500">ตอบถูกแต่ละขั้นตอน ความมั่นใจของนักชิมจะลดลง!</p>
              </div>
            )}
            {['strips', 'area', 'hundreds', 'place', 'round', 'decarea'].includes(visual.type) && renderLab(visual, 'ph' + phase.no)}
            {visual.type === 'logbook' && (
              <>
                {curStep?.kind !== 'pick_line' && <Logbook lines={visual.lines || []} pickable={false} picked="" onPick={() => {}} wrongId={pickedWrongLine} />}
                {mode === 'question' && (
                  <button type="button" onClick={() => setShowViz((v) => !v)} className="w-full py-2 rounded-2xl bg-white border-2 border-purple-200 text-xs font-black text-purple-700 cursor-pointer">
                    {showViz ? 'ซ่อนห้องทดลอง' : '🔬 เปิดห้องทดลอง (ลองตัดส่วนดู)'}
                  </button>
                )}
                {showViz && <SliceLab lab={visual.lab || {}} />}
              </>
            )}
            {mode === 'question' && renderLab(curStep?.visual, curStep?.id || '')}

            {/* การ์ดโจทย์ / เฉลย */}
            {curStep && mode === 'question' && (
              <div className="rounded-[2rem] bg-white shadow-lg border-2 border-purple-100 p-4 space-y-3">
                <p className="text-[11px] font-black text-orange-500">
                  ข้อ {steps.findIndex((s) => s.id === curStep.id) + 1}/{steps.length} ของสถานีนี้
                </p>
                {curSub ? (
                  <div className="rounded-2xl bg-indigo-50 border-2 border-indigo-200 p-3 space-y-1">
                    <p className="text-[11px] font-black text-indigo-700">
                      🧩 ขั้นตอนย่อย {scaffold.findIndex((s) => s.id === curSub.id) + 1}/{scaffold.length}
                    </p>
                    <p className="text-base font-black text-gray-800 leading-relaxed">
                      <MathText text={curSub.prompt} />
                    </p>
                  </div>
                ) : (
                  <p className="text-base font-black text-gray-800 leading-relaxed">
                    <MathText text={curStep.prompt} />
                  </p>
                )}

                {subNote && (
                  <p className="rounded-xl bg-emerald-50 border border-emerald-200 px-3 py-2 text-xs font-bold text-emerald-800">
                    ✅ <MathText text={subNote.text || ''} />
                  </p>
                )}

                {/* คำใบ้ที่เปิดแล้ว */}
                {hintsShown.length > 0 && (
                  <div className="rounded-2xl bg-amber-50 border border-amber-200 p-3 space-y-1">
                    {hintsShown.map((h, i) => (
                      <p key={i} className="text-xs font-bold text-amber-900">
                        💡 คำใบ้ {i + 1}: <MathText text={h} />
                      </p>
                    ))}
                  </div>
                )}

                {/* ช่องตอบ */}
                {activeKind === 'pick_line' && (
                  <>
                    <Logbook lines={visual.lines || []} pickable={!busy} picked={choice} onPick={setChoice} />
                    <button
                      type="button"
                      disabled={busy || !choice}
                      onClick={() => submit(choice)}
                      className="w-full py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-base font-black shadow disabled:opacity-40 cursor-pointer"
                    >
                      ✓ ยืนยันบรรทัดนี้
                    </button>
                  </>
                )}
                {activeKind === 'choice' && (
                  <div className="space-y-2">
                    {(curStep.options || []).map((o: any, i: number) => (
                      <button
                        key={o.id}
                        type="button"
                        disabled={busy}
                        onClick={() => setChoice(o.id)}
                        className={`w-full text-left rounded-2xl border-2 px-3 py-2.5 text-sm font-bold flex gap-2 transition-all cursor-pointer active:scale-[0.99] ${
                          choice === o.id ? 'bg-purple-100 border-purple-500 text-purple-900' : 'bg-white border-gray-200 text-gray-700 hover:border-purple-300'
                        }`}
                      >
                        <span className={`shrink-0 w-6 h-6 rounded-full flex items-center justify-center text-xs font-black ${choice === o.id ? 'bg-purple-500 text-white' : 'bg-gray-100 text-gray-500'}`}>{['ก', 'ข', 'ค', 'ง'][i]}</span>
                        <span>
                          <MathText text={o.text} />
                        </span>
                      </button>
                    ))}
                    <button
                      type="button"
                      disabled={busy || !choice}
                      onClick={() => submit(choice)}
                      className="w-full py-3 rounded-2xl bg-gradient-to-br from-emerald-500 to-teal-500 text-white text-base font-black shadow disabled:opacity-40 cursor-pointer"
                    >
                      ✓ ยืนยันคำตอบ
                    </button>
                  </div>
                )}
                {activeKind === 'fraction' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-purple-50/60 border-2 border-purple-200 px-3 py-3 flex flex-col items-center">
                      <FractionAnswerBox input={input} form={stepForm} />
                    </div>
                    <p className="text-[11px] font-extrabold text-indigo-600 text-center">{fracRule(stepForm)}</p>
                    <FracPad input={input} setInput={setInput} form={stepForm} disabled={busy} onSend={() => submit(fracCompose(input, stepForm))} />
                  </div>
                )}

                {activeKind === 'decimal' && (
                  <div className="space-y-3">
                    <div className="rounded-2xl bg-purple-50/60 border-2 border-purple-200 px-3 py-3 flex items-center justify-center gap-2 min-h-[4rem]">
                      <span className="text-3xl font-black text-purple-800 tracking-wide">{input || <span className="text-purple-300">0.00</span>}</span>
                      {curStep?.unit && <span className="text-sm font-black text-gray-500">{curStep.unit}</span>}
                    </div>
                    <p className="text-[11px] font-extrabold text-indigo-600 text-center">พิมพ์ตัวเลข ใช้ปุ่ม . เป็นจุดทศนิยม (เช่น 2.5)</p>
                    <DecPad input={input} setInput={setInput} disabled={busy} onSend={() => submit(input)} />
                  </div>
                )}

                {nudge && <p className="rounded-2xl bg-sky-50 border border-sky-200 px-3 py-2 text-xs font-bold text-sky-800">👨‍🍳 {nudge}</p>}

                <div className="flex flex-wrap gap-2 pt-1">
                  <button type="button" disabled={busy} onClick={askHint} className="px-4 py-2 rounded-2xl bg-amber-100 hover:bg-amber-200 border border-amber-300 text-xs font-black text-amber-900 cursor-pointer disabled:opacity-50">
                    💡 ขอคำใบ้ (ไม่เสียคะแนนรวม)
                  </button>
                  {canScaffold && (
                    <button type="button" onClick={() => setScaffoldOn(true)} className="px-4 py-2 rounded-2xl bg-indigo-100 hover:bg-indigo-200 border border-indigo-300 text-xs font-black text-indigo-900 cursor-pointer">
                      🧩 แบ่งโจทย์เป็นขั้นตอนย่อย
                    </button>
                  )}
                  {scaffoldOn && (
                    <button type="button" onClick={() => setScaffoldOn(false)} className="px-4 py-2 rounded-2xl bg-white border border-gray-200 text-xs font-black text-gray-600 cursor-pointer">
                      กลับไปโจทย์หลัก
                    </button>
                  )}
                </div>
              </div>
            )}

          </>
        )}

        {mode === 'explain' && feedback && (
          <div className="rounded-[2rem] bg-white shadow-lg border-4 border-emerald-200 p-5 space-y-3" style={{ animation: 'kt-pop .4s ease-out' }}>
            {(() => {
              const sid: string | undefined = feedback.stepId
              const cr = sid ? credit(sid) : 1
              const w = sid ? state[sid]?.wrong || 0 : 0
              return (
                <>
                  <p className="text-lg font-black text-emerald-600">✅ ถูกต้อง! {cr >= 0.85 ? '⭐⭐⭐' : cr >= 0.6 ? '⭐⭐' : '⭐'}</p>
                  {w > 0 && <p className="text-xs font-black text-purple-700">💪 ผิดแล้วกลับมาแก้ได้ — นี่แหละนักแก้ปัญหาไม่ยอมแพ้!</p>}
                  <p className="text-sm font-bold text-gray-700 leading-relaxed">
                    <MathText text={feedback.explain || ''} />
                  </p>
                  {feedback.phase_done && !feedback.run_done && <p className="text-sm font-black text-orange-600">🎉 ผ่านสถานีที่ {phase.no} แล้ว!</p>}
                  <button type="button" onClick={goNext} className="w-full py-3 rounded-2xl bg-gradient-to-br from-orange-500 to-rose-500 text-white text-base font-black shadow-lg active:scale-95 cursor-pointer">
                    {feedback.run_done ? '🏆 ดูผลภารกิจ' : feedback.phase_done ? 'ไปสถานีถัดไป ▶' : 'ข้อต่อไป ▶'}
                  </button>
                </>
              )
            })()}
          </div>
        )}
      </main>
    </div>
  )
}
