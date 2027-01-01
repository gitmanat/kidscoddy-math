'use client'

/**
 * components/blaster/BlasterGame.tsx — เอนจินเกม MATH BLASTER 3D (three.js, คีย์บอร์ดล้วน)
 *  - ปุ่มที่กดอ่านจาก KeyboardEvent.code (ตำแหน่งปุ่มจริง) จึงใช้ได้แม้เปิดแป้นภาษาไทยอยู่
 *  - ข้อผิดพลาดแยก 2 ชนิด: typo (กดปุ่มที่ไม่มีบนเป้า) และ concept (ยิงจุดที่ไม่ตรงกฎ)
 *  - ผลสรุปส่งกลับผ่าน onFinish ให้หน้าเพจส่งไปตรวจ/ให้รางวัลที่ฝั่งฐานข้อมูล
 */

import { useEffect, useRef, useState } from 'react'
import {
  CODE2KEY, FINGER_COLOR, FINGER_TH, KB_ROWS, KEY_FINGER, KIND_BORDER, KIND_DOT, KIND_HEX, KIND_TH, SHAPES, buildWave, codexText, compositesIn, isPrime, mixFor, patternFor, primeWhy, primesIn, wordsFor,
  type GuideMode, type Kind, type PredictOpt, type SectorCfg, type SortieStats, type Wave, type Marker,
} from '@/lib/blaster/content'

type Phase = 'ready' | 'warmup' | 'predict' | 'wave' | 'numbers' | 'debrief'
interface Hud {
  phase: Phase
  paused: boolean
  waveNo: number
  shield: number
  combo: number
  rule: string
  legend: Kind[]
  predict: null | { question: string; options: PredictOpt[]; picked?: string }
  toast: string
  tone: 'ok' | 'bad' | 'info'
  active: string[]
  lastKey: null | { k: string; ok: boolean; n: number }
  scanReady: boolean
  banner: string
  fatal: string
  warm: { done: number; total: number }
  score: number
  next: null | { k: string }
  num: null | { stage: number; stages: number; done: number; total: number; sheet: boolean; title: string; text: string; intro: boolean; sheetText: string }
}
export interface BlasterGameProps {
  sector: SectorCfg
  practice: boolean
  guide: GuideMode
  sound: boolean
  reduceMotion: boolean
  onFinish: (stats: SortieStats, failed: boolean, codexTexts: Record<string, string>) => void
  onExit: () => void
}

const HUD0: Hud = { phase: 'ready', paused: false, waveNo: 0, shield: 3, combo: 0, rule: '', legend: [], predict: null, toast: '', tone: 'info', active: [], lastKey: null, scanReady: true, banner: '', fatal: '', warm: { done: 0, total: 0 }, score: 0, next: null, num: null }
const SCALE = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24, 26]

/* ───────── แป้นพิมพ์บนจอ (มีสีตามนิ้ว) ───────── */
export function KeyboardGuide({ keys, newKeys, active, guide, last }: { keys: string[]; newKeys: string[]; active: string[]; guide: GuideMode; last: Hud['lastKey'] }) {
  if (guide === 'off') return null
  return (
    <div className="flex flex-col items-center gap-1" aria-hidden>
      {KB_ROWS.map((row, ri) => (
        <div key={ri} className="flex gap-1" style={{ marginLeft: ri === 1 ? 14 : ri === 2 ? 34 : 0 }}>
          {row.map((k) => {
            const on = keys.includes(k)
            const isActive = active.includes(k)
            const showColor = guide === 'full' ? on : on && (newKeys.includes(k) || isActive)
            const flash = last && last.k === k
            return (
              <div
                key={k}
                className={`relative w-8 h-8 rounded-lg flex items-center justify-center text-sm font-black uppercase border-2 transition-all ${
                  showColor ? `${FINGER_COLOR[KEY_FINGER[k]]} text-slate-900 border-white/70` : on ? 'bg-slate-700/70 text-slate-300 border-slate-500' : 'bg-slate-800/50 text-slate-600 border-slate-700'
                } ${isActive ? 'ring-4 ring-white scale-110' : ''} ${flash ? (last!.ok ? 'brightness-150' : 'bg-rose-500 text-white') : ''}`}
              >
                {k}
                {(k === 'f' || k === 'j') && <span className="absolute bottom-1 w-3 h-0.5 bg-slate-900/70 rounded" />}
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}

export default function BlasterGame(props: BlasterGameProps) {
  const { sector } = props
  const propsRef = useRef(props)
  propsRef.current = props
  const mountRef = useRef<HTMLDivElement>(null)
  const overlayRef = useRef<HTMLDivElement>(null)
  const timerRef = useRef<HTMLDivElement>(null)
  const hudRef = useRef<Hud>({ ...HUD0, waveNo: 0 })
  const [hud, setHud] = useState<Hud>(hudRef.current)
  const patch = (p: Partial<Hud>) => {
    hudRef.current = { ...hudRef.current, ...p }
    setHud(hudRef.current)
  }

  useEffect(() => {
    let disposed = false
    let raf = 0
    let cleanup = () => {}

    ;(async () => {
      let THREE: any
      try {
        THREE = await import('three')
      } catch {
        patch({ fatal: 'ไม่พบไลบรารี three — ให้รัน npm i three แล้วลองใหม่' })
        return
      }
      if (disposed) return
      const mount = mountRef.current!
      const overlay = overlayRef.current!
      let renderer: any
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true })
      } catch {
        patch({ fatal: 'เครื่องนี้ไม่รองรับ WebGL (ลองเปิดการเร่งฮาร์ดแวร์ในเบราว์เซอร์)' })
        return
      }
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
      mount.appendChild(renderer.domElement)
      renderer.domElement.style.display = 'block'

      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x050816)
      scene.fog = new THREE.Fog(0x050816, 18, 60)
      const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 100)
      camera.position.set(0, 0.25, 0)
      scene.add(camera)
      const resize = () => {
        const w = mount.clientWidth || 1
        const h = mount.clientHeight || 1
        renderer.setSize(w, h)
        camera.aspect = w / h
        camera.updateProjectionMatrix()
      }
      resize()
      const ro = new ResizeObserver(resize)
      ro.observe(mount)

      /* อุโมงค์นีออน + ดวงดาว */
      const rings: any[] = []
      const ringGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-4, -3, 0), new THREE.Vector3(4, -3, 0), new THREE.Vector3(4, 3, 0), new THREE.Vector3(-4, 3, 0)])
      for (let i = 0; i < 16; i++) {
        const ring = new THREE.LineLoop(ringGeo, new THREE.LineBasicMaterial({ color: i % 4 === 0 ? 0x22d3ee : 0x1d4ed8, transparent: true, opacity: 0.55 }))
        ring.position.z = -i * 4
        scene.add(ring)
        rings.push(ring)
      }
      const railGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0, 0, 0), new THREE.Vector3(0, 0, -64)])
      for (const [x, y] of [[-4, -3], [4, -3], [4, 3], [-4, 3]]) {
        const l = new THREE.Line(railGeo, new THREE.LineBasicMaterial({ color: 0x0e7490, transparent: true, opacity: 0.6 }))
        l.position.set(x, y, 0)
        scene.add(l)
      }
      const starPos: number[] = []
      for (let i = 0; i < 260; i++) starPos.push((Math.random() - 0.5) * 60, (Math.random() - 0.5) * 36, -20 - Math.random() * 40)
      const starGeo = new THREE.BufferGeometry()
      starGeo.setAttribute('position', new THREE.Float32BufferAttribute(starPos, 3))
      scene.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ color: 0xbae6fd, size: 0.12 })))

      /* ป้อมปืน (ติดกับกล้อง) */
      const turret = new THREE.Group()
      const barrels: any[] = []
      for (const sx of [-0.42, 0.42]) {
        const b = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.3, 10), new THREE.MeshBasicMaterial({ color: 0x38bdf8 }))
        b.rotation.x = Math.PI / 2
        b.position.set(sx, -0.55, -0.9)
        turret.add(b)
        barrels.push(b)
      }
      const base = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.5), new THREE.MeshBasicMaterial({ color: 0x0f172a }))
      base.position.set(0, -0.68, -0.55)
      turret.add(base)
      camera.add(turret)

      /* ───────── เสียง ───────── */
      let actx: AudioContext | null = null
      const ensureAudio = () => {
        if (!actx) {
          try {
            const AC = (window as any).AudioContext || (window as any).webkitAudioContext
            actx = new AC()
          } catch { /* ไม่มีเสียงก็เล่นได้ */ }
        }
        actx?.resume?.()
      }
      const tone = (freq: number, dur = 0.12, type: OscillatorType = 'sine', vol = 0.07, slide = 0) => {
        if (!propsRef.current.sound || !actx) return
        const t0 = actx.currentTime
        const o = actx.createOscillator()
        const g = actx.createGain()
        o.type = type
        o.frequency.setValueAtTime(freq, t0)
        if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t0 + dur)
        g.gain.setValueAtTime(vol, t0)
        g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
        o.connect(g)
        g.connect(actx.destination)
        o.start()
        o.stop(t0 + dur + 0.03)
      }
      const noteOf = (k: string) => 261.63 * Math.pow(2, SCALE[Math.max(0, propsRef.current.sector.keys.indexOf(k)) % SCALE.length] / 12)
      const sfxHit = (k: string) => { tone(noteOf(k), 0.16, 'triangle', 0.09); tone(noteOf(k) * 2, 0.08, 'sine', 0.04, 0.5) }
      const sfxBad = () => tone(110, 0.18, 'sawtooth', 0.05, 0.6)
      const sfxClear = () => [0, 4, 7, 12].forEach((s, i) => setTimeout(() => tone(330 * Math.pow(2, s / 12), 0.18, 'triangle', 0.08), i * 90))
      const sfxBreach = () => tone(80, 0.5, 'sawtooth', 0.09, 0.4)

      /* ───────── สถานะเกม ───────── */
      const cfg = propsRef.current.sector
      const isNum = cfg.mode === 'numbers'
      const isDrill = cfg.mode === 'drill'
      const isStaged = isNum || isDrill
      type MarkerObj = { m: Marker; mesh: any; label: HTMLElement; hit: boolean; flash: number; fade: number }
      type Drone = { mesh: any; label: HTMLElement; letter: string; speed: number; x: number; y: number; value?: number; text?: string; pos?: number; perfect?: boolean }
      const S = {
        phase: 'ready' as Phase, paused: false, t: 0, playTime: 0, shield: 3, combo: 0, maxCombo: 0,
        wave: null as null | Wave, waveIdx: -1, waveT: 0, waveDur: 20, waveDone: false, group: null as any, markers: [] as MarkerObj[], tickLabels: [] as HTMLElement[],
        drones: [] as Drone[], spawned: 0, nextSpawn: 0, queue: [] as { t: number; fn: () => void }[],
        scanUntil: 0, scanReadyAt: 0, shake: 0, predictPick: null as null | boolean, muzzle: 0,
        stats: { hits: 0, waveHits: 0, concept: 0, typo: 0, miss: 0, predTotal: 0, predCorrect: 0, wavesCleared: 0, keyStats: {} as Record<string, { h: number; m: number }>, codex: [] as string[] },
        codexTexts: {} as Record<string, string>,
        num: { stage: 0, spawned: 0, done: 0, nextSpawn: 0, introUntil: 0, speedF: 1, misses: 0, run: 0, lastKey: '', recent: [] as number[], stageDone: false, lastIsPrime: true, primeRun: 0, nextGap: 1.3, killed: 0 },
        score: 0,
      }
      const lasers: { mesh: any; ttl: number }[] = []
      const bursts: { pts: any; vel: Float32Array; ttl: number; max: number }[] = []
      const v3 = new THREE.Vector3()
      const v3b = new THREE.Vector3()
      const later = (sec: number, fn: () => void) => S.queue.push({ t: sec, fn })
      const ks = (k: string, ok: boolean) => {
        const e = (S.stats.keyStats[k] = S.stats.keyStats[k] || { h: 0, m: 0 })
        if (ok) e.h++
        else e.m++
      }
      const toast = (text: string, tone: Hud['tone'] = 'info', sec = 2) => {
        patch({ toast: text, tone })
        later(sec, () => { if (hudRef.current.toast === text) patch({ toast: '' }) })
      }
      const setActive = () => {
        const a = S.phase === 'warmup' ? S.drones.map((d) => d.letter) : S.markers.filter((o) => !o.hit).map((o) => o.m.letter)
        patch({ active: a })
      }
      const mkLabel = (txt: string, cls: string) => {
        const d = document.createElement('div')
        d.className = 'absolute left-0 top-0 pointer-events-none select-none ' + cls
        d.textContent = txt
        overlay.appendChild(d)
        return d
      }
      const place = (el: HTMLElement, p: any, dy: string, scale = 1, opacity = 1) => {
        const w = mount.clientWidth
        const h = mount.clientHeight
        if (p.z > 1) { el.style.display = 'none'; return }
        el.style.display = 'flex'
        el.style.opacity = String(opacity)
        el.style.transform = `translate(${(p.x * 0.5 + 0.5) * w}px, ${(-p.y * 0.5 + 0.5) * h}px) translate(-50%, ${dy}) scale(${scale})`
      }

      /* ───────── เอฟเฟกต์: เลเซอร์ / อนุภาค ───────── */
      const fire = (target: any, color: number, side = -1) => {
        const m = barrels[side >= 0 ? side : S.muzzle++ % 2]
        m.getWorldPosition(v3)
        const a = v3.clone()
        const dir = target.clone().sub(a)
        const len = dir.length()
        const mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 1, 6), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 1 }))
        mesh.position.copy(a).addScaledVector(dir, 0.5)
        mesh.scale.y = len
        mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
        scene.add(mesh)
        lasers.push({ mesh, ttl: 0.15 })
        turret.position.z = 0.06
      }
      const burst = (pos: any, color: number, n = 28, speed = 2.2) => {
        const arr = new Float32Array(n * 3)
        const vel = new Float32Array(n * 3)
        for (let i = 0; i < n; i++) {
          arr[i * 3] = pos.x; arr[i * 3 + 1] = pos.y; arr[i * 3 + 2] = pos.z
          const th = Math.random() * Math.PI * 2
          const ph = Math.acos(2 * Math.random() - 1)
          const sp = speed * (0.4 + Math.random())
          vel[i * 3] = Math.sin(ph) * Math.cos(th) * sp; vel[i * 3 + 1] = Math.sin(ph) * Math.sin(th) * sp; vel[i * 3 + 2] = Math.cos(ph) * sp
        }
        const g = new THREE.BufferGeometry()
        g.setAttribute('position', new THREE.BufferAttribute(arr, 3))
        const pts = new THREE.Points(g, new THREE.PointsMaterial({ color, size: 0.13, transparent: true, opacity: 1 }))
        scene.add(pts)
        bursts.push({ pts, vel, ttl: 0.8, max: 0.8 })
      }

      /* ───────── อสูร ───────── */
      const clearMonster = () => {
        for (const o of S.markers) o.label.remove()
        for (const l of S.tickLabels) l.remove()
        S.markers = []
        S.tickLabels = []
        if (S.group) {
          scene.remove(S.group)
          S.group.traverse((c: any) => { c.geometry?.dispose?.(); c.material?.dispose?.() })
          S.group = null
        }
      }
      const buildMonster = (w: Wave) => {
        const g = new THREE.Group()
        if (w.module === 'shape') {
          const sh = SHAPES[w.shapeId!]
          const pos: number[] = []
          for (const f of sh.F) for (let i = 1; i < f.length - 1; i++) for (const idx of [f[0], f[i], f[i + 1]]) pos.push(...sh.V[idx])
          const geo = new THREE.BufferGeometry()
          geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3))
          g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x2563eb, transparent: true, opacity: 0.28, side: THREE.DoubleSide, depthWrite: false })))
          g.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), new THREE.LineBasicMaterial({ color: 0x7dd3fc })))
          g.scale.setScalar(1.45)
        } else {
          for (let i = 0; i < 10; i++) {
            const geo = new THREE.BoxGeometry(0.44, 0.44, 0.44)
            const c = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x1e3a8a, transparent: true, opacity: 0.55 }))
            c.position.set((i - 4.5) * 0.5, 0, 0)
            g.add(c)
            const edge = new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0x7dd3fc }))
            edge.position.copy(c.position)
            g.add(edge)
          }
        }
        for (const m of w.markers) {
          const geo = m.kind === 'vertex' ? new THREE.SphereGeometry(0.11, 12, 12) : m.kind === 'edge' ? new THREE.BoxGeometry(0.17, 0.17, 0.17) : m.kind === 'face' ? new THREE.OctahedronGeometry(0.16) : new THREE.SphereGeometry(0.1, 12, 12)
          const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: KIND_HEX[m.kind] }))
          mesh.position.set(m.pos[0], m.pos[1], m.pos[2])
          g.add(mesh)
          const label = mkLabel(m.letter, `w-9 h-9 rounded-xl border-2 items-center justify-center text-xl font-black bg-slate-900/85 text-white shadow-lg uppercase ${KIND_BORDER[m.kind]}`)
          S.markers.push({ m, mesh, label, hit: false, flash: 0, fade: 0 })
        }
        for (const t of w.ticks) {
          const el = mkLabel(t.text, 'items-center justify-center text-xs font-black text-sky-200 bg-slate-900/60 rounded px-1')
          ;(el as any)._pos = t.pos
          S.tickLabels.push(el)
        }
        scene.add(g)
        S.group = g
      }

      /* ───────── ลำดับเกม ───────── */
      const endSortie = (failed: boolean) => {
        S.phase = 'debrief'
        clearMonster()
        for (const d of S.drones) { scene.remove(d.mesh); d.label.remove() }
        S.drones = []
        patch({ phase: 'debrief', predict: null, rule: '', legend: [], active: [], banner: failed ? '🛠️ ซ่อมสถานี: เกราะหมด ลองใหม่ได้เลย' : '✅ ภารกิจเสร็จสิ้น' })
        later(1.6, () => {
          const st = S.stats
          const out: SortieStats = {
            hits: st.hits, wave_hits: st.waveHits, concept: st.concept, typo: st.typo, miss: st.miss, pred_total: st.predTotal, pred_correct: st.predCorrect,
            waves_total: isStaged ? cfg.stages!.length : cfg.waves.length, waves_cleared: st.wavesCleared, shield_left: S.shield, duration_ms: Math.round(S.playTime * 1000), max_combo: S.maxCombo,
            key_stats: st.keyStats, codex: st.codex, practice: propsRef.current.practice, guide: propsRef.current.guide,
          }
          propsRef.current.onFinish(out, failed, S.codexTexts)
        })
      }
      const nextWave = () => {
        S.waveIdx++
        patch({ waveNo: Math.min(S.waveIdx + 1, cfg.waves.length) })
        if (S.waveIdx >= cfg.waves.length) return endSortie(false)
        const w = buildWave(cfg.waves[S.waveIdx], cfg.keys, cfg.newKeys)
        S.wave = w
        S.predictPick = null
        if (w.predict) {
          S.phase = 'predict'
          patch({ phase: 'predict', predict: { question: w.predict.question, options: w.predict.options }, rule: '', legend: [], active: w.predict.options.map((o) => o.letter), toast: '' })
        } else startMonster()
      }
      const startMonster = () => {
        const w = S.wave!
        clearMonster()
        buildMonster(w)
        S.phase = 'wave'
        S.waveT = 0
        S.waveDone = false
        S.waveDur = 20 + 3 * w.validCount
        patch({ phase: 'wave', predict: null, rule: w.rule, legend: w.legend, toast: '' })
        setActive()
      }
      const startWarmup = () => {
        if (isStaged) return startNumbers()
        ensureAudio()
        S.phase = 'warmup'
        S.spawned = 0
        S.nextSpawn = 0
        patch({ phase: 'warmup', warm: { done: 0, total: cfg.warmup }, rule: 'วอร์มอัพ: พิมพ์ตัวอักษรบนโดรนให้ทัน', legend: [] })
      }
      const breach = () => {
        S.waveDone = true
        S.shield--
        S.combo = 0
        S.shake = 0.5
        sfxBreach()
        if (S.group) burst(S.group.position, 0xf43f5e, 40, 3)
        clearMonster()
        patch({ shield: S.shield, combo: 0 })
        toast('🛡️ อสูรทะลวงเกราะ! ลองอ่านคำสั่งให้ชัดขึ้น', 'bad', 1.6)
        if (S.shield <= 0) later(1.1, () => endSortie(true))
        else later(1.3, nextWave)
      }
      const clearWave = () => {
        S.waveDone = true
        S.stats.wavesCleared++
        const w = S.wave!
        if (!S.stats.codex.includes(w.codexId)) S.stats.codex.push(w.codexId)
        const txt = codexText(w.codexId)
        S.codexTexts[w.codexId] = txt
        if (S.group) burst(S.group.position, 0x4ade80, 70, 3.2)
        sfxClear()
        let extra = ''
        if (w.predict) extra = S.predictPick ? ' • ทำนายถูก 🎯' : ' • ทำนายไม่ตรง ลองสังเกตให้มากขึ้น'
        toast(`📖 บันทึกลงสมุดอสูร: ${txt}${extra}`, 'ok', 2.4)
        for (const o of S.markers) o.label.style.display = 'none'
        later(0.35, clearMonster)
        later(2.5, nextWave)
      }

      /* ───────── โหมดปีศาจตัวเลข (Sector 1: จำนวนเฉพาะ F / ไม่ใช่ J) ───────── */
      const addCodex = (id: string) => {
        if (!S.stats.codex.includes(id)) { S.stats.codex.push(id); S.codexTexts[id] = codexText(id) }
      }
      const beginStage = () => {
        const st = cfg.stages![S.num.stage]
        S.num.spawned = 0
        S.num.done = 0
        S.num.stageDone = false
        S.num.nextSpawn = 0
        S.num.introUntil = S.t + 3.4
        S.num.recent = []
        S.phase = 'numbers'
        patch({
          phase: 'numbers', rule: st.title, legend: [], predict: null, toast: '', active: isDrill ? [] : ['f', 'j'], next: null, waveNo: S.num.stage + 1,
          num: { stage: S.num.stage + 1, stages: cfg.stages!.length, done: 0, total: st.count, sheet: st.sheet, title: st.title, text: st.text, intro: true, sheetText: primesIn(2, 20).join('  ') },
        })
        later(3.4, () => patch({ num: hudRef.current.num ? { ...hudRef.current.num, intro: false } : null }))
      }
      const startNumbers = () => {
        ensureAudio()
        S.num.stage = 0
        beginStage()
      }
      const spawnNumber = () => {
        const st = cfg.stages![S.num.stage]
        let letter = 'f'
        let value: number | undefined
        if (st.kind === 'letters') {
          letter = Math.random() < 0.5 ? 'f' : 'j'
          if (letter === S.num.lastKey && S.num.run >= 3) letter = letter === 'f' ? 'j' : 'f'
          S.num.run = letter === S.num.lastKey ? S.num.run + 1 : 1
          S.num.lastKey = letter
        } else {
          let wantPrime = Math.random() < 0.5
          if (wantPrime === S.num.lastIsPrime && S.num.primeRun >= 3) wantPrime = !wantPrime
          const pool = (wantPrime ? primesIn(st.min, st.max) : compositesIn(st.min, st.max)).filter((n) => !S.num.recent.includes(n) && !S.drones.some((d) => d.value === n))
          const all = pool.length ? pool : wantPrime ? primesIn(st.min, st.max) : compositesIn(st.min, st.max)
          value = all[Math.floor(Math.random() * all.length)]
          S.num.primeRun = wantPrime === S.num.lastIsPrime ? S.num.primeRun + 1 : 1
          S.num.lastIsPrime = wantPrime
          S.num.recent = [value, ...S.num.recent].slice(0, 5)
          letter = isPrime(value) ? 'j' : 'f'
        }
        const geo = new THREE.IcosahedronGeometry(0.4, 0)
        const color = st.kind === 'letters' ? (letter === 'f' ? 0x22d3ee : 0xfbbf24) : 0x38bdf8
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55 }))
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe0f2fe })))
        const x = (Math.random() - 0.5) * 4.4
        const y = -0.2 + Math.random() * 0.9
        mesh.position.set(x, y, -17)
        scene.add(mesh)
        const label = mkLabel(st.kind === 'letters' ? letter : String(value), 'min-w-[3rem] h-12 px-2 rounded-2xl border-2 items-center justify-center text-3xl font-black bg-slate-900/85 text-white shadow-lg uppercase border-sky-300')
        S.drones.push({ mesh, label, letter, speed: propsRef.current.practice ? 1.5 : 2.3, x, y, value })
        S.num.spawned++
      }
      const adapt = (up: boolean) => {
        S.num.speedF = up ? Math.min(1.5, S.num.speedF * 1.06) : Math.max(0.6, S.num.speedF * 0.88)
      }
      const numProgress = () => patch({ num: hudRef.current.num ? { ...hudRef.current.num, done: S.num.done } : null })
      const finishStage = () => {
        S.num.stageDone = true
        S.stats.wavesCleared++
        const st = cfg.stages![S.num.stage]
        if (isNum && S.num.stage === 1) addCodex('prime.def')
        if (isNum && S.num.stage === 2) addCodex('prime.list')
        if (isDrill && S.num.stage === cfg.stages!.length - 1 && cfg.codex) addCodex(cfg.codex)
        sfxClear()
        toast(`✅ จบ${st.title.split(':')[0]}`, 'ok', 1.6)
        if (S.num.stage + 1 >= cfg.stages!.length) later(1.4, () => endSortie(false))
        else later(1.6, () => { S.num.stage++; beginStage() })
      }
      const numMiss = (d: Drone) => {
        scene.remove(d.mesh)
        d.label.remove()
        S.drones = S.drones.filter((x) => x !== d)
        S.num.done++
        S.num.misses++
        S.stats.miss++
        S.combo = 0
        adapt(false)
        patch({ combo: 0 })
        numProgress()
        const st = cfg.stages![S.num.stage]
        if (isDrill) setActiveDrill()
        toast(isDrill ? `หลุดไปแล้ว: ${d.text}` : st.kind === 'numbers' && d.value ? `หลุดไปแล้ว: ${primeWhy(d.value)} (กด ${d.letter.toUpperCase()})` : `หลุดไปแล้ว (ต้องกด ${d.letter.toUpperCase()})`, 'bad', 2.2)
        if (!propsRef.current.practice && S.num.misses % (isDrill ? 5 : 4) === 0) {
          S.shield--
          S.shake = 0.5
          sfxBreach()
          patch({ shield: S.shield })
          if (S.shield <= 0) {
            S.num.stageDone = true
            later(0.8, () => endSortie(true))
          }
        }
      }
      const DRILL_BASE = 'absolute left-0 top-0 pointer-events-none select-none flex gap-0.5 px-3 h-12 rounded-2xl border-2 items-center justify-center text-3xl font-black bg-slate-900/85 shadow-lg uppercase tracking-wider '
      const drillLabel = (d: Drone, front: boolean) => {
        const t = d.text || ''
        const i = d.pos || 0
        d.label.className = DRILL_BASE + (front ? 'border-amber-300 ring-2 ring-amber-200/60' : 'border-sky-400/50')
        d.label.textContent = ''
        for (let c = 0; c < t.length; c++) {
          const sp = document.createElement('span')
          sp.textContent = t[c]
          sp.className = c < i ? 'text-emerald-300' : c === i && front ? 'bg-amber-300 text-slate-900 rounded px-1' : 'text-white'
          d.label.appendChild(sp)
        }
      }
      const frontDrone = () => S.drones.slice().sort((a, b) => b.mesh.position.z - a.mesh.position.z)[0]
      const setActiveDrill = () => {
        const f = frontDrone()
        for (const d of S.drones) drillLabel(d, d === f)
        const exp = f ? (f.text || '')[f.pos || 0] : ''
        patch({ active: exp ? [exp] : [], next: exp ? { k: exp } : null })
      }
      const spawnDrill = () => {
        const st = cfg.stages![S.num.stage]
        let text = ''
        for (let tries = 0; tries < 20; tries++) {
          if (st.kind === 'pattern') text = patternFor(cfg.newKeys, st.min, st.max)
          else if (st.kind === 'mix') text = mixFor(cfg.keys, cfg.newKeys, st.min, st.max)
          else {
            const pool = wordsFor(cfg.keys, st.min, st.max)
            text = pool.length ? pool[Math.floor(Math.random() * pool.length)] : mixFor(cfg.keys, cfg.newKeys, st.min, st.max)
          }
          if (!S.num.recent.includes(text.length * 1000 + text.charCodeAt(0) * 3 + text.charCodeAt(text.length - 1)) && !S.drones.some((d) => d.text === text)) break
        }
        S.num.recent = [text.length * 1000 + text.charCodeAt(0) * 3 + text.charCodeAt(text.length - 1), ...S.num.recent].slice(0, 4)
        const geos = [() => new THREE.IcosahedronGeometry(0.42, 0), () => new THREE.OctahedronGeometry(0.46, 0), () => new THREE.TetrahedronGeometry(0.5, 0)]
        const geo = geos[Math.floor(Math.random() * geos.length)]()
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: [0x0ea5e9, 0x8b5cf6, 0x14b8a6][S.num.spawned % 3], transparent: true, opacity: 0.55 }))
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe0f2fe })))
        const x = (Math.random() - 0.5) * 4
        const y = -0.1 + Math.random() * 0.8
        mesh.position.set(x, y, -17)
        mesh.scale.setScalar(1 + Math.min(text.length, 6) * 0.06)
        scene.add(mesh)
        const label = document.createElement('div')
        overlay.appendChild(label)
        const d: Drone = { mesh, label, letter: text[0], speed: 1.8 * (cfg.speed ?? 1) * (propsRef.current.practice ? 0.65 : 1), x, y, text, pos: 0, perfect: true }
        S.drones.push(d)
        S.num.spawned++
        S.num.nextGap = (1.2 + 0.55 * text.length) * (cfg.pace ?? 1)
        setActiveDrill()
      }
      const onDrillKey = (k: string) => {
        const f = frontDrone()
        if (!f) return
        const exp = (f.text || '')[f.pos || 0]
        if (k !== exp) {
          S.stats.typo++
          ks(exp, false)
          S.combo = 0
          f.perfect = false
          sfxBad()
          adapt(false)
          patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
          return
        }
        S.stats.hits++
        S.stats.waveHits++
        ks(k, true)
        S.combo++
        S.maxCombo = Math.max(S.maxCombo, S.combo)
        S.score += 10 * (1 + Math.floor(S.combo / 10))
        const left = (KEY_FINGER[k] || 'R').startsWith('L')
        fire(f.mesh.position.clone(), left ? 0x22d3ee : 0xfbbf24, left ? 0 : 1)
        burst(f.mesh.position, left ? 0x22d3ee : 0xfbbf24, 8, 1.6)
        f.pos = (f.pos || 0) + 1
        sfxHit(k)
        if (f.pos >= (f.text || '').length) {
          burst(f.mesh.position, f.perfect ? 0xfde047 : 0x4ade80, 40, 2.8)
          scene.remove(f.mesh)
          f.label.remove()
          S.drones = S.drones.filter((d) => d !== f)
          S.num.done++
          S.num.killed++
          if (f.perfect && (f.text || '').length >= 3) {
            S.score += (f.text || '').length * 5
            toast('✨ PERFECT!', 'ok', 0.9)
          }
          if (S.num.killed % 3 === 0) adapt(true)
          numProgress()
        }
        patch({ combo: S.combo, score: S.score, lastKey: { k, ok: true, n: Date.now() } })
        setActiveDrill()
      }
      const onNumberKey = (k: string) => {
        if (S.t < S.num.introUntil) return
        const target = S.drones.slice().sort((a, b) => b.mesh.position.z - a.mesh.position.z)[0]
        if (!target) return
        const st = cfg.stages![S.num.stage]
        const side = k === 'f' ? 0 : 1
        if (k !== 'f' && k !== 'j') return
        const ok = target.letter === k
        if (!ok) {
          S.combo = 0
          ks(k, false)
          if (st.kind === 'letters') S.stats.typo++
          else {
            S.stats.concept++
            toast(`ยังไม่ใช่: ${primeWhy(target.value!)} → ต้องกด ${target.letter.toUpperCase()}`, 'bad', 2.6)
          }
          sfxBad()
          adapt(false)
          target.mesh.scale.setScalar(1.25)
          patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
          return
        }
        S.stats.hits++
        if (st.kind === 'numbers') S.stats.waveHits++
        ks(k, true)
        S.combo++
        S.maxCombo = Math.max(S.maxCombo, S.combo)
        fire(target.mesh.position.clone(), k === 'f' ? 0x22d3ee : 0xfbbf24, side)
        burst(target.mesh.position, k === 'f' ? 0x22d3ee : 0xfbbf24, 24)
        scene.remove(target.mesh)
        target.label.remove()
        S.drones = S.drones.filter((d) => d !== target)
        S.num.done++
        if (st.kind === 'numbers' && target.value === 2) addCodex('prime.two')
        if (S.combo % 5 === 0) adapt(true)
        sfxHit(k)
        patch({ combo: S.combo, lastKey: { k, ok: true, n: Date.now() } })
        numProgress()
      }

      /* ───────── รับการกดแป้น ───────── */
      const hitMarker = (o: MarkerObj, k: string) => {
        o.hit = true
        S.stats.hits++
        S.stats.waveHits++
        ks(k, true)
        S.combo++
        S.maxCombo = Math.max(S.maxCombo, S.combo)
        o.mesh.getWorldPosition(v3b)
        fire(v3b.clone(), KIND_HEX[o.m.kind])
        burst(v3b, KIND_HEX[o.m.kind])
        o.mesh.visible = false
        o.label.textContent = '✓'
        o.fade = 0.5
        sfxHit(k)
        patch({ combo: S.combo, lastKey: { k, ok: true, n: Date.now() } })
        setActive()
        if (!S.markers.some((x) => x.m.valid && !x.hit)) clearWave()
      }
      const onLetter = (k: string) => {
        if (S.phase === 'numbers') return onNumberKey(k)
        if (S.phase === 'predict') {
          const pr = hudRef.current.predict
          if (!pr || pr.picked) return
          const opt = S.wave!.predict!.options.find((o) => o.letter === k)
          if (!opt) return
          S.stats.predTotal++
          if (opt.correct) S.stats.predCorrect++
          S.predictPick = opt.correct
          tone(noteOf(k), 0.15, 'triangle')
          patch({ predict: { ...pr, picked: k }, lastKey: { k, ok: true, n: Date.now() } })
          later(0.9, startMonster)
          return
        }
        if (S.phase === 'warmup') {
          const cand = S.drones.filter((d) => d.letter === k).sort((a, b) => b.mesh.position.z - a.mesh.position.z)[0]
          if (!cand) {
            S.stats.typo++
            ks(k, false)
            S.combo = 0
            sfxBad()
            patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
            return
          }
          S.stats.hits++
          ks(k, true)
          S.combo++
          S.maxCombo = Math.max(S.maxCombo, S.combo)
          fire(cand.mesh.position.clone(), 0x67e8f9)
          burst(cand.mesh.position, 0x67e8f9, 20)
          scene.remove(cand.mesh)
          cand.label.remove()
          S.drones = S.drones.filter((d) => d !== cand)
          sfxHit(k)
          patch({ combo: S.combo, lastKey: { k, ok: true, n: Date.now() }, warm: { ...hudRef.current.warm, done: hudRef.current.warm.done + 1 } })
          setActive()
          return
        }
        if (S.phase === 'wave' && !S.waveDone) {
          const o = S.markers.find((x) => x.m.letter === k && !x.hit)
          if (!o) {
            S.stats.typo++
            ks(k, false)
            S.combo = 0
            sfxBad()
            patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
          } else if (o.m.valid) hitMarker(o, k)
          else {
            S.stats.concept++
            ks(k, false)
            S.combo = 0
            o.flash = 0.8
            sfxBad()
            patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
            toast(`จุดนั้นเป็น “${KIND_TH[o.m.kind]}” ซึ่งไม่ตรงกับคำสั่ง อ่านคำสั่งอีกครั้ง`, 'bad', 2)
          }
        }
      }
      const onKeyDown = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (['Space', 'Enter', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Escape'].includes(e.code)) e.preventDefault()
        if (e.repeat) return
        if (e.code === 'Escape') {
          if (S.phase === 'ready') return propsRef.current.onExit()
          if (S.phase === 'debrief') return
          S.paused = !S.paused
          patch({ paused: S.paused })
          return
        }
        if (S.paused) {
          if (e.code === 'Enter') { S.paused = false; patch({ paused: false }) }
          else if (e.code === 'KeyQ') propsRef.current.onExit()
          return
        }
        if (S.phase === 'ready') {
          if (e.code === 'Enter') startWarmup()
          return
        }
        if (e.code === 'Space') {
          if (S.phase === 'wave' && S.t >= S.scanReadyAt) {
            S.scanUntil = S.t + 2.5
            S.scanReadyAt = S.t + 9
            patch({ scanReady: false })
            later(9, () => patch({ scanReady: true }))
            tone(660, 0.25, 'sine', 0.05, 1.6)
          }
          return
        }
        const k = CODE2KEY[e.code]
        if (isDrill && S.phase === 'numbers') {
          if (k && S.t >= S.num.introUntil && !S.num.stageDone) onDrillKey(k)
          return
        }
        if (k && cfg.keys.includes(k)) onLetter(k)
        else if (k && (S.phase === 'wave' || S.phase === 'warmup' || (S.phase === 'numbers' && S.t >= S.num.introUntil))) {
          // ปุ่มที่ยังไม่ได้เรียน: นับเป็น typo เพื่อให้เห็นว่านิ้วหลุดตำแหน่ง
          S.stats.typo++
          ks(k, false)
          S.combo = 0
          sfxBad()
          patch({ combo: 0, lastKey: { k, ok: false, n: Date.now() } })
        }
      }
      window.addEventListener('keydown', onKeyDown)

      /* ───────── อัปเดตต่อเฟรม ───────── */
      const spawnDrone = () => {
        const used = new Set(S.drones.map((d) => d.letter))
        const pool = cfg.keys.filter((k) => !used.has(k))
        const foc = pool.filter((k) => cfg.newKeys.includes(k))
        const letter = (Math.random() < 0.6 && foc.length ? foc : pool)[Math.floor(Math.random() * (Math.random() < 0.6 && foc.length ? foc.length : pool.length))] || pool[0]
        const geo = new THREE.IcosahedronGeometry(0.34, 0)
        const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0x0ea5e9, transparent: true, opacity: 0.6 }))
        mesh.add(new THREE.LineSegments(new THREE.EdgesGeometry(geo), new THREE.LineBasicMaterial({ color: 0xe0f2fe })))
        const x = (Math.random() - 0.5) * 5
        const y = -0.4 + Math.random() * 1.3
        mesh.position.set(x, y, -17)
        scene.add(mesh)
        const label = mkLabel(letter, 'w-9 h-9 rounded-xl border-2 items-center justify-center text-xl font-black bg-slate-900/85 text-white shadow-lg uppercase border-sky-300')
        S.drones.push({ mesh, label, letter, speed: propsRef.current.practice ? 1.6 : 2.6, x, y })
        S.spawned++
        setActive()
      }
      const update = (dt: number) => {
        S.t += dt
        if (S.phase !== 'ready' && S.phase !== 'debrief') S.playTime += dt
        for (let i = S.queue.length - 1; i >= 0; i--) {
          S.queue[i].t -= dt
          if (S.queue[i].t <= 0) { const fn = S.queue[i].fn; S.queue.splice(i, 1); fn() }
        }
        if (S.phase === 'warmup') {
          if (S.spawned < cfg.warmup && S.drones.length < 3 && S.t >= S.nextSpawn) {
            spawnDrone()
            S.nextSpawn = S.t + 1.1
          }
          for (const d of S.drones.slice()) {
            d.mesh.position.z += d.speed * dt
            d.mesh.rotation.y += dt
            d.mesh.rotation.x += dt * 0.6
            if (d.mesh.position.z > -2.6) {
              scene.remove(d.mesh)
              d.label.remove()
              S.drones = S.drones.filter((x) => x !== d)
              S.combo = 0
              patch({ combo: 0, warm: { ...hudRef.current.warm, done: hudRef.current.warm.done + 1 } })
              setActive()
            }
          }
          if (S.spawned >= cfg.warmup && S.drones.length === 0 && S.queue.length === 0) {
            S.phase = 'predict'
            later(0.6, nextWave)
          }
        }
        if (S.phase === 'numbers' && S.t >= S.num.introUntil && !S.num.stageDone) {
          const st = cfg.stages![S.num.stage]
          if (S.num.spawned < st.count && S.drones.length < (isDrill ? cfg.maxActive ?? 3 : 3) && S.t >= S.num.nextSpawn) {
            if (isDrill) spawnDrill()
            else spawnNumber()
            S.num.nextSpawn = S.t + (isDrill ? S.num.nextGap : 1.3) / S.num.speedF
          }
          for (const d of S.drones.slice()) {
            d.mesh.position.z += d.speed * S.num.speedF * dt
            d.mesh.rotation.y += dt
            d.mesh.rotation.x += dt * 0.6
            if (d.mesh.position.z > -2.6) numMiss(d)
          }
          if (!S.num.stageDone && S.num.spawned >= st.count && S.drones.length === 0) finishStage()
        }
        if (S.phase === 'wave' && S.group && !S.waveDone) {
          S.waveT += dt
          const practice = propsRef.current.practice
          const p = practice ? Math.min(1, S.waveT / 1.6) : Math.min(1, S.waveT / S.waveDur)
          const z = practice ? -9 + 2.6 * (1 - Math.pow(1 - p, 3)) : -8.2 + 3.4 * p
          S.group.position.set(0, w0(S.wave!), z)
          if (S.wave!.module === 'shape') {
            S.group.rotation.y += dt * 0.55
            S.group.rotation.x = 0.35
          } else S.group.rotation.y = Math.sin(S.t * 0.5) * 0.12
          if (timerRef.current) timerRef.current.style.width = practice ? '100%' : `${(1 - p) * 100}%`
          if (!practice && S.waveT >= S.waveDur) breach()
        } else if (timerRef.current && S.phase !== 'wave') timerRef.current.style.width = '100%'
        for (const o of S.markers) {
          if (o.flash > 0) o.flash -= dt
          if (o.fade > 0) { o.fade -= dt; if (o.fade <= 0) o.label.style.display = 'none' }
          if (!o.hit) o.mesh.scale.setScalar(1 + 0.18 * Math.sin(S.t * 5 + o.m.id))
        }
      }
      const w0 = (w: Wave) => (w.module === 'bar' ? 0.2 : 0.1)

      const updateOverlay = () => {
        scene.updateMatrixWorld(true)
        if (S.group) {
          S.group.getWorldPosition(v3)
          const cd = v3.distanceTo(camera.position)
          const scanning = S.t < S.scanUntil
          for (const o of S.markers) {
            if (o.fade > 0 || !o.hit) {
              o.mesh.getWorldPosition(v3b)
              const back = v3b.distanceTo(camera.position) > cd + 0.12
              const p = v3b.clone().project(camera)
              const dim = back && !scanning
              place(o.label, p, '-130%', dim ? 0.82 : 1, o.hit ? Math.max(0, o.fade * 2) : dim ? 0.4 : 1)
              o.label.style.backgroundColor = o.flash > 0 ? 'rgba(244,63,94,0.95)' : o.hit ? 'rgba(34,197,94,0.9)' : ''
            }
          }
          for (const el of S.tickLabels) {
            const pos = (el as any)._pos
            const p = new THREE.Vector3(pos[0], pos[1], pos[2]).applyMatrix4(S.group.matrixWorld).project(camera)
            place(el, p, '-50%')
          }
        }
        for (const d of S.drones) place(d.label, d.mesh.position.clone().project(camera), '-130%')
      }

      let last = performance.now()
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop)
        const dt = Math.min(0.05, (now - last) / 1000)
        last = now
        for (const r of rings) {
          r.position.z += dt * 6
          if (r.position.z > 2) r.position.z -= 64
          ;(r.material as any).opacity = Math.max(0.08, 0.6 - Math.abs(r.position.z) / 70)
        }
        if (!S.paused) {
          update(dt)
          for (let i = lasers.length - 1; i >= 0; i--) {
            const l = lasers[i]
            l.ttl -= dt
            l.mesh.material.opacity = Math.max(0, l.ttl / 0.15)
            if (l.ttl <= 0) { scene.remove(l.mesh); l.mesh.geometry.dispose(); l.mesh.material.dispose(); lasers.splice(i, 1) }
          }
          for (let i = bursts.length - 1; i >= 0; i--) {
            const b = bursts[i]
            b.ttl -= dt
            const pa = b.pts.geometry.attributes.position
            for (let j = 0; j < pa.count; j++) {
              pa.array[j * 3] += b.vel[j * 3] * dt; pa.array[j * 3 + 1] += b.vel[j * 3 + 1] * dt; pa.array[j * 3 + 2] += b.vel[j * 3 + 2] * dt
            }
            pa.needsUpdate = true
            b.pts.material.opacity = Math.max(0, b.ttl / b.max)
            if (b.ttl <= 0) { scene.remove(b.pts); b.pts.geometry.dispose(); b.pts.material.dispose(); bursts.splice(i, 1) }
          }
          turret.position.z += (0 - turret.position.z) * Math.min(1, dt * 12)
          if (S.shake > 0) S.shake = Math.max(0, S.shake - dt)
        }
        const sh = !propsRef.current.reduceMotion && S.shake > 0 ? S.shake * 0.25 : 0
        camera.position.set((Math.random() - 0.5) * sh, 0.25 + (Math.random() - 0.5) * sh, 0)
        updateOverlay()
        renderer.render(scene, camera)
      }
      raf = requestAnimationFrame(loop)

      cleanup = () => {
        cancelAnimationFrame(raf)
        window.removeEventListener('keydown', onKeyDown)
        ro.disconnect()
        clearMonster()
        overlay.innerHTML = ''
        scene.traverse((c: any) => { c.geometry?.dispose?.(); if (c.material) (Array.isArray(c.material) ? c.material : [c.material]).forEach((m: any) => m.dispose?.()) })
        renderer.dispose()
        renderer.domElement.remove()
        actx?.close?.()
      }
    })()

    return () => {
      disposed = true
      cleanup()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* ───────── HUD (React) ───────── */
  const guide = props.guide
  const legendOf = (k: Kind) => (
    <span key={k} className="inline-flex items-center gap-1 text-[11px] font-bold text-slate-200">
      <span className={`inline-block w-3 h-3 rounded-full ${KIND_DOT[k]}`} />
      {KIND_TH[k]}
    </span>
  )
  const keyHints = sector.newKeys.map((k) => `${k.toUpperCase()} → ${({ LP: 'นิ้วก้อยซ้าย', LR: 'นิ้วนางซ้าย', LM: 'นิ้วกลางซ้าย', LI: 'นิ้วชี้ซ้าย', RI: 'นิ้วชี้ขวา', RM: 'นิ้วกลางขวา', RR: 'นิ้วนางขวา', RP: 'นิ้วก้อยขวา' } as Record<string, string>)[KEY_FINGER[k]]}`)

  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 text-white select-none overflow-hidden font-sans">
      <div ref={mountRef} className="absolute inset-0" />
      <div ref={overlayRef} className="absolute inset-0 overflow-hidden pointer-events-none" />

      {/* แถบบน */}
      <div className="absolute top-0 left-0 right-0 p-3 flex items-start justify-between gap-3 pointer-events-none">
        <div className="space-y-1">
          <p className="text-xs font-black text-cyan-300">{sector.title}</p>
          <p className="text-[11px] font-bold text-slate-400">
            {hud.phase === 'numbers' && hud.num ? `ช่วงที่ ${hud.num.stage}/${hud.num.stages} • ${hud.num.done}/${hud.num.total}` : hud.phase === 'warmup' ? `วอร์มอัพ ${hud.warm.done}/${hud.warm.total}` : `คลื่นที่ ${Math.min(hud.waveNo, sector.waves.length)}/${sector.waves.length}`}
            {props.practice ? ' • โหมดฝึก (ไม่จับเวลา)' : ''}
          </p>
        </div>
        <div className="text-right space-y-1">
          <p className="text-lg tracking-widest">{Array.from({ length: 3 }).map((_, i) => (i < hud.shield ? '🛡️' : '▫️')).join('')}</p>
          <p className="text-xs font-black text-amber-300">{hud.combo >= 2 ? `🔥 คอมโบ x${hud.combo}` : ' '}</p>
          {sector.mode === 'drill' && <p className="text-xs font-black text-cyan-200">คะแนน {hud.score}</p>}
        </div>
      </div>
      {!props.practice && !sector.mode && (
        <div className="absolute top-[3.2rem] left-3 right-3 h-1.5 rounded-full bg-slate-800/80 overflow-hidden pointer-events-none">
          <div ref={timerRef} className="h-full bg-gradient-to-r from-rose-500 via-amber-400 to-emerald-400" style={{ width: '100%' }} />
        </div>
      )}

      {/* คำสั่งการรบ */}
      {(hud.rule || hud.phase === 'predict') && hud.phase !== 'predict' && sector.mode !== 'drill' && (
        <div className="absolute top-[4.2rem] left-1/2 -translate-x-1/2 max-w-[92vw] text-center pointer-events-none">
          <div className="px-5 py-2.5 rounded-2xl bg-slate-900/85 border-2 border-cyan-400/60 shadow-lg shadow-cyan-900/40">
            <p className="text-sm sm:text-lg font-black text-white">{hud.rule}</p>
            {hud.legend.length > 0 && <div className="mt-1 flex justify-center gap-3">{hud.legend.map(legendOf)}</div>}
          </div>
        </div>
      )}

      {/* โหมดปีศาจตัวเลข: การ์ดซ้าย-ขวา ผูกกับมือและกระบอกปืน */}
      {hud.phase === 'numbers' && hud.num && sector.mode === 'numbers' && (
        <>
          <div className="absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none text-center space-y-1" style={{ opacity: hud.num.stage === 3 ? 0.55 : 1 }}>
            <div className="w-16 h-16 rounded-2xl bg-cyan-300 text-slate-900 flex items-center justify-center text-4xl font-black border-4 border-white/80">F</div>
            <p className="text-xs font-black text-cyan-200">ไม่ใช่</p>
            <p className="text-[11px] font-bold text-slate-300">🤚 มือซ้าย • ปืนซ้าย</p>
          </div>
          <div className="absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-center space-y-1" style={{ opacity: hud.num.stage === 3 ? 0.55 : 1 }}>
            <div className="w-16 h-16 rounded-2xl bg-amber-300 text-slate-900 flex items-center justify-center text-4xl font-black border-4 border-white/80">J</div>
            <p className="text-xs font-black text-amber-200">จำนวนเฉพาะ</p>
            <p className="text-[11px] font-bold text-slate-300">มือขวา 🤚 • ปืนขวา</p>
          </div>
          {hud.num.sheet && !hud.num.intro && (
            <div className="absolute top-[7.6rem] left-1/2 -translate-x-1/2 pointer-events-none">
              <p className="px-4 py-1.5 rounded-xl bg-slate-900/80 border border-cyan-400/50 text-xs font-black text-cyan-100">จำนวนเฉพาะไม่เกิน 20: {hud.num.sheetText}</p>
            </div>
          )}
          {hud.num.intro && (
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <div className="px-6 py-5 rounded-3xl bg-slate-900/90 border-2 border-cyan-400/70 text-center space-y-2 max-w-[88vw]">
                <p className="text-xl sm:text-2xl font-black text-white">{hud.num.title}</p>
                <p className="text-sm sm:text-base font-bold text-cyan-100 leading-relaxed">{hud.num.text}</p>
              </div>
            </div>
          )}
        </>
      )}

      {/* โรงเรียนนักบิน: บอกปุ่มและนิ้วที่ต้องกดต่อไป */}
      {sector.mode === 'drill' && hud.phase === 'numbers' && hud.num && !hud.num.intro && hud.next && guide !== 'off' && (
        <div className="absolute top-[4.2rem] left-1/2 -translate-x-1/2 pointer-events-none">
          <div className="px-4 py-1.5 rounded-2xl bg-slate-900/85 border-2 border-amber-300/70 flex items-center gap-2">
            <span className="text-xs font-bold text-slate-300">ต่อไปกด</span>
            <span className={`inline-block w-8 h-8 rounded-lg text-center leading-8 text-lg font-black uppercase text-slate-900 ${FINGER_COLOR[KEY_FINGER[hud.next.k]] || 'bg-white'}`}>{hud.next.k}</span>
            <span className="text-xs font-black text-amber-200">{FINGER_TH[KEY_FINGER[hud.next.k]] || ''}</span>
          </div>
        </div>
      )}
      {sector.mode === 'drill' && hud.num?.intro && hud.phase === 'numbers' && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-5 rounded-3xl bg-slate-900/90 border-2 border-cyan-400/70 text-center space-y-2 max-w-[88vw]">
            <p className="text-xl sm:text-2xl font-black text-white">{hud.num.title}</p>
            <p className="text-sm sm:text-base font-bold text-cyan-100 leading-relaxed">{hud.num.text}</p>
          </div>
        </div>
      )}

      {/* ทำนายก่อนยิง */}
      {hud.phase === 'predict' && hud.predict && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="px-6 py-5 rounded-3xl bg-slate-900/90 border-2 border-fuchsia-400/60 text-center space-y-4 max-w-[92vw]">
            <p className="text-xs font-black text-fuchsia-300">🔮 ทำนายก่อนยิง</p>
            <p className="text-lg sm:text-2xl font-black">{hud.predict.question}</p>
            <div className="flex justify-center gap-3 flex-wrap">
              {hud.predict.options.map((o) => (
                <div key={o.letter} className={`px-5 py-3 rounded-2xl border-2 ${hud.predict!.picked === o.letter ? 'bg-fuchsia-500 border-white' : 'bg-slate-800 border-slate-500'}`}>
                  <span className="inline-block w-8 h-8 mr-2 rounded-lg bg-white text-slate-900 font-black uppercase leading-8">{o.letter}</span>
                  <span className="text-2xl font-black align-middle">{o.label}</span>
                </div>
              ))}
            </div>
            <p className="text-[11px] font-bold text-slate-400">{hud.predict.picked ? 'ล็อกคำตอบแล้ว เตรียมยิง!' : 'กดปุ่มตัวอักษรของคำตอบที่คิดว่าใช่'}</p>
          </div>
        </div>
      )}

      {/* ข้อความแจ้ง */}
      {hud.toast && (
        <div className="absolute left-1/2 -translate-x-1/2 bottom-[13.5rem] max-w-[92vw] pointer-events-none">
          <div className={`px-4 py-2 rounded-2xl text-sm font-black border-2 ${hud.tone === 'ok' ? 'bg-emerald-600/90 border-emerald-300' : hud.tone === 'bad' ? 'bg-rose-700/90 border-rose-300' : 'bg-slate-800/90 border-slate-500'}`}>{hud.toast}</div>
        </div>
      )}

      {/* แป้นพิมพ์ */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 pointer-events-none">
        <KeyboardGuide keys={sector.keys} newKeys={sector.newKeys} active={hud.active} guide={guide} last={hud.lastKey} />
        <p className="mt-2 text-center text-[11px] font-bold text-slate-400">
          {hud.phase === 'wave' ? (hud.scanReady ? 'SPACE = สแกนจุดที่อยู่ด้านหลัง • ' : 'สแกนกำลังชาร์จ • ') : ''}ESC = พัก
        </p>
      </div>

      {/* หน้าเริ่ม */}
      {hud.phase === 'ready' && !hud.fatal && (
        <div className="absolute inset-0 bg-slate-950/80 flex items-center justify-center p-4">
          <div className="max-w-lg w-full rounded-3xl bg-slate-900 border-2 border-cyan-400/60 p-6 space-y-3 text-center">
            <p className="text-3xl">🎯</p>
            <h2 className="text-xl font-black">{sector.title}</h2>
            <p className="text-sm text-slate-300 leading-relaxed">
              {sector.intro || 'วางนิ้วบนแป้นเหย้า (ปุ่ม F และ J มีขีดนูน) แล้วพิมพ์ตัวอักษรบนเป้าเพื่อยิง อ่านคำสั่งการรบให้ดีก่อนยิง เพราะบางจุดเป็นตัวหลอก'}
            </p>
            {sector.tips && (
              <ul className="text-left text-xs font-bold text-slate-300 space-y-1 list-disc pl-5">
                {sector.tips.map((t) => (
                  <li key={t}>{t}</li>
                ))}
              </ul>
            )}
            {sector.mode === 'drill' && (
              <div className="flex justify-center pt-1">
                <KeyboardGuide keys={sector.keys} newKeys={sector.newKeys} active={sector.newKeys} guide="full" last={null} />
              </div>
            )}
            {sector.mode === 'numbers' && <p className="text-xs font-bold text-slate-400">วางนิ้วชี้ซ้ายบน F และนิ้วชี้ขวาบน J (ปุ่มมีขีดนูนให้คลำหา) ไม่ต้องมองแป้น</p>}
            <div className="rounded-2xl bg-slate-800 px-3 py-2 text-sm font-bold text-cyan-200">คีย์ใหม่: {keyHints.join(' • ')}</div>
            <p className="text-xs text-slate-400">ผิดไม่เป็นไร แค่เสียคอมโบ • ถ้าเกราะหมดจะเป็น “ซ่อมสถานี” ลองใหม่ได้เสมอ</p>
            <p className="text-base font-black text-amber-300 animate-pulse">กด ENTER เพื่อเริ่ม • ESC เพื่อออก</p>
          </div>
        </div>
      )}
      {hud.paused && (
        <div className="absolute inset-0 bg-slate-950/85 flex items-center justify-center">
          <div className="rounded-3xl bg-slate-900 border-2 border-slate-500 p-6 text-center space-y-2">
            <p className="text-2xl font-black">⏸ พักเกม</p>
            <p className="text-sm font-bold text-slate-300">ENTER = เล่นต่อ • Q = ออกจากภารกิจ</p>
          </div>
        </div>
      )}
      {hud.phase === 'debrief' && (
        <div className="absolute inset-0 bg-slate-950/70 flex items-center justify-center">
          <p className="text-2xl font-black px-6 py-4 rounded-3xl bg-slate-900 border-2 border-emerald-400">{hud.banner}</p>
        </div>
      )}
      {hud.fatal && (
        <div className="absolute inset-0 bg-slate-950 flex items-center justify-center p-6">
          <div className="max-w-md text-center space-y-3">
            <p className="text-4xl">⚠️</p>
            <p className="text-sm font-bold text-rose-200">{hud.fatal}</p>
            <button type="button" onClick={props.onExit} className="px-5 py-2 rounded-2xl bg-slate-700 text-sm font-black cursor-pointer">
              กลับ
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
