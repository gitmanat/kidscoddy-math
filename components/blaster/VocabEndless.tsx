'use client'
import dynamic from 'next/dynamic'
import { useState } from 'react'
import { supabase } from '@/lib/supabase'
import { SECTORS } from '@/lib/blaster/content'
import VocabBook from './VocabBook'

const Game: any = dynamic(() => import('./CorridorGame'), { ssr: false })
const BASE: any = Object.values(SECTORS).filter((s) => s.mode === 'drill').sort((a, b) => b.keys.length - a.keys.length)[0]
const YARD = {
  ...BASE, outdoor: true, no: 500, title: 'ตลุยศัพท์: สถานีอวกาศ', codex: undefined, maxActive: 3, speed: 0.6,
  intro: 'พิมพ์คำอังกฤษเพื่อยิง เล่นต่อเนื่องได้ไม่จำกัด กด Esc เมื่อต้องการหยุด',
  stages: [1, 2, 3].map((n) => ({ ...BASE.stages[0], count: 10, title: `คลื่นที่ ${n}`, text: 'ศัพท์ชีวิตประจำวัน' })),
}

/* ประโยคบอส: เลือกประโยคที่มีคำตรงกับรอบนั้นก่อน */
const SENTENCES = 'i am busy:ฉันยุ่ง|i am ready:ฉันพร้อมแล้ว|i am hungry:ฉันหิว|i am tired:ฉันเหนื่อย|i go to school:ฉันไปโรงเรียน|go home now:กลับบ้านตอนนี้|come with me:มากับฉัน|wait for me:รอฉันด้วย|i need help:ฉันต้องการความช่วยเหลือ|this is my book:นี่คือหนังสือของฉัน|that is my friend:นั่นคือเพื่อนของฉัน|where is the market:ตลาดอยู่ที่ไหน|what do you want:คุณต้องการอะไร|how are you today:วันนี้คุณเป็นอย่างไร|i like to read:ฉันชอบอ่านหนังสือ|she can swim:เธอว่ายน้ำได้|we play together:พวกเราเล่นด้วยกัน|do your homework:ทำการบ้านของคุณ|open the book:เปิดหนังสือ|wash your hands:ล้างมือของคุณ|drink some water:ดื่มน้ำหน่อย|it is very hot:มันร้อนมาก|see you tomorrow:เจอกันพรุ่งนี้|the food is good:อาหารอร่อย'
  .split('|').map((x) => { const [en, th] = x.split(':'); return { en, th } })
const bossFor = (words: { en: string }[]) => {
  const seen = new Set(words.flatMap((w) => w.en.split(' ')))
  const score = (s: { en: string }) => s.en.split(' ').filter((w) => seen.has(w)).length + Math.random()
  return SENTENCES.map((s) => ({ s, n: score(s) })).sort((a, b) => b.n - a.n).slice(0, 4).map((x) => x.s)
}

const ZONES = ['ดาดฟ้าชมดาว', 'เขตดาวแดง', 'สวนโคจร', 'เนบิวลาม่วง']

export default function VocabEndless({ userId, prefs }: { userId?: string; prefs: any }) {
  const [run, setRun] = useState<{ n: number; words: { en: string; th: string }[]; boss: { en: string; th: string }[] } | null>(null)
  const [msg, setMsg] = useState('')
  const load = async (n: number) => {
    const { data, error } = await supabase.rpc('vocab_next', { p_user_id: userId, p_n: 30 })
    if (error || !data?.length) { setRun(null); return setMsg('โหลดคำศัพท์ไม่สำเร็จ ตรวจว่ารัน vocab_endless.sql แล้ว') }
    setMsg(''); setRun({ n, words: data, boss: bossFor(data) })
  }
  if (run) return (
    <Game key={run.n} auto={run.n > 1} sector={{ ...YARD, theme: run.n - 1, title: `ตลุยศัพท์: ${ZONES[(run.n - 1) % 4]} • รอบ ${run.n}` }} vocab={run.words} bossLines={run.boss} revealAfter={localStorage.getItem('vocab-reveal') === 'after'} practice={prefs.practice} guide="off" sound={prefs.sound} reduceMotion={prefs.reduceMotion}
      onExit={() => setRun(null)}
      onFinish={async (stats: any, failed: boolean) => {
        if (!failed) await supabase.rpc('vocab_report', { p_user_id: userId, p_words: run.words.map((w) => w.en).filter((w) => !stats.swept_words?.includes(w)), p_missed: stats.missed_words ?? [] })
        if (failed) { setRun(null); setMsg('เกราะหมด กดเล่นใหม่ได้เลย') } else load(run.n + 1)
      }} />
  )
  return (
    <div className="text-center space-y-1">
      <button type="button" disabled={!userId} onClick={() => load(1)} className="px-5 py-3 rounded-xl bg-emerald-500 font-black text-slate-900 cursor-pointer">🛰️ ตลุยศัพท์สถานีอวกาศ</button>
      <VocabBook userId={userId} />
      {msg && <p className="text-xs text-amber-200">{msg}</p>}
    </div>
  )
}
