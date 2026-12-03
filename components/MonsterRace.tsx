'use client'

/**
 * MonsterRace.tsx — เอนจินสนามวิ่งปราบอสูร (KidsCoddy)
 * ใช้ร่วมกันทั้งโหมดเดี่ยว (variant="solo") และโหมดเล่นกับเพื่อน (versus / coop)
 *
 *  - ฟิสิกส์การวิ่ง: เร่ง → วิ่งเต็มสปีด → ชะลอ (ไม่วาร์ป)
 *  - ฉากเลื่อนหลายชั้น (parallax) ความเร็วตามความเร็วนักวิ่งและคอมโบ
 *  - ปีศาจอยู่ขวาสุดที่เส้นชัย ยิ่งใกล้ยิ่งตัวใหญ่ วิ่งชนปีศาจตอนจบเกม
 *  - อนุภาค (ฝุ่น เปลวไฟ เส้นความเร็ว ประกายตี พลุ กระดาษสี) วาดด้วย canvas
 *  - เสียงเอฟเฟกต์สังเคราะห์ด้วย WebAudio (ไม่ต้องมีไฟล์เสียง)
 */

import {
  forwardRef,
  memo,
  useCallback,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react'
import { AvatarDisplay } from '@/components/AvatarDisplay'

/* ───────────────────────── helpers ───────────────────────── */

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))
const rnd = (a: number, b: number) => a + Math.random() * (b - a)
const pick = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)]
const hash = (s: string) => {
  let h = 0
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0
  return Math.abs(h)
}
const CONF = ['#f43f5e', '#f59e0b', '#10b981', '#3b82f6', '#a855f7', '#ec4899', '#facc15', '#22d3ee']
const RAINBOW = ['#f472b6', '#facc15', '#34d399', '#60a5fa', '#a78bfa']

/* ───────────────────────── SFX (WebAudio) ───────────────────────── */

export type SfxName =
  | 'ding'
  | 'buzz'
  | 'whoosh'
  | 'hit'
  | 'crit'
  | 'ko'
  | 'win'
  | 'lose'
  | 'overtake'
  | 'overtaken'
  | 'tick'
  | 'go'
  | 'combo'
  | 'fever'

export function playSfx(ctx: AudioContext | null, enabled: boolean, name: SfxName, n = 0) {
  if (!enabled || !ctx) return
  // มีไฟล์เสียงจริง (public/sounds/monster) -> ใช้ไฟล์นั้นแทนเสียงสังเคราะห์
  const smp = SAMPLES[name]
  if (smp) {
    const src = ctx.createBufferSource()
    src.buffer = smp
    src.playbackRate.value = name === 'ding' ? Math.pow(2, Math.min(Math.max(n, 0), 12) / 12) : 1
    const g = ctx.createGain()
    g.gain.value = 0.9
    src.connect(g)
    g.connect(ctx.destination)
    src.start()
    return
  }
  const now = ctx.currentTime
  const tone = (f: number, len: number, type: OscillatorType = 'sine', vol = 0.06, delay = 0, slideTo?: number) => {
    const t0 = now + delay
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t0)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t0 + len)
    g.gain.setValueAtTime(vol, t0)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len)
    o.connect(g)
    g.connect(ctx.destination)
    o.start(t0)
    o.stop(t0 + len + 0.03)
  }
  const noise = (len: number, vol: number, delay = 0, f0 = 800, f1 = 800, q = 1, type: BiquadFilterType = 'lowpass') => {
    const t0 = now + delay
    const buf = ctx.createBuffer(1, Math.max(1, Math.floor(ctx.sampleRate * len)), ctx.sampleRate)
    const d = buf.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    const src = ctx.createBufferSource()
    src.buffer = buf
    const flt = ctx.createBiquadFilter()
    flt.type = type
    flt.Q.value = q
    flt.frequency.setValueAtTime(f0, t0)
    flt.frequency.exponentialRampToValueAtTime(Math.max(40, f1), t0 + len)
    const g = ctx.createGain()
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.exponentialRampToValueAtTime(vol, t0 + len * 0.25)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + len)
    src.connect(flt)
    flt.connect(g)
    g.connect(ctx.destination)
    src.start(t0)
  }

  switch (name) {
    case 'ding': {
      // คอมโบยิ่งสูง เสียงยิ่งสูงขึ้นทีละครึ่งเสียง
      const base = 587 * Math.pow(2, Math.min(Math.max(n, 0), 12) / 12)
      tone(base, 0.1, 'sine', 0.06)
      tone(base * 1.5, 0.16, 'sine', 0.06, 0.08)
      break
    }
    case 'buzz':
      tone(180, 0.28, 'sawtooth', 0.05, 0, 110)
      break
    case 'whoosh':
      noise(0.35, 0.07, 0, 500, 3200, 1.2, 'bandpass')
      break
    case 'hit':
      noise(0.18, 0.12, 0, 1400, 200)
      tone(140, 0.2, 'sine', 0.12, 0, 45)
      break
    case 'crit':
      noise(0.22, 0.14, 0, 2000, 160)
      tone(130, 0.25, 'sine', 0.14, 0, 40)
      tone(1568, 0.18, 'triangle', 0.05, 0.02)
      tone(2093, 0.22, 'triangle', 0.04, 0.09)
      break
    case 'ko':
      noise(0.7, 0.16, 0, 2400, 120)
      tone(110, 0.6, 'sawtooth', 0.07, 0, 30)
      ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, 0.35 + i * 0.11))
      tone(1047, 0.5, 'triangle', 0.05, 0.95)
      tone(1319, 0.5, 'triangle', 0.04, 0.95)
      break
    case 'win':
      ;[523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.24, 'triangle', 0.07, i * 0.11))
      break
    case 'lose':
      ;[392, 330, 262, 196].forEach((f, i) => tone(f, 0.35, 'triangle', 0.06, i * 0.2))
      noise(0.4, 0.08, 0, 600, 100)
      break
    case 'overtake':
      tone(600, 0.09, 'square', 0.03)
      tone(900, 0.12, 'square', 0.03, 0.08)
      noise(0.25, 0.05, 0, 600, 2800, 1, 'bandpass')
      break
    case 'overtaken':
      tone(500, 0.1, 'square', 0.03)
      tone(330, 0.16, 'square', 0.03, 0.09)
      break
    case 'tick':
      tone(1200, 0.05, 'square', 0.03)
      break
    case 'go':
      tone(880, 0.12, 'square', 0.04)
      tone(1320, 0.25, 'square', 0.04, 0.14)
      break
    case 'combo':
      ;[784, 988, 1175, 1568].forEach((f, i) => tone(f, 0.1, 'sine', 0.05, i * 0.06))
      break
    case 'fever':
      tone(300, 0.5, 'sawtooth', 0.04, 0, 1800)
      noise(0.5, 0.06, 0, 400, 5000, 1, 'bandpass')
      ;[523, 659, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.16, 'triangle', 0.06, 0.1 + i * 0.07))
      break
  }
}

/* ───────────────────────── ไฟล์เสียงจริง (ถ้ามี) + เพลงพื้นหลัง ───────────────────────── */

const SAMPLES: Record<string, AudioBuffer> = {}
let samplesState: 'idle' | 'loading' = 'idle'

/**
 * ถ้ามี public/sounds/monster/manifest.json (เช่น {"hit":"hit.mp3","ko":"ko.ogg","music":"bgm.mp3"})
 * จะโหลดไฟล์เสียงจริงมาใช้แทนเสียงสังเคราะห์ ชื่อที่รองรับ: ding buzz whoosh hit crit ko win lose
 * overtake overtaken tick go combo fever และ music (เพลงวนลูป) — ไม่มี manifest = ใช้เสียงสังเคราะห์ตามเดิม
 */
export function preloadSamples(ctx: AudioContext | null, base = '/sounds/monster/') {
  if (!ctx || samplesState !== 'idle') return
  samplesState = 'loading'
  fetch(`${base}manifest.json`)
    .then((r) => (r.ok ? r.json() : null))
    .then((m: Record<string, string> | null) => {
      if (!m) return
      Object.entries(m).forEach(async ([name, file]) => {
        try {
          const r = await fetch(`${base}${file}`)
          if (!r.ok) return
          SAMPLES[name] = await ctx.decodeAudioData(await r.arrayBuffer())
        } catch {}
      })
    })
    .catch(() => {})
}

export type Music = {
  start: (key?: number | string) => void
  stop: (fade?: number) => void
  /** 0 โล่ง · 1 ปกติ · 2 FEVER (เครื่องดนตรีเต็ม จังหวะเร็วขึ้น) */
  setLevel: (l: 0 | 1 | 2) => void
  /** 0..1 เวลาใกล้หมด -> จังหวะเร่งขึ้น */
  setDanger: (d: number) => void
}

type Theme = { root: number; bpm: number; minor: boolean; prog: number[] }
const THEMES: Theme[] = [
  { root: 57, bpm: 128, minor: false, prog: [0, 5, 7, 5] }, // ผจญภัยสดใส
  { root: 55, bpm: 140, minor: true, prog: [0, 8, 5, 7] }, // ลึกลับ ลุ้น
  { root: 60, bpm: 124, minor: false, prog: [0, 7, 9, 5] }, // ร่าเริง
  { root: 52, bpm: 146, minor: true, prog: [0, 3, 8, 7] }, // บอสสายโหด
]

/** เพลงพื้นหลังสังเคราะห์สด (เบส กลอง อาร์เป็จโจ ทำนอง) แต่ละด่านได้ธีมต่างกัน */
export function createMusic(getCtx: () => AudioContext | null, isOn: () => boolean): Music {
  let timer: any = null
  let bus: GainNode | null = null
  let fileSrc: AudioBufferSourceNode | null = null
  let step = 0
  let nextT = 0
  let theme = THEMES[0]
  let level: 0 | 1 | 2 = 1
  let danger = 0
  let seed = 0
  let noiseBuf: AudioBuffer | null = null
  const mtof = (m: number) => 440 * Math.pow(2, (m - 69) / 12)

  const voice = (ctx: AudioContext, f: number, t: number, len: number, type: OscillatorType, vol: number, slideTo?: number) => {
    if (!bus) return
    const o = ctx.createOscillator()
    const g = ctx.createGain()
    o.type = type
    o.frequency.setValueAtTime(f, t)
    if (slideTo) o.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + len)
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    o.connect(g)
    g.connect(bus)
    o.start(t)
    o.stop(t + len + 0.02)
  }
  const hit = (ctx: AudioContext, t: number, len: number, vol: number, freq: number, type: BiquadFilterType) => {
    if (!bus) return
    if (!noiseBuf) {
      noiseBuf = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.25), ctx.sampleRate)
      const d = noiseBuf.getChannelData(0)
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1
    }
    const src = ctx.createBufferSource()
    src.buffer = noiseBuf
    const f = ctx.createBiquadFilter()
    f.type = type
    f.frequency.value = freq
    const g = ctx.createGain()
    g.gain.setValueAtTime(vol, t)
    g.gain.exponentialRampToValueAtTime(0.0001, t + len)
    src.connect(f)
    f.connect(g)
    g.connect(bus)
    src.start(t)
    src.stop(t + len + 0.02)
  }

  const playStep = (ctx: AudioContext, s16: number, t: number, spb: number) => {
    const bar = Math.floor(s16 / 16) % theme.prog.length
    const s = s16 % 16
    const chord = theme.root + theme.prog[bar]
    const third = theme.minor ? 3 : 4
    // กลอง
    if (s % 4 === 0) voice(ctx, 150, t, 0.13, 'sine', 0.2, 45)
    if (level >= 1 && (s === 4 || s === 12)) hit(ctx, t, 0.1, 0.05, 1800, 'bandpass')
    if (level >= 2 ? s % 2 === 0 : level >= 1 && s % 4 === 2) hit(ctx, t, 0.04, level >= 2 ? 0.02 : 0.012, 7000, 'highpass')
    // เบส
    if (s === 0 || s === 3 || s === 6 || s === 8 || s === 11 || s === 14) voice(ctx, mtof(chord - 12), t, spb * 1.7, 'triangle', 0.1)
    // อาร์เป็จโจ
    if (level >= 1 && s % 2 === 0) {
      const tones = [0, third, 7, 12]
      voice(ctx, mtof(chord + 12 + tones[(s / 2 + bar) % 4]), t, spb * 1.4, 'square', 0.02)
    }
    // ทำนองหลัก (ตอน FEVER)
    if (level >= 2 && s % 4 === 0) {
      const sc = theme.minor ? [0, 3, 5, 7, 10] : [0, 2, 4, 7, 9]
      const idx = ((seed >> bar) + s * 7 + bar * 5) % sc.length
      voice(ctx, mtof(chord + 24 + sc[idx]), t, spb * 3, 'square', 0.028)
    }
  }

  const sched = () => {
    const ctx = getCtx()
    if (!ctx || !bus) return
    const spb = 60 / (theme.bpm * (1 + danger * 0.12 + (level >= 2 ? 0.06 : 0))) / 4
    if (nextT < ctx.currentTime - 0.3) nextT = ctx.currentTime + 0.05
    while (nextT < ctx.currentTime + 0.2) {
      playStep(ctx, step, nextT, spb)
      nextT += spb
      step++
    }
  }

  const stop = (fade = 0.5) => {
    const ctx = getCtx()
    clearInterval(timer)
    timer = null
    const b = bus
    const f = fileSrc
    bus = null
    fileSrc = null
    if (!b || !ctx) return
    b.gain.cancelScheduledValues(ctx.currentTime)
    b.gain.setValueAtTime(b.gain.value, ctx.currentTime)
    b.gain.linearRampToValueAtTime(0.0001, ctx.currentTime + fade)
    setTimeout(() => {
      try {
        f?.stop()
      } catch {}
      b.disconnect()
    }, fade * 1000 + 120)
  }

  return {
    start(key) {
      const ctx = getCtx()
      if (!ctx || !isOn()) return
      ctx.resume?.()
      stop(0.15)
      seed = typeof key === 'number' ? Math.abs(Math.floor(key)) : hash(String(key ?? 0))
      theme = THEMES[seed % THEMES.length]
      bus = ctx.createGain()
      bus.gain.setValueAtTime(0.0001, ctx.currentTime)
      bus.gain.linearRampToValueAtTime(0.55, ctx.currentTime + 0.8)
      bus.connect(ctx.destination)
      if (SAMPLES.music) {
        const src = ctx.createBufferSource()
        src.buffer = SAMPLES.music
        src.loop = true
        src.connect(bus)
        src.start()
        fileSrc = src
      } else {
        step = 0
        nextT = ctx.currentTime + 0.1
        timer = setInterval(sched, 40)
      }
    },
    stop,
    setLevel(l) {
      level = l
    },
    setDanger(d) {
      danger = Math.max(0, Math.min(1, d))
    },
  }
}

/* ───────────────────────── Particles (canvas) ───────────────────────── */

type Part = {
  x: number
  y: number
  vx: number
  vy: number
  g: number
  life: number
  max: number
  size: number
  rot: number
  vr: number
  grow: number
  drag: number
  len: number
  kind: 'dot' | 'rect' | 'emoji' | 'line' | 'ring' | 'star'
  color: string
  ch: string
  trail?: boolean
  to?: { x: number; y: number }
  speed?: number
  onEnd?: () => void
}

class Particles {
  list: Part[] = []
  add(p: Partial<Part> & { x: number; y: number }) {
    if (this.list.length > 480) return
    this.list.push({
      vx: 0, vy: 0, g: 0, life: 0, max: 0.6, size: 4, rot: 0, vr: 0, grow: 0, drag: 0, len: 0,
      kind: 'dot', color: '#fff', ch: '', ...p,
    })
  }
  update(dt: number) {
    const L = this.list
    for (let i = L.length - 1; i >= 0; i--) {
      const p = L[i]
      p.life += dt
      if (p.to) {
        // กระสุนพุ่งเข้าหาเป้า
        const dx = p.to.x - p.x
        const dy = p.to.y - p.y
        const d = Math.hypot(dx, dy)
        const step = (p.speed || 1000) * dt
        if (d <= step) {
          L.splice(i, 1)
          p.onEnd?.()
          continue
        }
        p.x += (dx / d) * step
        p.y += (dy / d) * step
        if (p.trail) {
          this.add({
            x: p.x, y: p.y, vx: rnd(-30, 30), vy: rnd(-30, 30), max: 0.35,
            size: rnd(2, 4.5), color: p.color, kind: 'dot', grow: -5,
          })
        }
        continue
      }
      p.vy += p.g * dt
      if (p.drag) {
        const k = Math.max(0, 1 - p.drag * dt)
        p.vx *= k
        p.vy *= k
      }
      p.x += p.vx * dt
      p.y += p.vy * dt
      p.rot += p.vr * dt
      p.size = Math.max(0, p.size + p.grow * dt)
      if (p.life >= p.max) L.splice(i, 1)
    }
  }
  draw(ctx: CanvasRenderingContext2D) {
    for (const p of this.list) {
      const t = p.life / p.max
      const a = p.kind === 'rect' ? 1 - Math.max(0, t - 0.7) / 0.3 : p.to ? 1 : 1 - t
      ctx.globalAlpha = clamp(a, 0, 1)
      switch (p.kind) {
        case 'dot':
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.arc(p.x, p.y, Math.max(0.1, p.size), 0, Math.PI * 2)
          ctx.fill()
          break
        case 'rect':
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.6)
          ctx.restore()
          break
        case 'emoji':
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.font = `${Math.max(4, p.size)}px serif`
          ctx.textAlign = 'center'
          ctx.textBaseline = 'middle'
          ctx.fillText(p.ch, 0, 0)
          ctx.restore()
          break
        case 'line':
          ctx.strokeStyle = p.color
          ctx.lineWidth = p.size
          ctx.beginPath()
          ctx.moveTo(p.x, p.y)
          ctx.lineTo(p.x + p.len, p.y)
          ctx.stroke()
          break
        case 'ring':
          ctx.strokeStyle = p.color
          ctx.lineWidth = 1 + 3 * (1 - t)
          ctx.beginPath()
          ctx.arc(p.x, p.y, Math.max(0.1, p.size + p.grow * p.life), 0, Math.PI * 2)
          ctx.stroke()
          break
        case 'star': {
          const s = p.size
          ctx.save()
          ctx.translate(p.x, p.y)
          ctx.rotate(p.rot)
          ctx.fillStyle = p.color
          ctx.beginPath()
          ctx.moveTo(0, -s)
          ctx.lineTo(s * 0.28, -s * 0.28)
          ctx.lineTo(s, 0)
          ctx.lineTo(s * 0.28, s * 0.28)
          ctx.lineTo(0, s)
          ctx.lineTo(-s * 0.28, s * 0.28)
          ctx.lineTo(-s, 0)
          ctx.lineTo(-s * 0.28, -s * 0.28)
          ctx.closePath()
          ctx.fill()
          ctx.restore()
          break
        }
      }
    }
    ctx.globalAlpha = 1
  }
}

const sparkBurst = (P: Particles, x: number, y: number, n = 14, crit = false) => {
  for (let i = 0; i < n; i++) {
    const a = rnd(0, Math.PI * 2)
    const s = rnd(120, crit ? 540 : 360)
    P.add({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60, g: 520, max: rnd(0.35, 0.75),
      size: rnd(2.5, 5.5), kind: 'dot', color: pick(['#fde047', '#fb923c', '#f97316', '#ffffff']), grow: -3,
    })
  }
  for (let i = 0; i < (crit ? 5 : 3); i++) {
    P.add({
      x, y, vx: rnd(-200, 200), vy: rnd(-260, -60), g: 300, max: 0.6,
      size: rnd(8, 14), kind: 'star', color: '#fde047', vr: rnd(-6, 6),
    })
  }
  P.add({ x, y, kind: 'ring', size: 8, grow: crit ? 260 : 180, max: 0.38, color: crit ? '#fb923c' : '#fde68a' })
}

/* ───────────────────────── Styles ───────────────────────── */

export function RaceStyles() {
  return (
    <style>{`
      @keyframes mr-stride{0%,100%{transform:translateY(0) rotate(3deg)}50%{transform:translateY(-7px) rotate(6deg) scaleX(1.03)}}
      @keyframes mr-idle{0%,100%{transform:translateY(0) scaleY(1)}50%{transform:translateY(1px) scaleY(.985)}}
      @keyframes mr-stumble{0%{transform:translateX(0) rotate(3deg)}25%{transform:translate(-12px,-6px) rotate(-22deg)}60%{transform:translate(-5px,2px) rotate(9deg)}100%{transform:translateX(0) rotate(3deg)}}
      @keyframes mr-attack{0%{transform:translateX(0) rotate(3deg) scale(1)}30%{transform:translateX(-12px) rotate(-8deg) scale(.94)}60%{transform:translateX(22px) rotate(12deg) scale(1.14)}100%{transform:translateX(0) rotate(3deg) scale(1)}}
      @keyframes mr-knocked{0%{transform:translate(0,0) rotate(0)}35%{transform:translate(-30px,-34px) rotate(-190deg)}70%{transform:translate(-40px,2px) rotate(-340deg)}100%{transform:translate(-34px,6px) rotate(-90deg)}}
      @keyframes mr-cheer{0%,100%{transform:translateY(0) rotate(-3deg) scale(1)}50%{transform:translateY(-18px) rotate(5deg) scale(1.08)}}
      @keyframes mr-bob{0%,100%{transform:translateY(0)}50%{transform:translateY(-6px)}}
      @keyframes mr-rage{0%,100%{transform:translate(0,0) rotate(0)}25%{transform:translate(-2px,-1px) rotate(-2deg)}75%{transform:translate(2px,1px) rotate(2deg)}}
      @keyframes mr-hurt{0%{transform:translateX(0) scale(1);filter:brightness(1)}15%{transform:translateX(14px) scale(.9) rotate(7deg);filter:brightness(2.4) saturate(0)}45%{transform:translateX(-7px) scale(1.06) rotate(-4deg);filter:brightness(1.4)}100%{transform:translateX(0) scale(1);filter:brightness(1)}}
      @keyframes mr-taunt{0%,100%{transform:scale(1)}30%{transform:scale(1.22) rotate(-5deg)}60%{transform:scale(1.12) rotate(4deg)}}
      @keyframes mr-ko{0%{transform:scale(1) rotate(0);opacity:1;filter:brightness(1)}18%{transform:scale(1.3) rotate(-10deg);filter:brightness(2.6)}100%{transform:translate(80px,-260px) rotate(900deg) scale(.15);opacity:0}}
      @keyframes mr-lunge{0%{transform:translateX(0) scale(1)}30%{transform:translateX(14px) scale(.94)}60%{transform:translateX(var(--lunge,-140px)) scale(1.35)}100%{transform:translateX(calc(var(--lunge,-140px) * .75)) scale(1.2)}}
      @keyframes mr-float{0%{transform:translateY(0) scale(.6);opacity:0}15%{opacity:1;transform:translateY(-12px) scale(1.25)}100%{transform:translateY(-64px) scale(1);opacity:0}}
      @keyframes mr-ribbon{0%{transform:translate(-50%,8px) scale(.6);opacity:0}15%{transform:translate(-50%,0) scale(1.12);opacity:1}25%{transform:translate(-50%,0) scale(1)}80%{transform:translate(-50%,0) scale(1);opacity:1}100%{transform:translate(-50%,-10px) scale(.95);opacity:0}}
      @keyframes mr-flash{0%{opacity:.7}100%{opacity:0}}
      @keyframes mr-vig{0%,100%{opacity:var(--v,.5)}50%{opacity:calc(var(--v,.5) * .55)}}
      @keyframes mr-hero{0%{transform:scale(.2) rotate(-20deg);opacity:0}55%{transform:scale(1.25) rotate(8deg);opacity:1}75%{transform:scale(.95) rotate(-3deg)}100%{transform:scale(1) rotate(0)}}
      @keyframes mr-fall{0%{transform:translate3d(0,-12vh,0) rotate(0);opacity:1}100%{transform:translate3d(var(--dx,0px),112vh,0) rotate(var(--rot,720deg));opacity:.9}}
      @keyframes mr-glow{0%,100%{box-shadow:0 0 0 0 rgba(251,191,36,0)}50%{box-shadow:0 0 28px 6px rgba(251,191,36,.55)}}
      @keyframes mr-caret{0%,49%{opacity:1}50%,100%{opacity:0}}
      @keyframes mr-nudge{0%,100%{transform:scale(1);box-shadow:0 0 0 0 rgba(99,102,241,.55)}50%{transform:scale(1.07);box-shadow:0 0 0 8px rgba(99,102,241,0)}}
      @keyframes mr-point{0%,100%{transform:translateX(0)}50%{transform:translateX(4px)}}
      @keyframes mr-fever{0%{background-position:0% 0}100%{background-position:300% 0}}
      .mr-freeze .mr-run,.mr-freeze .mr-monster{animation-play-state:paused}
      .mr-run{transform-origin:50% 100%;animation:mr-stride var(--stride,.42s) ease-in-out var(--dly,0s) infinite}
      .mr-run[data-fx="stumble"]{animation:mr-stumble .5s ease-out 0s both}
      .mr-run[data-fx="attack"]{animation:mr-attack .42s ease-out 0s both}
      .mr-run[data-fx="knocked"]{animation:mr-knocked .9s cubic-bezier(.2,.7,.3,1) 0s both}
      .mr-run[data-fx="cheer"]{animation:mr-cheer .5s ease-in-out 0s infinite}
      .mr-run[data-fx="idle"]{animation:mr-idle 1.6s ease-in-out 0s infinite}
      .mr-monster{transform-origin:50% 100%}
      .mr-monster[data-m="idle"]{animation:mr-bob 2s ease-in-out infinite}
      .mr-monster[data-m="idle"][data-rage="1"]{animation:mr-rage .3s linear infinite;filter:drop-shadow(0 0 10px rgba(239,68,68,.95)) saturate(1.5)}
      .mr-monster[data-m="hurt"]{animation:mr-hurt .5s ease-out both}
      .mr-monster[data-m="taunt"]{animation:mr-taunt .55s ease-out both}
      .mr-monster[data-m="ko"]{animation:mr-ko 1.1s cubic-bezier(.2,.6,.3,1) forwards}
      .mr-monster[data-m="lunge"]{animation:mr-lunge .9s cubic-bezier(.3,.7,.3,1) forwards}
      @media (prefers-reduced-motion: reduce){.mr-run[data-fx="run"],.mr-monster[data-m="idle"]{animation:none}}
    `}</style>
  )
}

/* ───────────────────────── ช่องพิมพ์คำตอบ ───────────────────────── */

/** เคอร์เซอร์กะพริบ บอกว่าตอนนี้พิมพ์อยู่ตรงนี้ */
export function Caret({ className = '' }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-[3px] h-[1em] bg-purple-600 rounded-sm align-middle ml-0.5 ${className}`}
      style={{ animation: 'mr-caret 1s steps(1) infinite' }}
    />
  )
}

export type PolyStep = 'a_empty' | 'a_filled' | 'b_empty' | 'b_filled'

/** ตอนนี้เด็กอยู่ขั้นไหนของคำตอบแบบ (x ± a)(x ± b) */
export function polyStep(input: string): PolyStep {
  const parts = input.split(' ')
  const idx = parts.length >= 2 ? 1 : 0
  const filled = (parts[idx] ?? '').replace('-', '').length > 0
  return idx === 0 ? (filled ? 'a_filled' : 'a_empty') : filled ? 'b_filled' : 'b_empty'
}

const POLY_HINT: Record<PolyStep, { text: string; tone: string; point?: boolean }> = {
  a_empty: { text: '① พิมพ์ตัวเลขช่องแรก • ติดลบ? กด +/− ', tone: 'text-purple-700' },
  a_filled: { text: 'กด “ถัดไป” เพื่อไปช่องที่สอง', tone: 'text-indigo-700', point: true },
  b_empty: { text: '② ช่องที่สอง พิมพ์ตัวเลข • ติดลบ? กด +/−', tone: 'text-purple-700' },
  b_filled: { text: 'พร้อมแล้ว! กด “ส่งคำตอบ”', tone: 'text-emerald-700', point: true },
}

/** พิมพ์ตัวเลข 1 หลัก: rtl=false เติมต่อท้าย (ซ้าย→ขวา) · rtl=true เติมเข้าทางซ้าย (เริ่มจากหลักหน่วย) */
export function typeDigit(prev: string, k: string, rtl: boolean): string {
  const parts = prev.split(' ')
  const last = parts[parts.length - 1] ?? ''
  const neg = last.startsWith('-')
  let d = neg ? last.slice(1) : last
  if (rtl && !d.includes('.')) d = k + d
  else d = d === '0' ? k : d + k
  parts[parts.length - 1] = (neg ? '-' : '') + d
  return parts.join(' ')
}

/** ลบ 1 ตัว: rtl=true ลบตัวที่พิมพ์ล่าสุด (ซึ่งอยู่ซ้ายสุดของช่องปัจจุบัน) */
export function deleteDigit(prev: string, rtl: boolean): string {
  if (!rtl) return prev.slice(0, -1)
  const parts = prev.split(' ')
  const last = parts[parts.length - 1] ?? ''
  if (last === '') return prev.slice(0, -1)
  const neg = last.startsWith('-')
  let d = neg ? last.slice(1) : last
  if (d.length === 0) {
    parts[parts.length - 1] = ''
  } else {
    d = d.includes('.') ? d.slice(0, -1) : d.slice(1)
    parts[parts.length - 1] = (neg ? '-' : '') + d
  }
  return parts.join(' ')
}

/** ตัดเลข 0 นำหน้า (เกิดได้ในโหมดพิมพ์จากขวา เช่น 5 แล้ว 0 -> "05") ก่อนส่งคำตอบ */
export function stripLeadingZeros(s: string): string {
  return s.replace(/(^|\s)(-?)0+(?=\d)/g, '$1$2')
}

/** ปุ่มสลับทิศทางการพิมพ์ตัวเลข วางมุมขวาบนของช่องคำตอบ (ช่องต้องเป็น relative) */
export function InputDirToggle({ rtl, onToggle }: { rtl: boolean; onToggle: () => void }) {
  return (
    <button
      type="button"
      onClick={onToggle}
      title="สลับทิศทางการพิมพ์ตัวเลข"
      className="absolute top-1 right-1 z-10 text-[10px] leading-tight font-black rounded-full px-2 py-0.5 bg-purple-50 border border-purple-200 text-purple-700 active:scale-95 cursor-pointer"
    >
      {rtl ? '← เติมจากขวา' : 'เติมจากซ้าย →'}
    </button>
  )
}

/** แสดง (x ± a)(x ± b) พร้อมไฮไลต์ช่องที่กำลังพิมพ์ + คำแนะนำขั้นต่อไป */
export function PolyAnswerBox({ input, compact = false, rtl = false }: { input: string; compact?: boolean; rtl?: boolean }) {
  const parts = input.split(' ')
  const active = parts.length >= 2 ? 1 : 0
  const step = polyStep(input)
  const hint = POLY_HINT[step]

  const slot = (i: 0 | 1) => {
    const raw = parts[i] ?? ''
    const neg = raw.startsWith('-')
    const digits = raw.replace('-', '')
    const isActive = active === i
    const started = i === 0 || parts.length >= 2
    return (
      <span className="relative inline-flex">
        <span className="absolute -top-2.5 left-1/2 -translate-x-1/2 text-[9px] font-black text-gray-400">{i === 0 ? '①' : '②'}</span>
        <span
          className={`inline-flex items-center justify-center gap-0.5 rounded-xl border-2 mx-0.5 transition-all duration-150 ${
            compact ? 'px-1.5 py-0.5 min-w-[2.6rem]' : 'px-2 py-0.5 min-w-[3.2rem]'
          } ${
            isActive
              ? 'border-purple-500 bg-white ring-4 ring-purple-200 scale-110 shadow'
              : started && digits
                ? `border-transparent ${neg ? 'bg-rose-100' : 'bg-emerald-100'}`
                : 'border-dashed border-gray-300 bg-gray-50'
          }`}
        >
          {started && <span className={`font-black ${neg ? 'text-rose-600' : 'text-emerald-600'}`}>{neg ? '−' : '+'}</span>}
          {isActive && rtl && <Caret />}
          <span className={neg ? 'text-rose-700' : 'text-gray-800'}>{digits}</span>
          {isActive ? !rtl && <Caret /> : !digits && <span className="text-gray-300">?</span>}
        </span>
      </span>
    )
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`font-black text-purple-800 tracking-wide flex items-center ${compact ? 'text-lg pt-2' : 'text-2xl pt-2.5'}`}>
        (x{slot(0)})(x{slot(1)})
      </div>
      <p className={`font-black inline-flex items-center gap-1 ${hint.tone} ${compact ? 'text-[10px]' : 'text-xs'}`}>
        {hint.point && <span aria-hidden="true" style={{ animation: 'mr-point .7s ease-in-out infinite' }}>👉</span>}
        {hint.text}
        {rtl && (step === 'a_empty' || step === 'b_empty') ? ' • ตัวเลขใหม่เข้าทางซ้าย' : ''}
      </p>
    </div>
  )
}

/* ───────────────────────── เศษส่วน / จำนวนคละ ───────────────────────── */

/**
 * คำตอบเศษส่วนเก็บเป็นข้อความ "จำนวนเต็ม|เศษ|ส่วน" (คั่นด้วย |) เช่น "2|1|3" = 2 1/3 · "|5|6" = 5/6 · "4" = 4
 * ปุ่ม "ถัดไป" เพิ่ม | เพื่อย้ายช่อง · ส่งขึ้นเซิร์ฟเวอร์เป็น "2 1/3" / "5/6" / "4" ผ่าน fracCompose()
 */
export function fracState(input: string, form?: string) {
  const raw = form === 'improper' && input === '' ? '|' : input
  const t = raw.split('|')
  return { raw, w: t[0] ?? '', n: t[1] ?? '', d: t[2] ?? '', count: t.length, active: Math.min(2, t.length - 1) as 0 | 1 | 2 }
}

export function fracDigit(input: string, k: string, form?: string): string {
  const base = form === 'improper' && input === '' ? '|' : input
  const t = base.split('|')
  const i = t.length - 1
  const cur = t[i]
  if (cur.length >= 3) return input
  t[i] = cur === '0' ? k : cur + k
  return t.join('|')
}

export function fracCanNext(input: string, form?: string): boolean {
  const { count, n } = fracState(input, form)
  if (count >= 3) return false
  if (count === 2 && n === '') return false
  return true
}

export function fracNext(input: string, form?: string): string {
  return fracCanNext(input, form) ? fracState(input, form).raw + '|' : input
}

export function fracDel(input: string, form?: string): string {
  if (form === 'improper' && input === '|') return ''
  const t = input.split('|')
  const i = t.length - 1
  if (t[i] !== '') {
    t[i] = t[i].slice(0, -1)
    return t.join('|')
  }
  if (t.length > 1) {
    t.pop()
    return t.join('|')
  }
  return ''
}

export function fracCompose(input: string, form?: string): string {
  const { w, n, d } = fracState(input, form)
  const norm = (s: string) => String(parseInt(s || '0', 10))
  if (n === '' && d === '') return w === '' ? '' : norm(w)
  return `${w !== '' ? norm(w) + ' ' : ''}${norm(n)}/${norm(d)}`
}

export function fracReady(input: string, form?: string): { ok: boolean; msg?: string } {
  const { w, n, d } = fracState(input, form)
  if (form === 'improper') {
    if (n === '') return { ok: false }
    if (d === '') return { ok: false, msg: 'ใส่ตัวส่วน (เลขล่าง) ด้วย' }
    if (parseInt(d, 10) === 0) return { ok: false, msg: 'ตัวส่วนเป็น 0 ไม่ได้' }
    return { ok: true }
  }
  if (n === '' && d === '') return { ok: w !== '' }
  if (n === '') return { ok: false, msg: 'ใส่ตัวเศษ (เลขบน) ด้วย' }
  if (d === '') return { ok: false, msg: 'ใส่ตัวส่วน (เลขล่าง) ด้วย' }
  if (parseInt(d, 10) === 0) return { ok: false, msg: 'ตัวส่วนเป็น 0 ไม่ได้' }
  return { ok: true }
}

/** ปุ่มไหนควรเต้นเรียกให้กดต่อ */
export function fracStep(input: string, form?: string): 'next' | 'send' | 'none' {
  const { w, n, d, active, count } = fracState(input, form)
  if (active === 2 && d !== '' && fracReady(input, form).ok) return 'send'
  if (active === 1 && n !== '') return 'next'
  if (active === 0 && w !== '' && count === 1 && form === 'mixed') return 'next'
  return 'none'
}

export function fracNextLabel(input: string, form?: string): string {
  const { w, active } = fracState(input, form)
  return active === 0 && w === '' ? 'ข้าม ▶' : 'ถัดไป ▶'
}

export function fracRule(form?: string): string {
  if (form === 'improper') return 'ตอบเป็นเศษเกิน (เศษส่วนอย่างต่ำ) เช่น 7/3'
  if (form === 'mixed') return 'ตอบเป็นจำนวนคละ ส่วนที่เป็นเศษส่วนต้องเป็นอย่างต่ำ เช่น 2 1/3'
  return 'ตอบเป็นเศษส่วนอย่างต่ำ ถ้ามากกว่า 1 ให้ตอบเป็นจำนวนคละ'
}

/** ช่องกรอกเศษส่วน/จำนวนคละ: [จำนวนเต็ม] [เศษ/ส่วน ซ้อนกัน] ช่องที่กำลังพิมพ์ไฮไลต์ + เคอร์เซอร์กะพริบ */
export function FractionAnswerBox({ input, form, compact = false }: { input: string; form?: string; compact?: boolean }) {
  const s = fracState(input, form)
  const ready = fracReady(input, form)
  const showWhole = form !== 'improper'

  const box = (val: string, isActive: boolean, minW: string) => (
    <span
      className={`inline-flex items-center justify-center rounded-xl border-2 font-black transition-all duration-150 ${minW} ${
        compact ? 'h-8 px-1.5 text-xl' : 'h-11 px-2 text-3xl'
      } ${
        isActive
          ? 'border-purple-500 bg-white ring-4 ring-purple-200 scale-105 shadow'
          : val
            ? 'border-transparent bg-emerald-100 text-gray-800'
            : 'border-dashed border-gray-300 bg-gray-50'
      }`}
    >
      <span className="text-gray-800">{val}</span>
      {isActive ? <Caret /> : !val && <span className="text-gray-300">?</span>}
    </span>
  )
  const label = (txt: string, extra = '') => (
    <span className={`font-black text-gray-400 whitespace-nowrap leading-none ${compact ? 'text-[8px]' : 'text-[10px]'} ${extra}`}>{txt}</span>
  )

  let hint = ''
  let tone = 'text-purple-700'
  let point = false
  if (s.active === 0) hint = 'จำนวนเต็ม (ถ้ามี) • ไม่มี? กด “ข้าม”'
  else if (s.active === 1) {
    hint = s.n === '' ? 'ตัวเศษ (เลขบน)' : 'กด “ถัดไป” ไปตัวส่วน'
    point = s.n !== ''
    tone = s.n === '' ? 'text-purple-700' : 'text-indigo-700'
  } else {
    hint = s.d === '' ? 'ตัวส่วน (เลขล่าง)' : ready.ok ? 'พร้อมแล้ว! กด “ส่งคำตอบ”' : ready.msg || ''
    point = s.d !== '' && ready.ok
    tone = s.d !== '' && ready.ok ? 'text-emerald-700' : s.d !== '' ? 'text-rose-600' : 'text-purple-700'
  }
  if (s.active === 0 && s.w !== '') {
    hint = form === 'mixed' ? 'กด “ถัดไป” ไปตัวเศษ' : 'ตอบเป็นจำนวนเต็ม กด “ส่ง” ได้เลย หรือกด “ถัดไป” เพื่อใส่เศษส่วน'
    tone = 'text-indigo-700'
  }

  return (
    <div className="flex flex-col items-center gap-1.5">
      <div className={`flex items-center ${compact ? 'gap-2 pt-3' : 'gap-3 pt-4'}`}>
        {showWhole && (
          <div className="flex flex-col items-center gap-0.5">
            {label('จำนวนเต็ม')}
            {box(s.w, s.active === 0, compact ? 'min-w-[2.2rem]' : 'min-w-[3rem]')}
          </div>
        )}
        <div className="flex flex-col items-center gap-0.5">
          {label('เศษ')}
          {box(s.n, s.active === 1, compact ? 'min-w-[2.6rem]' : 'min-w-[3.4rem]')}
          <span className={`block w-full rounded bg-gray-700 ${compact ? 'h-[3px]' : 'h-1'}`} />
          {box(s.d, s.active === 2, compact ? 'min-w-[2.6rem]' : 'min-w-[3.4rem]')}
          {label('ส่วน')}
        </div>
      </div>
      <p className={`font-black inline-flex items-center gap-1 ${tone} ${compact ? 'text-[10px]' : 'text-xs'}`}>
        {point && <span aria-hidden="true" style={{ animation: 'mr-point .7s ease-in-out infinite' }}>👉</span>}
        {hint}
      </p>
    </div>
  )
}

function FracGlyph({ w, n, d }: { w?: string; n: string; d: string }) {
  return (
    <span className="inline-flex items-center align-middle mx-1 gap-1">
      {w && <span>{w}</span>}
      <span className="inline-flex flex-col items-center leading-none">
        <span className="px-0.5 pb-0.5">{n}</span>
        <span className="self-stretch rounded border-t-[3px] border-current" />
        <span className="px-0.5 pt-0.5">{d}</span>
      </span>
    </span>
  )
}

/** แสดงเศษส่วนในข้อความเป็นแบบซ้อน (เศษบนส่วนล่าง) และจำนวนคละเป็นเลขเต็ม + เศษส่วน เช่น "2 1/3 + 1/2" */
export function MathText({ text, className = '' }: { text: string; className?: string }) {
  const parts: ReactNode[] = []
  const re = /(?:(\d+) )?(\d+|\?)\/(\d+|\?)/g
  let last = 0
  let i = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index))
    parts.push(<FracGlyph key={i++} w={m[1]} n={m[2]} d={m[3]} />)
    last = m.index + m[0].length
  }
  if (last < text.length) parts.push(text.slice(last))
  return <span className={className}>{parts}</span>
}

/* ───────────────────────── Result helpers ───────────────────────── */

export function ResultConfetti({ active = true, count = 40 }: { active?: boolean; count?: number }) {
  const pieces = useMemo(
    () =>
      Array.from({ length: count }, (_, i) => ({
        left: Math.random() * 100,
        delay: Math.random() * 1.4,
        dur: 2.6 + Math.random() * 2.2,
        dx: (Math.random() - 0.5) * 160,
        rot: 360 + Math.random() * 720,
        size: 7 + Math.random() * 7,
        color: CONF[i % CONF.length],
        round: Math.random() < 0.3,
      })),
    [count]
  )
  if (!active) return null
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden z-[60]" aria-hidden="true">
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 block"
          style={
            {
              left: `${p.left}%`,
              width: p.size,
              height: p.size * (p.round ? 1 : 0.55),
              background: p.color,
              borderRadius: p.round ? '50%' : 2,
              animation: `mr-fall ${p.dur}s linear ${p.delay}s 2 both`,
              '--dx': `${p.dx}px`,
              '--rot': `${p.rot}deg`,
            } as CSSProperties
          }
        />
      ))}
    </div>
  )
}

export function CountUp({ to, ms = 900, className }: { to: number; ms?: number; className?: string }) {
  const [v, setV] = useState(0)
  useEffect(() => {
    const target = Number(to) || 0
    if (target <= 0) {
      setV(target)
      return
    }
    let raf = 0
    const t0 = performance.now()
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / ms)
      setV(Math.round(target * (1 - Math.pow(1 - p, 3))))
      if (p < 1) raf = requestAnimationFrame(step)
    }
    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [to, ms])
  return <span className={className}>{v}</span>
}

/* ───────────────────────── RaceTrack ───────────────────────── */

export type Racer = {
  id: string
  user: any
  name: string
  isMe?: boolean
  /** 0..1 ตำแหน่งบนลู่ (1 = ถึงตัวปีศาจ) */
  target: number
  badge?: string
  done?: boolean
}

export type TrackCue =
  | { type: 'correct'; id?: string; crit?: boolean; damage?: number }
  | { type: 'wrong'; id?: string }
  | { type: 'win'; id?: string }
  | { type: 'lose' }

export type RaceHandle = {
  cue: (c: TrackCue) => void
  say: (text: string, tone?: 'good' | 'bad' | 'info', ms?: number) => void
}

type RaceTrackProps = {
  variant: 'solo' | 'versus' | 'coop'
  racers: Racer[]
  monsterEmoji: string
  monsterName?: string
  hp?: { left: number; max: number }
  combo?: number
  /** 0..1 ความกดดันจากเวลาที่เหลือน้อย */
  danger?: number
  /** โหมด FEVER: ฉากสีรุ้ง ออร่า ฉากเลื่อนเร็วขึ้น (เป็นเอฟเฟกต์ภาพล้วน ไม่กระทบคะแนน) */
  fever?: boolean
  onSfx?: (n: SfxName) => void
  children?: ReactNode
}

const AV_H = 96
const AV_W = 64

type Geo = { H: number; groundH: number; laneBase: number; step: number; S: number; mSize: number; mW: number }

function geometry(variant: 'solo' | 'versus' | 'coop', n: number, W: number): Geo {
  if (variant === 'solo') {
    const small = W < 420
    return { H: 216, groundH: 70, laneBase: 14, step: 0, S: 1.05, mSize: small ? 64 : 78, mW: small ? 92 : 108 }
  }
  const nn = Math.max(1, n)
  const S = nn <= 2 ? 0.62 : nn <= 4 ? 0.54 : 0.46
  const step = nn <= 1 ? 0 : Math.min(22, Math.floor(64 / (nn - 1)))
  const laneBase = 8
  const groundH = laneBase + (nn - 1) * step + 18
  const needed = laneBase + (nn - 1) * step + AV_H * S + 20
  const H = Math.round(Math.max(needed + 14, groundH + 66))
  return { H, groundH, laneBase, step, S, mSize: 50, mW: 70 }
}

const LAYERS = [
  { id: 'cloud', f: 0.05, gap: 170, size: 34, op: 0.9, pat: ['☁️', '', '☁️', '', '', '☁️', '', ''], top: 8 },
  { id: 'hill', f: 0.16, gap: 150, size: 60, op: 0.55, pat: ['⛰️', '', '🏔️', '', '⛰️', ''], bottomOff: -10 },
  { id: 'tree', f: 0.5, gap: 76, size: 34, op: 1, pat: ['🌳', '', '🌲', '🌳', '', '🌴', '', '🌲', '🌳', ''], bottomOff: -6 },
  { id: 'deco', f: 1, gap: 110, size: 14, op: 0.9, pat: ['', '🌼', '', '', '🪨', '', '🌿', '', ''], bottom: 2 },
] as const

const ScrollLayer = memo(function ScrollLayer({
  pat, gap, size, reps, op, top, bottom, z, setEl,
}: {
  pat: readonly string[]
  gap: number
  size: number
  reps: number
  op: number
  top?: number
  bottom?: number
  z: number
  setEl: (el: HTMLDivElement | null) => void
}) {
  const items: string[] = []
  for (let r = 0; r < reps; r++) items.push(...pat)
  return (
    <div
      ref={setEl}
      className="absolute left-0 flex will-change-transform pointer-events-none"
      style={{ top, bottom, opacity: op, zIndex: z }}
    >
      {items.map((c, i) => (
        <span key={i} className="shrink-0 text-center leading-none" style={{ width: gap, fontSize: size }}>
          {c}
        </span>
      ))}
    </div>
  )
})

type RunnerViewProps = {
  id: string
  user: any
  name: string
  isMe?: boolean
  badge?: string
  done?: boolean
  lane: number
  bottom: number
  S: number
  showName: boolean
  reg: (id: string, pos: HTMLDivElement | null, av: HTMLDivElement | null) => void
}

const RunnerView = memo(function RunnerView(p: RunnerViewProps) {
  const posEl = useRef<HTMLDivElement | null>(null)
  const avEl = useRef<HTMLDivElement | null>(null)
  useEffect(() => {
    p.reg(p.id, posEl.current, avEl.current)
    return () => p.reg(p.id, null, null)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.id])
  const dly = `-${(hash(p.id) % 380) / 1000}s`
  return (
    <div
      ref={posEl}
      className="absolute left-0 will-change-transform pointer-events-none select-none"
      style={{ bottom: p.bottom, zIndex: 20 - p.lane, opacity: 0 }}
    >
      {p.showName && (
        <div
          className="absolute left-1/2 whitespace-nowrap flex items-center gap-0.5"
          style={{ bottom: AV_H * p.S + 3, transform: 'translateX(-50%)' }}
        >
          {p.badge && <span className="text-[11px] leading-none">{p.badge}</span>}
          <span
            className={`text-[8px] font-black px-1 rounded-full leading-tight max-w-[58px] truncate ${
              p.isMe ? 'bg-purple-600 text-white shadow' : 'bg-white/90 text-gray-700 border border-gray-200/70'
            }`}
          >
            {p.isMe ? '★ คุณ' : p.name}
          </span>
          {p.done && <span className="text-[9px] leading-none">✅</span>}
        </div>
      )}
      <div
        className="absolute left-1/2 -translate-x-1/2 rounded-full bg-black/25"
        style={{ width: AV_W * p.S * 0.8, height: 5 * p.S + 2, bottom: -2 }}
      />
      <div style={{ transform: `scale(calc(var(--k, 1) * ${p.S}))`, transformOrigin: '50% 100%' }}>
        <div
          ref={avEl}
          data-fx="run"
          className="mr-run [&>div]:!bg-transparent [&>div]:!border-0 [&>div]:!shadow-none [&>div]:!ring-0 overflow-visible"
          style={{ '--dly': dly } as CSSProperties}
        >
          {p.user ? <AvatarDisplay user={p.user} size="md" view="full" /> : <span className="block text-5xl leading-none">🏃</span>}
        </div>
      </div>
    </div>
  )
})

type RS = { x: number; v: number; boost: number; push: number; level: number; dust: number; settled: boolean }
type Fin = { kind: 'win' | 'lose'; winnerId: string; t: number; hit: boolean; confetti: number; fw: number }

export const RaceTrack = forwardRef<RaceHandle, RaceTrackProps>(function RaceTrack(props, ref) {
  const { variant, racers, monsterEmoji, monsterName, hp, combo = 0, danger = 0, fever = false, children } = props
  const propsRef = useRef(props)
  propsRef.current = props

  const stageRef = useRef<HTMLDivElement>(null)
  const worldRef = useRef<HTMLDivElement>(null)
  const cvRef = useRef<HTMLCanvasElement>(null)
  const texRef = useRef<HTMLDivElement>(null)
  const layerEls = useRef<(HTMLDivElement | null)[]>([])
  const lineEls = useRef<(HTMLDivElement | null)[]>([])

  const [W, setW] = useState(360)
  const [mfx, setMfx] = useState<{ k: string; key: number; lunge?: number }>({ k: 'idle', key: 0 })
  const [pops, setPops] = useState<{ id: number; text: string; crit: boolean }[]>([])
  const [ribbon, setRibbon] = useState<{ id: number; text: string; tone: string } | null>(null)
  const [flash, setFlash] = useState<{ key: number; color: string } | null>(null)
  const [lost, setLost] = useState(false)
  const [shown, setShown] = useState(hp)

  const P = useMemo(() => new Particles(), [])
  const G = useMemo(
    () => ({
      W: 360, H: 216, dpr: 1, k: 1, avW: AV_W, avH: AV_H, measured: false, frames: 0,
      scroll: 0, camV: 80, shake: 0, shaking: false, stun: 0, pending: 0, popId: 0, rid: 0,
      rs: {} as Record<string, RS>,
      pos: {} as Record<string, HTMLDivElement | null>,
      av: {} as Record<string, HTMLDivElement | null>,
      fxT: {} as Record<string, any>,
      lanes: {} as Record<string, number>,
      fin: null as Fin | null,
      reduced: false,
      rt: 0 as any,
      hitStop: 0, slow: 0, zoom: 1, zoomTarget: 1, frozen: false, feverT: 0,
      ctx: null as CanvasRenderingContext2D | null,
    }),
    []
  )

  const geo = geometry(variant, Math.max(1, racers.length), W)
  const geoRef = useRef(geo)
  geoRef.current = geo

  const ordered = [...racers].sort((a, b) => Number(!!b.isMe) - Number(!!a.isMe))
  ordered.forEach((r, i) => {
    G.lanes[r.id] = i
  })

  const regRunner = useCallback(
    (id: string, pos: HTMLDivElement | null, av: HTMLDivElement | null) => {
      if (pos) {
        G.pos[id] = pos
        G.av[id] = av
      } else {
        delete G.pos[id]
        delete G.av[id]
        delete G.rs[id]
      }
    },
    [G]
  )
  const setLayerEl = useMemo(
    () => LAYERS.map((_, i) => (el: HTMLDivElement | null) => { layerEls.current[i] = el }),
    []
  )

  /* ── helper effects (ใช้ ref ล้วน จึงปลอดภัยแม้ถูก capture ครั้งแรก) ── */

  const monsterPos = () => {
    const g = geoRef.current
    return { x: G.W - g.mW / 2 - 2, y: G.H - g.groundH * 0.28 - g.mSize * 0.5 }
  }
  const chest = (id: string) => {
    const g = geoRef.current
    const st = G.rs[id]
    if (!st) return null
    const lane = G.lanes[id] ?? 0
    const vw = G.avW * G.k * g.S
    const fy = G.H - g.laneBase - lane * g.step - 2
    return { x: st.x + G.avW / 2 + vw * 0.2, y: fy - AV_H * g.S * 0.55, fx: st.x + G.avW / 2, fy, head: fy - AV_H * g.S }
  }
  const fxSet = (id: string, fx: string, ms = 0) => {
    const el = G.av[id]
    if (!el) return
    el.dataset.fx = 'run'
    void el.offsetWidth
    el.dataset.fx = fx
    clearTimeout(G.fxT[id])
    if (ms) {
      G.fxT[id] = setTimeout(() => {
        const e = G.av[id]
        if (e) e.dataset.fx = G.rs[id]?.settled ? 'idle' : 'run'
      }, ms)
    }
  }
  const pop = (text: string, crit: boolean) => {
    const id = ++G.popId
    setPops((p) => [...p.slice(-3), { id, text, crit }])
    setTimeout(() => setPops((p) => p.filter((x) => x.id !== id)), 950)
  }
  const say = (text: string, tone: 'good' | 'bad' | 'info' = 'info', ms = 1500) => {
    const id = ++G.rid
    setRibbon({ id, text, tone })
    clearTimeout(G.rt)
    G.rt = setTimeout(() => setRibbon((r) => (r && r.id === id ? null : r)), ms)
  }
  const impact = (crit?: boolean, damage?: number) => {
    const pr = propsRef.current
    const m = monsterPos()
    sparkBurst(P, m.x, m.y, crit ? 24 : 14, !!crit)
    setMfx((p) => (p.k === 'ko' || p.k === 'lunge' ? p : { k: 'hurt', key: p.key + 1 }))
    setTimeout(() => setMfx((p) => (p.k === 'hurt' || p.k === 'taunt' ? { ...p, k: 'idle' } : p)), 520)
    if (!G.reduced) G.shake = Math.max(G.shake, crit ? 1 : 0.4)
    // hit-stop: ภาพค้างแวบเดียวให้รู้สึกว่าตีหนัก + กล้องกระแทกเข้า
    G.hitStop = Math.max(G.hitStop, crit ? 0.09 : 0.05)
    if (!G.reduced) G.zoom = Math.max(G.zoom, crit ? 1.06 : 1.03)
    pop(damage != null && damage > 0 ? `-${damage}` : '💥', !!crit)
    pr.onSfx?.(crit ? 'crit' : 'hit')
    if (pr.hp) setShown(pr.hp)
  }
  const hitFinale = (fin: Fin) => {
    const pr = propsRef.current
    const m = monsterPos()
    sparkBurst(P, m.x, m.y, 40, true)
    for (let i = 0; i < 3; i++) {
      P.add({ x: m.x, y: m.y, kind: 'ring', size: 10 + i * 6, grow: 260 + i * 80, max: 0.5 + i * 0.1, color: ['#fde047', '#fb923c', '#ffffff'][i] })
    }
    for (let i = 0; i < 7; i++) {
      P.add({
        x: m.x + rnd(-14, 14), y: m.y + rnd(-14, 14), vx: rnd(-260, 260), vy: rnd(-380, -100), g: 420,
        kind: 'emoji', ch: pick(['⭐', '✨', '💥', '🪙']), size: rnd(16, 26), max: rnd(0.8, 1.3), vr: rnd(-8, 8),
      })
    }
    if (!G.reduced) G.shake = 1.4
    // ตีครั้งสุดท้าย: ค้างภาพ -> สโลว์โมชั่น -> ซูมกล้องเข้าหาปีศาจ
    G.hitStop = 0.16
    G.slow = 0.9
    if (!G.reduced) {
      G.zoomTarget = 1.16
      setTimeout(() => {
        G.zoomTarget = 1
      }, 1600)
    }
    setMfx((p) => ({ k: 'ko', key: p.key + 1 }))
    setFlash((f) => ({ key: (f?.key || 0) + 1, color: 'rgba(255,255,255,.8)' }))
    pr.onSfx?.('ko')
    fxSet(fin.winnerId, 'attack', 420)
    setTimeout(() => {
      propsRef.current.racers.forEach((r) => {
        if (propsRef.current.variant !== 'versus' || r.id === fin.winnerId) fxSet(r.id, 'cheer')
      })
      fin.confetti = 2.4
    }, 450)
  }

  const cue = (c: TrackCue) => {
    const pr = propsRef.current
    const g = geoRef.current
    const me = pr.racers.find((r) => r.isMe)?.id ?? pr.racers[0]?.id
    const id: string | undefined = (c as any).id || me
    if (c.type === 'correct') {
      const st = id ? G.rs[id] : undefined
      if (!id || !st) return
      st.boost = Math.max(st.boost, c.crit ? 1.4 : 1)
      const ch = chest(id)
      if (!ch) return
      P.add({ x: ch.fx, y: ch.fy, kind: 'ring', size: 6, grow: 120, max: 0.35, color: 'rgba(255,255,255,.9)' })
      if (id === me) pr.onSfx?.('whoosh')
      if (pr.variant !== 'versus') {
        G.pending++
        P.add({
          x: ch.x, y: ch.y, kind: 'emoji', ch: c.crit ? '💥' : '⚡', size: c.crit ? 34 : 26,
          to: monsterPos(), speed: 1300, trail: true, color: c.crit ? '#fb923c' : '#fde047', max: 5,
          onEnd: () => {
            G.pending = Math.max(0, G.pending - 1)
            impact(c.crit, c.damage)
          },
        })
      }
    } else if (c.type === 'wrong') {
      const st = id ? G.rs[id] : undefined
      if (!id || !st) return
      const span = Math.max(40, G.W - g.mW - G.avW)
      st.push = Math.max(st.push, span * 0.06)
      st.v = Math.min(st.v, -120)
      st.boost = 0
      fxSet(id, 'stumble', 520)
      const ch = chest(id)
      if (ch) {
        for (let i = 0; i < 3; i++) {
          P.add({ x: ch.x + rnd(-10, 10), y: ch.head + 6, vx: rnd(-50, 50), vy: rnd(-90, -40), kind: 'emoji', ch: '💫', size: 16 * Math.max(0.8, g.S), max: 0.9, vr: rnd(-4, 4) })
        }
        for (let i = 0; i < 6; i++) {
          P.add({ x: ch.fx, y: ch.fy, vx: rnd(-120, 40), vy: rnd(-80, -10), g: 80, kind: 'dot', color: 'rgba(254,215,170,.8)', size: rnd(2, 4), max: 0.5 })
        }
      }
      if (id === me) {
        G.stun = 0.7
        if (pr.variant !== 'versus') {
          const m = monsterPos()
          setMfx((p) => (p.k === 'ko' || p.k === 'lunge' ? p : { k: 'taunt', key: p.key + 1 }))
          setTimeout(() => setMfx((p) => (p.k === 'taunt' ? { ...p, k: 'idle' } : p)), 600)
          P.add({ x: m.x - 8, y: m.y - g.mSize * 0.6, vy: -40, kind: 'emoji', ch: '💢', size: 26, max: 0.9 })
        }
        if (!G.reduced) G.shake = Math.max(G.shake, 0.35)
        setFlash((f) => ({ key: (f?.key || 0) + 1, color: 'rgba(239,68,68,.45)' }))
      }
    } else if (c.type === 'win') {
      if (!id) return
      G.fin = { kind: 'win', winnerId: id, t: 0, hit: false, confetti: 0, fw: 0 }
    } else if (c.type === 'lose') {
      const m = monsterPos()
      const meSt = me ? G.rs[me] : undefined
      const vw = G.avW * G.k * g.S
      const reach = meSt ? m.x - (meSt.x + G.avW / 2 + vw / 2) : 100
      G.fin = { kind: 'lose', winnerId: me || '', t: 0, hit: true, confetti: 0, fw: 0 }
      setLost(true)
      setMfx((p) => ({ k: 'lunge', key: p.key + 1, lunge: -Math.max(40, reach * 0.85) }))
      setTimeout(() => {
        const cur = propsRef.current
        cur.racers.forEach((r) => {
          const st = G.rs[r.id]
          if (st) {
            st.push = 55
            st.v = -650
          }
          fxSet(r.id, 'knocked')
          const ch = chest(r.id)
          if (ch) sparkBurst(P, ch.x, ch.y, 10, false)
        })
        if (!G.reduced) G.shake = 1.3
        setFlash((f) => ({ key: (f?.key || 0) + 1, color: 'rgba(239,68,68,.55)' }))
        cur.onSfx?.('hit')
        setTimeout(() => propsRef.current.onSfx?.('lose'), 350)
      }, 300)
    }
  }

  useImperativeHandle(ref, () => ({ cue, say }), []) // eslint-disable-line react-hooks/exhaustive-deps

  /* ── HP bar หน่วงให้ตรงกับจังหวะที่กระสุนถึงปีศาจ ── */
  useEffect(() => {
    if (G.pending === 0 && hp) setShown(hp)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hp?.left, hp?.max])

  /* ── resize + canvas ── */
  useEffect(() => {
    const el = stageRef.current
    const cv = cvRef.current
    if (!el || !cv) return
    G.reduced = typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
    const ro = new ResizeObserver(() => {
      const w = el.clientWidth
      const h = el.clientHeight
      const dpr = Math.min(2, window.devicePixelRatio || 1)
      cv.width = Math.max(1, Math.floor(w * dpr))
      cv.height = Math.max(1, Math.floor(h * dpr))
      G.dpr = dpr
      G.W = w
      G.H = h
      G.ctx = cv.getContext('2d')
      setW(w)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [G])

  /* ── main loop ── */
  useEffect(() => {
    let raf = 0
    let last = performance.now()

    const loop = (ts: number) => {
      raf = requestAnimationFrame(loop)
      const rdt = Math.min(0.05, Math.max(0.001, (ts - last) / 1000))
      let dt = rdt
      if (G.hitStop > 0) {
        G.hitStop -= rdt
        dt = 0
      } else if (G.slow > 0) {
        G.slow -= rdt
        dt = rdt * 0.35
      }
      const frozen = G.hitStop > 0
      if (frozen !== G.frozen) {
        G.frozen = frozen
        stageRef.current?.classList.toggle('mr-freeze', frozen)
      }
      last = ts
      const pr = propsRef.current
      const g = geoRef.current
      const { W: w, H: h } = G
      G.frames++

      // วัดขนาดอวตารจริง แล้วปรับสเกลให้ความสูงเท่ากันทุกเครื่อง
      if (!G.measured || (G.frames < 240 && G.frames % 20 === 0)) {
        const any = Object.values(G.av).find(Boolean)
        if (any && any.offsetWidth > 8 && any.offsetHeight > 8 && Math.abs(any.offsetHeight - G.avH) > 1.5) {
          G.avW = any.offsetWidth
          G.avH = any.offsetHeight
          G.k = clamp(AV_H / G.avH, 0.5, 1.8)
          G.measured = true
          stageRef.current?.style.setProperty('--k', String(G.k))
        } else if (any && any.offsetHeight > 8) {
          G.measured = true
        }
      }

      const vw = G.avW * G.k * g.S
      const xMin = 4 - (G.avW - vw) / 2
      const xMax = w - g.mW + 4 - G.avW / 2 - vw / 2
      const span = Math.max(20, xMax - xMin)
      const fin = G.fin
      const meId = pr.racers.find((r) => r.isMe)?.id ?? pr.racers[0]?.id
      let camTarget = 70 + Math.min(pr.combo || 0, 10) * 9

      pr.racers.forEach((r) => {
        const el = G.pos[r.id]
        if (!el) return
        const av = G.av[r.id]
        const lane = G.lanes[r.id] ?? 0
        const t = clamp(r.target, 0, 1)
        let st = G.rs[r.id]
        if (!st) st = G.rs[r.id] = { x: xMin + t * span, v: 0, boost: 0, push: 0, level: -1, dust: 0, settled: false }

        let tgt = xMin + t * span
        if (fin?.kind === 'win' && t >= 0.999) tgt += 14 * g.S
        tgt -= st.push
        if (fin?.kind !== 'lose') st.push *= Math.exp(-dt * 1.8)

        // เร่ง → ชะลอ: ความเร็วปรับตามระยะที่เหลือ แต่เร่งได้จำกัด
        const desired = clamp((tgt - st.x) * 4.4, -560, 560)
        st.v += clamp(desired - st.v, -1500 * dt, 1500 * dt)
        st.x += st.v * dt
        st.boost = Math.max(0, st.boost - dt * 1.15)

        el.style.transform = `translate3d(${st.x.toFixed(1)}px,0,0)`
        el.style.opacity = '1'

        const isMeLike = r.id === meId
        const spd = 60 + Math.max(0, st.v) + st.boost * 260 + (isMeLike ? (pr.combo || 0) * 9 : 0)
        if (isMeLike) camTarget += Math.max(0, st.v) * 1.5 + st.boost * 300

        if (av) {
          if (av.dataset.fx === 'run') {
            const lvl = spd > 330 ? 2 : spd > 170 ? 1 : 0
            if (lvl !== st.level) {
              av.style.setProperty('--stride', ['.42s', '.31s', '.23s'][lvl])
              st.level = lvl
            }
          }
          if (fin && !st.settled && Math.abs(tgt - st.x) < 4 && Math.abs(st.v) < 40) {
            st.settled = true
            if (av.dataset.fx === 'run') av.dataset.fx = 'idle'
          }
        }

        const fy = h - g.laneBase - lane * g.step - 2
        const cx = st.x + G.avW / 2
        const running = av?.dataset.fx === 'run'

        if (running && spd > 110 && (isMeLike || pr.racers.length <= 4)) {
          st.dust += (dt * spd) / 45
          while (st.dust >= 1) {
            st.dust -= 1
            P.add({
              x: cx - vw * 0.25, y: fy, vx: -spd * 0.3 - rnd(0, 50), vy: rnd(-45, -8), g: 30,
              max: rnd(0.35, 0.65), size: rnd(2, 4.2) * Math.max(0.7, g.S), grow: 4, drag: 1.5, kind: 'dot',
              color: Math.random() < 0.5 ? 'rgba(255,255,255,.7)' : 'rgba(254,215,170,.75)',
            })
          }
        }
        // เปลวไฟเมื่อคอมโบสูง
        if (isMeLike && running && (pr.combo || 0) >= 3 && Math.random() < 0.7) {
          const big = (pr.combo || 0) >= 6
          P.add({
            x: cx - vw * 0.45, y: fy - rnd(8, AV_H * g.S * 0.7), vx: -rnd(60, 140), vy: rnd(-70, -10),
            max: 0.4, size: rnd(3, big ? 7 : 5) * Math.max(0.8, g.S), grow: -8, kind: 'dot',
            color: pr.fever ? pick(RAINBOW) : pick(['#fb923c', '#f97316', '#fde047', '#ef4444']),
          })
        }
        // FEVER: ออร่าหลากสี ดาวระยิบรอบตัว
        if (isMeLike && pr.fever && running && !G.reduced) {
          if (Math.random() < 0.55) {
            P.add({ x: cx + rnd(-vw * 0.45, vw * 0.45), y: fy - rnd(0, AV_H * g.S), vx: rnd(-25, 25), vy: -rnd(40, 120), kind: 'star', size: rnd(4, 8), color: pick(RAINBOW), max: 0.6, vr: rnd(-5, 5) })
          }
          G.feverT += dt
          if (G.feverT > 0.45) {
            G.feverT = 0
            P.add({ x: cx, y: fy - AV_H * g.S * 0.4, kind: 'ring', size: 10, grow: 150 * g.S, max: 0.5, color: pick(RAINBOW) })
          }
        }
        // เส้นความเร็ว
        if (isMeLike && !G.reduced && (st.boost > 0.3 || pr.fever) && Math.random() < (st.boost > 0.3 ? 0.8 : 0.3)) {
          P.add({
            x: w + 10, y: rnd(10, h - g.groundH - 6), vx: -rnd(900, 1500), kind: 'line', size: 1.6,
            len: rnd(50, 140), max: 0.3, color: pr.fever ? pick(RAINBOW) : 'rgba(255,255,255,.8)',
          })
        }
      })

      // กล้อง/ฉากเลื่อนตามความเร็วนักวิ่ง
      if (G.stun > 0) {
        G.stun -= dt
        camTarget *= 0.15
      }
      if (pr.fever) camTarget *= 1.35
      if (fin?.kind === 'lose' || (fin?.kind === 'win' && fin.hit)) camTarget = 0
      G.camV += (camTarget - G.camV) * (1 - Math.exp(-dt * 5))
      G.scroll += G.camV * dt

      LAYERS.forEach((L, i) => {
        const el = layerEls.current[i]
        if (!el) return
        const period = L.pat.length * L.gap
        el.style.transform = `translate3d(${-((G.scroll * L.f) % period)}px,0,0)`
      })
      if (texRef.current) texRef.current.style.backgroundPositionX = `${-(G.scroll % 72)}px`
      lineEls.current.forEach((el) => {
        if (el) el.style.backgroundPositionX = `${-(G.scroll % 64)}px`
      })

      // ฉากจบเกม
      if (fin) {
        fin.t += dt
        if (fin.kind === 'win') {
          const wst = G.rs[fin.winnerId]
          if (!fin.hit && fin.t > 0.25 && (fin.t > 2 || (wst && wst.x >= xMax - 6))) {
            fin.hit = true
            hitFinale(fin)
          }
          if (fin.hit && fin.confetti > 0 && !G.reduced) {
            fin.confetti -= dt
            for (let i = 0; i < 3; i++) {
              P.add({
                x: rnd(0, w), y: -8, vx: rnd(-60, 60), vy: rnd(120, 260), g: 90, kind: 'rect', size: rnd(6, 11),
                rot: rnd(0, 6), vr: rnd(-9, 9), max: rnd(1.6, 2.6), color: pick(CONF),
              })
            }
            fin.fw -= dt
            if (fin.fw <= 0) {
              fin.fw = rnd(0.25, 0.5)
              const fx = rnd(w * 0.15, w * 0.85)
              const fyy = rnd(h * 0.12, h * 0.5)
              const col = pick(CONF)
              for (let i = 0; i < 18; i++) {
                const a = (i / 18) * Math.PI * 2
                P.add({ x: fx, y: fyy, vx: Math.cos(a) * 170, vy: Math.sin(a) * 170, g: 160, max: 0.8, size: 3.2, kind: 'dot', color: col, grow: -2, drag: 1.2 })
              }
              P.add({ x: fx, y: fyy, kind: 'star', size: 12, color: '#fde047', max: 0.6, vr: 3 })
            }
          }
        }
      }

      // สั่นหน้าจอ
      const world = worldRef.current
      if (world) {
        G.zoom += (G.zoomTarget - G.zoom) * (1 - Math.exp(-rdt * 7))
        const sh = G.shake > 0.01
        if (sh || Math.abs(G.zoom - 1) > 0.002) {
          const a = sh ? G.shake * 5 : 0
          const z = G.zoom * (sh ? 1.03 : 1)
          world.style.transform = `translate(${rnd(-a, a).toFixed(1)}px,${rnd(-a, a).toFixed(1)}px) scale(${z.toFixed(3)})`
          if (sh) G.shake = Math.max(0, G.shake - dt * 3)
          G.shaking = true
        } else if (G.shaking) {
          world.style.transform = ''
          G.shaking = false
        }
      }

      // วาดอนุภาค
      const ctx = G.ctx
      if (ctx) {
        ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0)
        ctx.clearRect(0, 0, w, h)
        P.update(dt)
        P.draw(ctx)
      }
    }

    raf = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(raf)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ───── render ───── */

  const closeness = racers.reduce((m, r) => Math.max(m, r.target), 0)
  const hpPct = shown && shown.max > 0 ? clamp((shown.left / shown.max) * 100, 0, 100) : 0
  const realHpPct = hp && hp.max > 0 ? (hp.left / hp.max) * 100 : 100
  const rage = (hp ? realHpPct <= 30 && realHpPct > 0 : false) || danger > 0.75
  const vig = lost ? 0.9 : danger * 0.75
  const finishLeft = W - geo.mW + 4 - 5
  const lineCount = variant === 'solo' ? 1 : racers.length
  const showName = variant !== 'solo'

  return (
    <div
      ref={stageRef}
      className="relative overflow-hidden rounded-3xl border-2 border-white shadow-lg select-none"
      style={{ height: geo.H, background: 'linear-gradient(180deg,#7dd3fc 0%,#bae6fd 45%,#e0f2fe 72%)' }}
    >
      <RaceStyles />
      <div ref={worldRef} className="absolute inset-0 will-change-transform" style={{ transformOrigin: '88% 65%' }}>
        <div className="absolute pointer-events-none" style={{ top: 6, left: '10%', fontSize: 30, opacity: 0.9, zIndex: 0 }}>☀️</div>
        <div className="absolute left-0 right-0 pointer-events-none" style={{ bottom: geo.groundH - 2, height: 18, background: 'linear-gradient(#86efac,#4ade80)', opacity: 0.7, zIndex: 1 }} />

        {LAYERS.map((L, i) => {
          const period = L.pat.length * L.gap
          const reps = Math.ceil(W / period) + 1
          const top = 'top' in L ? L.top : undefined
          const bottom = 'bottom' in L ? L.bottom : 'bottomOff' in L ? geo.groundH + L.bottomOff : undefined
          return (
            <ScrollLayer
              key={L.id}
              pat={L.pat}
              gap={L.gap}
              size={L.size}
              reps={reps}
              op={L.op}
              top={top}
              bottom={bottom}
              z={2 + i}
              setEl={setLayerEl[i]}
            />
          )
        })}

        {/* พื้นลู่วิ่ง */}
        <div
          className="absolute left-0 right-0 bottom-0 pointer-events-none"
          style={{ height: geo.groundH, zIndex: 8, background: 'linear-gradient(180deg,#4ade80 0,#22c55e 6px,#e07a5f 6px,#c8553d 100%)' }}
        >
          <div
            ref={texRef}
            className="absolute inset-x-0 bottom-0"
            style={{ top: 6, backgroundImage: 'repeating-linear-gradient(90deg,rgba(0,0,0,.06) 0 18px,transparent 18px 36px)', backgroundSize: '72px 100%' }}
          />
        </div>
        {Array.from({ length: lineCount }).map((_, i) => (
          <div
            key={i}
            ref={(el) => {
              lineEls.current[i] = el
            }}
            className="absolute left-0 right-0 pointer-events-none"
            style={{
              bottom: Math.max(0, geo.laneBase + i * geo.step - 5),
              height: 3,
              zIndex: 9,
              backgroundImage: 'repeating-linear-gradient(90deg,rgba(255,255,255,.65) 0 22px,transparent 22px 64px)',
              backgroundSize: '64px 100%',
            }}
          />
        ))}

        {/* เส้นชัย */}
        <div
          className="absolute pointer-events-none"
          style={{
            left: finishLeft, bottom: 0, width: 10, height: geo.groundH, zIndex: 10,
            background: 'repeating-conic-gradient(#111 0% 25%, #fff 0% 50%) 50% / 10px 10px',
            boxShadow: '0 0 0 1px rgba(0,0,0,.25)',
          }}
        />
        <div className="absolute pointer-events-none text-base leading-none" style={{ left: finishLeft - 3, bottom: geo.groundH - 2, zIndex: 10 }}>🏁</div>

        {/* ปีศาจ */}
        <div
          className="absolute flex flex-col items-center pointer-events-none"
          style={{ right: 4, bottom: geo.groundH * 0.28, width: geo.mW - 4, zIndex: 18 }}
        >
          {variant !== 'versus' && shown ? (
            <div className="w-full px-1 mb-1">
              {monsterName && <p className="text-[10px] font-black text-gray-800 text-center truncate leading-tight">{monsterName}</p>}
              <div className="h-2.5 rounded-full bg-white/85 border border-rose-200 overflow-hidden shadow-sm">
                <div className="h-full bg-gradient-to-r from-rose-500 via-red-500 to-orange-400 transition-all duration-500" style={{ width: `${hpPct}%` }} />
              </div>
              <p className="text-[9px] font-black text-gray-700 text-center leading-tight mt-0.5">HP {shown.left}/{shown.max}</p>
            </div>
          ) : (
            <span className="mb-0.5 text-[8px] font-black bg-rose-600/90 text-white px-1.5 rounded-full leading-tight max-w-full truncate">
              🏁 {monsterName || 'เส้นชัย'}
            </span>
          )}
          <div
            style={{
              transform: `scale(${1 + closeness * 0.2})`,
              transformOrigin: '50% 100%',
              transition: 'transform .8s cubic-bezier(.2,.8,.2,1)',
            }}
          >
            <div
              key={mfx.key}
              data-m={mfx.k}
              data-rage={rage ? '1' : '0'}
              className="mr-monster"
              style={{ fontSize: geo.mSize, lineHeight: 1, '--lunge': `${mfx.lunge ?? -140}px` } as CSSProperties}
            >
              {monsterEmoji}
            </div>
          </div>
          <div className="rounded-full bg-black/20" style={{ width: geo.mSize * 0.9, height: 6, marginTop: -2 }} />
          {pops.map((p) => (
            <span
              key={`pop-${p.id}`}
              className={`absolute left-1/2 -translate-x-1/2 font-black whitespace-nowrap drop-shadow ${p.crit ? 'text-orange-500 text-xl' : 'text-rose-600 text-base'}`}
              style={{ bottom: geo.mSize * 0.9, animation: 'mr-float .9s ease-out forwards' }}
            >
              {p.crit && p.text.startsWith('-') ? '💥 ' : ''}
              {p.text}
            </span>
          ))}
        </div>

        {/* นักวิ่ง */}
        {ordered.map((r) => {
          const lane = G.lanes[r.id] ?? 0
          return (
            <RunnerView
              key={r.id}
              id={r.id}
              user={r.user}
              name={r.name}
              isMe={r.isMe}
              badge={r.badge}
              done={r.done}
              lane={lane}
              bottom={geo.laneBase + lane * geo.step}
              S={geo.S}
              showName={showName && (r.isMe || racers.length <= 4 || !!r.badge)}
              reg={regRunner}
            />
          )
        })}
      </div>

      <canvas ref={cvRef} className="absolute inset-0 w-full h-full pointer-events-none" style={{ zIndex: 30 }} />

      <div
        className="absolute inset-0 pointer-events-none transition-opacity duration-300"
        style={
          {
            zIndex: 40,
            opacity: vig,
            '--v': vig,
            background: 'radial-gradient(ellipse at center, rgba(239,68,68,0) 52%, rgba(220,38,38,.6) 100%)',
            animation: vig > 0.55 && !lost ? 'mr-vig .7s ease-in-out infinite' : undefined,
          } as CSSProperties
        }
      />
      {fever && (
        <div
          className="absolute inset-0 pointer-events-none"
          style={{
            zIndex: 35,
            background: 'linear-gradient(110deg, rgba(244,114,182,.30), rgba(250,204,21,.30), rgba(52,211,153,.30), rgba(96,165,250,.30), rgba(244,114,182,.30))',
            backgroundSize: '300% 100%',
            animation: 'mr-fever 3s linear infinite',
          }}
        />
      )}
      {flash && (
        <div
          key={`flash-${flash.key}`}
          className="absolute inset-0 pointer-events-none"
          style={{ zIndex: 41, background: flash.color, animation: 'mr-flash .55s ease-out forwards' }}
        />
      )}

      {ribbon && (
        <div
          key={`ribbon-${ribbon.id}`}
          className={`absolute left-1/2 px-3.5 py-1.5 rounded-full text-xs sm:text-sm font-black text-white shadow-lg whitespace-nowrap pointer-events-none bg-gradient-to-r ${
            ribbon.tone === 'good' ? 'from-amber-400 to-orange-500' : ribbon.tone === 'bad' ? 'from-rose-500 to-red-600' : 'from-indigo-500 to-purple-500'
          }`}
          style={{ top: '30%', zIndex: 55, animation: 'mr-ribbon 1.5s ease-out forwards' }}
        >
          {ribbon.text}
        </div>
      )}

      {children && <div className="absolute inset-x-0 top-0 px-2 pt-1.5 pointer-events-none" style={{ zIndex: 50 }}>{children}</div>}
    </div>
  )
})

/* ───────────────────────── MultiRaceTrack ───────────────────────── */

type MultiProps = {
  room: any
  players: any[]
  roster: Record<string, any>
  meId?: string
  phase: string
  /** ห้องจบแล้ว กำลังเล่นฉากเข้าเส้นชัยก่อนขึ้นหน้าสรุป */
  finale: boolean
  danger?: number
  onSfx?: (n: SfxName) => void
  /** แจ้งหน้าหลักเมื่อเข้า/ออกโหมด FEVER (เอาไปเร่งเพลง) */
  onFever?: (on: boolean) => void
}

export function MultiRaceTrack({ room, players, roster, meId, phase, finale, danger = 0, onSfx, onFever }: MultiProps) {
  const ref = useRef<RaceHandle>(null)
  const [streak, setStreak] = useState(0)
  const isCoop = room.mode === 'coop'
  const totalQ = Math.max(1, Number(room.total_questions || 10))
  const M = useRef({
    perQ: 300,
    maxP: {} as Record<string, number>,
    prev: {} as Record<string, { c: number; w: number; s: number }>,
    rank: 0,
    ribbonAt: 0,
    saidFinal: false,
    saidNear: false,
    finDone: false,
  }).current

  const active = players.filter((p) => !p.left)
  const n = active.length

  // FEVER: โหมดช่วยกันสู้ = คอมโบทีม 5+ · โหมดแข่งกัน = เราตอบถูกติดกัน 5 ข้อ
  const fever = !finale && (isCoop ? Number(room.team_combo) >= 5 : streak >= 5)
  useEffect(() => {
    onFever?.(fever)
    if (fever) {
      ref.current?.say('🌈 FEVER MODE!', 'good', 1700)
      onSfx?.('fever')
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fever])

  /* ── ตำแหน่งเป้าหมายของแต่ละคน (0..1) ── */
  const targets: Record<string, number> = {}
  if (isCoop) {
    const T = room.hp_max > 0 ? clamp((room.hp_max - room.hp_left) / room.hp_max, 0, 1) : 0
    const totalCorrect = Math.max(1, active.reduce((s, p) => s + (Number(p.correct) || 0), 0))
    active.forEach((p) => {
      const share = (Number(p.correct) || 0) / totalCorrect
      const off = (share - 1 / Math.max(1, n)) * 0.22 * Math.min(1, T * 4)
      targets[p.user_id] = clamp(T * 0.94 + off, 0, 1)
    })
  } else {
    active.forEach((p) => {
      const c = Number(p.correct) || 0
      const s = Number(p.score) || 0
      const pace = 0.55 * (c / totalQ) + 0.45 * Math.min(1, s / (totalQ * Math.max(300, M.perQ)))
      targets[p.user_id] = clamp(pace, 0, 1)
    })
  }
  active.forEach((p) => {
    const v = Math.max(M.maxP[p.user_id] ?? 0, targets[p.user_id])
    M.maxP[p.user_id] = v
    targets[p.user_id] = v
  })

  const order = [...active].sort(
    (a, b) => (a.rank ?? 999) - (b.rank ?? 999) || (Number(b.score) || 0) - (Number(a.score) || 0)
  )
  if (finale) {
    if (isCoop) {
      if (room.win) active.forEach((p, i) => (targets[p.user_id] = 1 - 0.012 * i))
    } else {
      order.forEach((p, i) => {
        if (i === 0) targets[p.user_id] = 1
        else {
          const cap = 0.94 - 0.06 * (i - 1)
          targets[p.user_id] = Math.max(targets[p.user_id], Math.min(cap, targets[p.user_id] + 0.1))
        }
      })
    }
  }

  const leaderId = (() => {
    if (isCoop || n < 2) return ''
    const sorted = [...active].sort((a, b) => targets[b.user_id] - targets[a.user_id])
    return targets[sorted[0].user_id] > 0.05 && targets[sorted[0].user_id] - targets[sorted[1].user_id] > 0.015 ? sorted[0].user_id : ''
  })()
  const MEDAL = ['🥇', '🥈', '🥉']

  const racers: Racer[] = active.map((p) => {
    let badge: string | undefined
    if (finale && !isCoop) {
      const i = order.findIndex((o) => o.user_id === p.user_id)
      badge = MEDAL[i]
    } else if (!finale && p.user_id === leaderId) badge = '👑'
    return {
      id: p.user_id,
      user: roster[p.user_id],
      name: p.display_name || '',
      isMe: p.user_id === meId,
      target: targets[p.user_id],
      badge,
      done: phase === 'question' && !!p.answered,
    }
  })

  const myRank = meId && targets[meId] != null ? 1 + active.filter((p) => p.user_id !== meId && targets[p.user_id] > targets[meId] + 0.015).length : 0

  /* ── ตรวจจับเหตุการณ์จากการเปลี่ยนแปลงของสถานะห้อง (ตอบถูก/ผิด/แซง) ── */
  useEffect(() => {
    const h = ref.current
    if (!h || finale) return
    active.forEach((p) => {
      const c = Number(p.correct) || 0
      const w = Number(p.wrong) || 0
      const s = Number(p.score) || 0
      const prev = M.prev[p.user_id]
      if (prev) {
        if (c > prev.c) {
          h.cue({ type: 'correct', id: p.user_id })
          if (p.user_id === meId) setStreak((x) => x + 1)
        } else if (w > prev.w) {
          h.cue({ type: 'wrong', id: p.user_id })
          if (p.user_id === meId) setStreak(0)
        }
        if (s > prev.s) M.perQ = Math.max(M.perQ, s - prev.s)
      }
      M.prev[p.user_id] = { c, w, s }
    })
    if (!isCoop && myRank > 0) {
      const now = Date.now()
      if (M.rank && now - M.ribbonAt > 1600) {
        if (myRank < M.rank) {
          h.say(myRank === 1 ? '👑 แซงขึ้นที่ 1 แล้ว!' : '🚀 แซงแล้ว!', 'good')
          onSfx?.('overtake')
          M.ribbonAt = now
        } else if (myRank > M.rank) {
          h.say('😱 โดนแซง! เร่งเลย!', 'bad')
          onSfx?.('overtaken')
          M.ribbonAt = now
        }
      }
      M.rank = myRank
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [players])

  /* ── ข้อสุดท้าย / อสูรใกล้ล้ม ── */
  useEffect(() => {
    const h = ref.current
    if (!h || finale) return
    if (!isCoop && !M.saidFinal && Number(room.cur_index) === totalQ && (phase === 'countdown' || phase === 'question')) {
      M.saidFinal = true
      h.say('🏁 ข้อสุดท้าย! ลุยเลย!', 'info', 1800)
    }
    if (isCoop && !M.saidNear && room.hp_max > 0 && room.hp_left > 0 && room.hp_left / room.hp_max <= 0.25) {
      M.saidNear = true
      h.say('🔥 อสูรใกล้ล้มแล้ว! รุมเลย!', 'good', 1800)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [room.cur_index, room.hp_left, phase])

  /* ── ฉากจบ: วิ่งเข้าเส้นชัย ชนปีศาจ ── */
  useEffect(() => {
    const h = ref.current
    if (!finale || M.finDone || !h) return
    M.finDone = true
    if (isCoop) {
      if (room.win) {
        h.cue({ type: 'win', id: meId || active[0]?.user_id })
        h.say('🎉 ช่วยกันปราบสำเร็จ!', 'good', 2600)
      } else {
        h.cue({ type: 'lose' })
        h.say('💪 อสูรแข็งแกร่งเกินไป!', 'bad', 2400)
      }
    } else {
      const winner = order[0]
      if (winner) {
        h.cue({ type: 'win', id: winner.user_id })
        h.say(`🏆 ${winner.user_id === meId ? 'คุณ' : winner.display_name || 'ผู้ชนะ'} ชนะ!`, 'good', 2600)
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [finale])

  const hud = isCoop ? (
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-black bg-white/85 text-emerald-800 px-2 py-0.5 rounded-full">🤝 ช่วยกันสู้ • {n} คน</span>
      {fever && <span className="text-[10px] font-black bg-gradient-to-r from-pink-500 via-amber-400 to-sky-500 text-white px-2 py-0.5 rounded-full animate-pulse">🌈 FEVER</span>}
      {Number(room.team_combo) >= 3 && (
        <span className="text-[10px] font-black bg-orange-500 text-white px-2 py-0.5 rounded-full animate-pulse">🔥 x{room.team_combo}</span>
      )}
    </div>
  ) : (
    <div className="flex items-center justify-between">
      <span className="text-[10px] font-black bg-white/85 text-indigo-800 px-2 py-0.5 rounded-full">
        {myRank > 0 ? `${MEDAL[myRank - 1] || '🏃'} อันดับ ${myRank}/${n}` : '🏃 กำลังแข่ง'}
      </span>
      {fever && <span className="text-[10px] font-black bg-gradient-to-r from-pink-500 via-amber-400 to-sky-500 text-white px-2 py-0.5 rounded-full animate-pulse">🌈 FEVER</span>}
    </div>
  )

  return (
    <RaceTrack
      ref={ref}
      variant={isCoop ? 'coop' : 'versus'}
      racers={racers}
      monsterEmoji={room.stage?.emoji || '👹'}
      monsterName={room.stage?.name}
      hp={isCoop ? { left: Number(room.hp_left) || 0, max: Number(room.hp_max) || 1 } : undefined}
      combo={isCoop ? Number(room.team_combo) || 0 : 0}
      danger={finale ? 0 : danger}
      fever={fever}
      onSfx={onSfx}
    >
      {hud}
    </RaceTrack>
  )
}
