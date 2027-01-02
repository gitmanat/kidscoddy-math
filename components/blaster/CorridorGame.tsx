'use client'

/** ด่านฝึกพิมพ์แบบ FPS: เดินลุยยานอวกาศ (ฉบับสมบูรณ์ — แก้ laser ค้าง, ลบคู่หู, robot เป็นศัตรู) */
import { useEffect, useRef, useState } from 'react'
import { CODE2KEY, KEY_FINGER, codexText, mixFor, patternFor, wordsFor, type SortieStats } from '@/lib/blaster/content'
import type { BlasterGameProps } from './BlasterGame'
import CorridorHud from './corridor/CorridorHud'
import { createAdaptive } from './corridor/adaptive'
import { LEFT, TH, thaiLabel } from './corridor/thai'
import { createAudio } from './corridor/audio'
import { createBoss } from './corridor/boss'
import { createPost } from './corridor/post'
import { createWeapons } from './corridor/weapons'
import { createWorld } from './corridor/world'
import { createComboFx, tierOf, TIER_COLOR } from './corridor/combo-fx'
import { sfx } from './corridor/jump-sfx'
import { createEmergency } from './corridor/emergency'
import { createJump } from './corridor/jump'
import { setupMath } from './corridor/math-cards'
import { spaceStation } from './corridor/space-station'
import { HUD0, RANKS, ROOMS, SKINS, daily, loadSave, storeSave, today } from './corridor/config'
import { translate } from './corridor/dict'
import { createRobotFactory } from './corridor/enemies'

/* ความเร็วเดินเปลี่ยนด่าน (หน่วย/วินาที) และเวลาเลี้ยว (วินาที) */
const WALK_SPEED = 3.8
const TURN_RADIUS = 5 // เริ่มโค้งก่อนถึงมุมกี่หน่วย
/** เดินสม่ำเสมอ เร่งและผ่อนเฉพาะช่วงต้นและปลาย */
const cruise = (t: number) => {
  const x = Math.min(1, Math.max(0, t)), r = 0.12
  return (x < r ? (x * x) / (2 * r) : x > 1 - r ? 1 - r - ((1 - x) * (1 - x)) / (2 * r) : x - r / 2) / (1 - r)
}

export default function CorridorGame(props: BlasterGameProps & { vocab?: { en: string; th: string }[]; recall?: boolean; onMissed?: (words: string[]) => void; thai?: boolean }) {
  const cfg = props.sector
  const pr = useRef(props)
  pr.current = props
  const mount = useRef<HTMLDivElement>(null)
  const layer = useRef<HTMLDivElement>(null)
  const [hud, setHud] = useState(HUD0)
  const toggleReload = useRef(() => {})

  useEffect(() => {
    let dead = false
    let cleanup = () => {}
    let h = { ...HUD0 }
    const patch = (p: Partial<typeof HUD0>) => { h = { ...h, ...p }; setHud(h) }
    const save = loadSave()
    patch({ save })
    let leave = () => {}
    toggleReload.current = () => {
      if (h.phase !== 'ready') return
      save.reload = !save.reload
      storeSave(save)
      patch({ save: { ...save } })
    }

    ;(async () => {
      let THREE: any, renderer: any
      try {
        THREE = await import('three')
        if (dead) return
        renderer = new THREE.WebGLRenderer({ antialias: true })
      } catch {
        patch({ fatal: 'เปิดภาพ 3D ไม่ได้ ตรวจว่าติดตั้ง three แล้ว และเบราว์เซอร์รองรับ WebGL' })
        return
      }
      const el = mount.current!, over = layer.current!
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.25))
      renderer.shadowMap.enabled = true
      renderer.shadowMap.type = THREE.PCFSoftShadowMap
      el.appendChild(renderer.domElement)
      const scene = new THREE.Scene()
      scene.background = new THREE.Color(0x070b12)
      scene.fog = new THREE.Fog(0x070b12, 8, 34)
      const cam = new THREE.PerspectiveCamera(68, 1, 0.05, 60)
      cam.rotation.order = 'YXZ'
      scene.add(cam)
      const resize = () => {
        renderer.setSize(el.clientWidth || 1, el.clientHeight || 1)
        cam.aspect = (el.clientWidth || 1) / (el.clientHeight || 1)
        cam.updateProjectionMatrix()
      }
      resize()
      scene.add(new THREE.HemisphereLight(0xbcd4ff, 0x1a1f2b, 1.5))
      const sun = new THREE.DirectionalLight(0xffffff, 1.2)
      sun.position.set(1, 3, 2)
      scene.add(sun)

      const { composer, bloom, lens, fit } = await createPost({ THREE, renderer, scene, cam, el, resize })
      if (dead) return
      window.addEventListener('resize', fit)
      const { mat, glow, box, texCache, ribM, L, legGroups, H, fwd, P, doors, dust, dustGeo, dustMat, shaftGroup, shaftMat } = createWorld({ THREE, scene, renderer, cfg })
      if ((cfg as any).outdoor) spaceStation(THREE, scene, { legGroups, L, theme: (cfg as any).theme })
      const math = setupMath(THREE, renderer.domElement.parentElement, { legGroups, L, cfg })
      const comboFx = createComboFx(renderer.domElement, () => !!pr.current.reduceMotion)
      const emergency = createEmergency(renderer.domElement, {
        sound: () => !!pr.current.sound, calm: () => !!pr.current.reduceMotion,
        off: (cfg as any).theme === undefined && (cfg.no <= 6 || (cfg.no >= 300 && cfg.no < 306)), // บทพิมพ์ 6 บทแรกให้นิ่งไว้
        shake: () => { S.shake = 0.6 },
        onSurvive: () => { S.score += 150; beep(990, 0.2, 'square', 0.04) },
      })
      const jump = createJump(THREE, scene, renderer.domElement.parentElement, {
        P, H, L, doors, radius: TURN_RADIUS,
        sound: () => !!pr.current.sound,
        onBreak: () => { S.shake = 0.7 },
        onBonus: () => { S.score += 200; beep(1200, 0.15, 'square', 0.04) },
      })
      const rig = new THREE.Group(), arena = new THREE.Group()
      scene.add(rig, arena)
      rig.add(cam)
      const lamp = new THREE.PointLight(0x9fc4ff, 8, 18)
      lamp.position.set(0, 1.6, -5)
      const flash = new THREE.PointLight(0x66ddff, 0, 8)
      flash.position.set(0, -0.2, -1.2)
      const rim = new THREE.PointLight(0xffd2a8, 14, 16)
      rim.position.set(0, 1.4, -10)
      const keyLight = new THREE.SpotLight(0xdbeafe, 26, 26, Math.PI / 4, 0.55, 1.2)
      keyLight.position.set(0, 3.6, -2.5)
      keyLight.target.position.set(0, -1.7, -11)
      keyLight.castShadow = true
      keyLight.shadow.mapSize.set(1024, 1024)
      keyLight.shadow.camera.near = 1
      keyLight.shadow.camera.far = 26
      keyLight.shadow.bias = -0.0005
      rig.add(lamp, flash, rim, keyLight, keyLight.target)

      const gun = Number(localStorage.getItem('corridor-gun') || 0)
      const bag: number[] = []
      const nextType = () => { if (!bag.length) bag.push(...[0, 1, 2, 4, 5, 6].sort(() => Math.random() - 0.5)); return bag.pop()! }
      const weapons = createWeapons({ THREE, scene, cam, box, mat, glow, ribM })
      const { guns, muzzle, muzzleFlashes, spawnDecal, ejectShell } = weapons
      /* โหลดโมเดล GLTF */
      const lib: Record<string, any> = {}
      let cloneSkin: any = null
      patch({ toast: 'กำลังโหลดโมเดล…' })
      try {
        const { GLTFLoader } = await import('three/examples/jsm/loaders/GLTFLoader.js')
        cloneSkin = (await import('three/examples/jsm/utils/SkeletonUtils.js')).clone
        const loader = new GLTFLoader()
        const names = ['robot', 'George', 'Leela', 'Mike', 'Stan', 'Enemy_EyeDrone', 'Enemy_QuadShell', 'Enemy_Trilobite', 'Gun_Pistol', 'Gun_Rifle', 'Gun_Sniper']
        await Promise.all(names.map(async (nm) => {
          try { lib[nm] = await loader.loadAsync(`/models/blaster/${nm}.glb`) } catch (e) { console.warn(`โหลด ${nm}.glb ไม่ได้ ใช้ตัวสำรองแทน`, e) }
        }))
      } catch (e) { console.warn('โหลดตัวอ่าน GLTF ไม่ได้', e) }
      if (dead) return
      patch({ toast: '' })

      const model = (nm: string, height: number, center = false) => {
        const src = lib[nm]
        if (!src) return null
        const m = cloneSkin(src.scene)
        m.updateMatrixWorld(true)
        const bb = new THREE.Box3().setFromObject(m)
        const k = height / (bb.max.y - bb.min.y)
        m.scale.multiplyScalar(k)
        m.position.y = -k * (center ? (bb.min.y + bb.max.y) / 2 : bb.min.y)
        m.traverse((c: any) => {
          if (c.isMesh) {
            c.frustumCulled = false
            c.castShadow = true
            c.receiveShadow = true
          }
        })
        const mixer = new THREE.AnimationMixer(m)
        const acts: any = Object.fromEntries(src.animations.map((a: any) => [a.name.replace(/.*\|/, ''), mixer.clipAction(a)]))
        const g = new THREE.Group()
        g.add(m)
        return { g, mixer, acts }
      }

      weapons.attachModels(lib)

      /* ★ ลบคู่หู (pal) + buddy ออกทั้งหมด — robot model จะกลายเป็นศัตรูแทน */
      const robot = createRobotFactory({ THREE, box, mat, glow, ribM, model, sectorNo: cfg.no })
      type Bot = { voice: { set(x: number, z: number): void; stop(): void } | null; g: any; legs: any[]; mixer: any; acts: any; vx: number; type: number; label: HTMLElement; text: string; pos: number; x: number; t: number; hit: number; fire: number; charge: any; punched: boolean; hint?: boolean; enter: number; side: number; ez: number }
      const S = {
        phase: 'ready', paused: false, t: 0, play: 0, stage: 0, spawned: 0, done: 0, next: 0, walk: 0, hp: 15, combo: 0, max: 0, score: 0,
        hits: 0, typo: 0, miss: 0, cleared: 0, keys: {} as Record<string, { h: number; m: number }>,
        bots: [] as Bot[], target: null as Bot | null, shake: 0, yaw: 0, pitch: 0, recoil: [0, 0], draw: 0, fovKick: 0,
        fx: [] as { o: any; v: any; life: number; mixer?: any }[],
        ammo: 30, reload: 0, speed: 0, gait: 0, from: new THREE.Vector3(), walkT: 0, dark: 0, boost: 0, beat: 0, step: 0,
        hitStop: 0,
        missed: new Set<string>(),
        punch: 0, streak: 0, bestStreak: 0, fever: 0, phase2: false, trans: 0, volley: 0, bulletHits: 0,
        recoilV: [0, 0],
        slowMo: 0,
        slowFactor: 1,
        dmgNums: [] as { el: HTMLElement; pos: any; life: number; vy: number }[],
      }
      const stages = cfg.stages!
      const adaptive = createAdaptive()

      const audio = createAudio(() => pr.current.sound)
      const { blast, beep, note, voice } = audio
      const stat = (k: string, ok: boolean) => {
        const e = (S.keys[k] ||= { h: 0, m: 0 })
        if (ok) e.h++
        else e.m++
      }

      /* ★ Pool DOM damage numbers */
      const dmgPool: HTMLElement[] = []
      for (let i = 0; i < 12; i++) {
        const el = document.createElement('div')
        el.style.cssText = `
          position:absolute; left:0; top:0; pointer-events:none;
          font:900 22px/1 ui-monospace,monospace;
          transform:translate(-50%,-50%); will-change:transform,opacity;
          opacity:0; display:none;
        `
        over.appendChild(el)
        dmgPool.push(el)
      }
      let dmgPoolIdx = 0
      const spawnDmgNum = (worldPos: any, text: string, color: string) => {
        if (pr.current.reduceMotion) return
        const el = dmgPool[dmgPoolIdx++ % dmgPool.length]
        el.textContent = text
        el.style.color = color
        el.style.textShadow = `0 2px 8px #000, 0 0 12px ${color}`
        el.style.display = 'block'
        S.dmgNums.push({ el, pos: worldPos.clone(), life: 0.7, vy: 2.2 })
      }
      const spawnComboPopup = (n: number) => {
        if (pr.current.reduceMotion || n < 5) return
        const el = document.createElement('div')
        el.textContent = `COMBO ×${n}`
        el.style.cssText = `
          position:absolute; left:50%; top:32%; pointer-events:none;
          font:900 42px/1 ui-monospace,monospace; color:#ffd54a;
          text-shadow:0 0 20px #ffd54a,0 4px 12px #000;
          transform:translate(-50%,-50%); will-change:transform,opacity;
        `
        over.appendChild(el)
        el.animate([
          { transform: 'translate(-50%,-50%) scale(0.5)', opacity: 0 },
          { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.25 },
          { transform: 'translate(-50%,-58%) scale(1)', opacity: 0 },
        ], { duration: 900, easing: 'cubic-bezier(.22,1.5,.36,1)' })
          .onfinish = () => el.remove()
      }

      /* ★ FIX: ล้าง laser ทั้งหมด (helper) */
      const clearLasers = () => {
        for (const b of S.bots) {
          if (b.charge?.userData?.laser) {
            const laser = b.charge.userData.laser
            laser.removeFromParent()
            laser.geometry?.dispose()
            laser.material?.dispose()
            b.charge.userData.laser = null
          }
        }
      }

      const popup = (text: string, color: string) => {
        if (pr.current.reduceMotion) return
        const el = document.createElement('div')
        el.textContent = text
        el.style.cssText = `position:absolute;left:50%;top:40%;font:900 38px/1 ui-monospace,monospace;color:${color};text-shadow:0 0 20px ${color},0 4px 12px #000;white-space:nowrap`
        over.appendChild(el)
        el.animate([
          { transform: 'translate(-50%,-50%) scale(1.5)', opacity: 0 },
          { transform: 'translate(-50%,-50%) scale(1)', opacity: 1, offset: 0.2 },
          { transform: 'translate(-50%,-80%) scale(1)', opacity: 0 },
        ], { duration: 1100 }).onfinish = () => el.remove()
      }
      const breakStreak = () => {
        S.streak = 0; S.fever = 0
        patch({ streak: 0, fever: false })
      }
      const addKill = () => {
        S.streak++
        S.bestStreak = Math.max(S.bestStreak, S.streak)
        const call = ({ 2: 'DOUBLE KILL', 3: 'TRIPLE KILL', 8: 'UNSTOPPABLE', 12: 'LEGENDARY' } as Record<number, string>)[S.streak]
        if (call) popup(call, '#ff8a5c')
        if (S.fever > 0) S.fever = Math.min(10, S.fever + 1.5)
        else if (S.streak >= 5 && S.streak % 5 === 0) {
          S.fever = 8
          popup('FEVER MODE ×3', '#ff4fd8')
          ;[440, 554, 659, 880].forEach((f, i) => setTimeout(() => !dead && beep(f, 0.25, 'square', 0.06), i * 70))
        }
        patch({ streak: S.streak, fever: S.fever > 0 })
      }
      const paint = () => {
        if (!S.target || !S.bots.includes(S.target)) S.target = [...S.bots].sort((a, b) => b.g.position.z - a.g.position.z)[0] || null
        for (const b of S.bots) {
          const on = b === S.target
          b.label.className = `absolute left-0 top-0 flex gap-0.5 px-3 py-1 rounded-lg border-2 bg-slate-950/90 text-3xl font-black uppercase whitespace-nowrap ${on ? 'cg-lock border-amber-300 z-10' : 'border-slate-500 opacity-80'}`
          if (pr.current.thai) { thaiLabel(b.label, b.text, b.pos, on); continue }
          b.label.replaceChildren(...[...b.text].map((c, i) => {
            const s = document.createElement('span')
            s.textContent = pr.current.recall && i > 0 && i >= b.pos && !(b.hint && i === b.pos) ? '•' : c
            s.className = i < b.pos ? 'text-emerald-400' : on && i === b.pos ? 'bg-amber-300 text-slate-900 rounded px-1' : 'text-white'
          // ช่องว่างใน flex จะหดเหลือ 0 จึงกำหนดความกว้างเอง และโชว์ ␣ เมื่อถึงตาต้องกด Space
          if (c === ' ') { s.textContent = on && i === b.pos ? '␣' : ''; s.className += ' inline-block min-w-[0.6em] text-center' }
            return s
          }))
        }
        const dict: { en: string; th: string }[] = [...(pr.current.vocab ?? []), ...((pr.current as any).bossLines ?? [])]
        const v = dict.find((w) => w.en === S.target?.text)
        // ด่านตลุยศัพท์: คำแปลอยู่ใต้คำเป้าหมาย ไม่ใช้กรอบมุมบนซ้าย
        const inline = !!(cfg as any).outdoor
        if (inline && v && S.target && !(pr.current as any).revealAfter) {
          const t = document.createElement('span')
          t.textContent = v.th
          t.className = 'absolute left-1/2 top-full -translate-x-1/2 mt-1 px-2 rounded-md bg-slate-950/90 text-xl font-bold normal-case text-amber-200 whitespace-nowrap'
          S.target.label.appendChild(t)
        }
        const found = pr.current.thai ? [] : v ? [{ en: pr.current.recall ? '?' : v.en, th: v.th }] : S.target ? translate(S.target.text, S.target.type === 3) : []
        // ด่านตลุยศัพท์: กรอบซ้ายบนแสดงคำล่าสุดที่ยิงล้ม + คำที่กำลังพิมพ์ ตลอดเวลา
        const last = inline ? (S as any).last : null
        const panel = last && !found.some((w: any) => w.en === last.en) ? [last, ...found] : found
        if (panel.length) patch({ words: panel })
        patch({ next: S.target && (!pr.current.recall || S.target.pos === 0 || S.target.hint) ? S.target.text[S.target.pos] : '' })
      }
      const isBoss = () => S.stage === stages.length
      const enterStage = (i: number) => {
        S.stage = i; S.spawned = 0; S.done = 0; S.from.copy(rig.position); S.walkT = i ? Math.max(2.5, (rig.position.distanceTo(P[i]) + 0.62 * TURN_RADIUS) / WALK_SPEED) : 0
        S.walk = i ? S.walkT + 0.3 : 2.5; S.speed = 0; S.phase = 'walk'
        S.target = null
        clearBullets()
        /* ★ FIX: ล้าง laser ก่อนเปลี่ยนห้อง */
        clearLasers()
        if (i === stages.length) for (let k = 0; k < 6; k++) setTimeout(() => !dead && beep(700, 0.35, 'sawtooth', 0.05), k * 450)
        if (jump.wants(i) && !pr.current.reduceMotion) S.walk = jump.start(i, S.from)
        else math.show()
        patch({ ...((cfg as any).outdoor ? {} : { words: [] }), phase: 'walk', stage: i, done: 0, total: i === stages.length ? 4 : stages[i].count, next: '', toast: '' })
      }
      /* โหมดคำศัพท์: เวียนคำให้ครบทุกคำก่อนซ้ำ */
      const queue = [...(pr.current.vocab ?? [])].sort(() => Math.random() - 0.5)
      let turn = 0
      const vocabWord = () => queue[turn++ % queue.length].en
      const pickWord = (f: () => string) => (queue.length ? f() : adaptive.pick(f))
      const lines: { en: string; th: string }[] = (pr.current as any).bossLines ?? []
      let line = 0
      const bossWord = () => {
        if (lines.length) return lines[line++ % lines.length].en
        if (queue.length) return vocabWord()
        const words = wordsFor(cfg.keys, 4, 6)
        const pick = () => words[Math.floor(Math.random() * words.length)]
        return words.length > 5 ? pick() + pick() : mixFor(cfg.keys, cfg.newKeys, 8, 10)
      }
      const spawn = () => {
        const boss = isBoss()
        const st = stages[Math.min(S.stage, stages.length - 1)]
        const make = () => {
          if (boss) return bossWord()
          if (queue.length) return vocabWord()
          if (st.kind === 'pattern') return patternFor(cfg.newKeys, st.min, st.max)
          const words = st.kind === 'words' ? wordsFor(cfg.keys, st.min, st.max) : []
          return words.length ? words[Math.floor(Math.random() * words.length)] : mixFor(cfg.keys, cfg.newKeys, st.min, st.max)
        }
        let text = pickWord(make)
        for (let n = 0; n < 20 && S.bots.some((b) => b.text === text); n++) text = pickWord(make)
        /* ★ NEW: เพิ่ม type 6 (robot model) ใน rotation */
        const type = boss ? 3 : nextType()
        const r = robot(type, S.spawned + S.stage)
        const x = boss ? 0 : [-1.6, 0, 1.6][S.spawned % 3]
        r.g.position.set(x, type === 2 ? 0.3 : -1.7, -17)
        arena.add(r.g)
        if (!r.acts) {
          r.g.traverse((c: any) => {
            if (c.isMesh && c.name !== 'shadow') c.castShadow = true
          })
        }
        if (type !== 2 && !r.acts) {
          const sh = new THREE.Mesh(
            new THREE.CircleGeometry(0.65, 24),
            new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: 0.22, depthWrite: false }),
          )
          sh.name = 'shadow'; sh.rotation.x = -Math.PI / 2; sh.position.y = 0.02
          r.g.add(sh)
        }
        const label = document.createElement('div')
        over.appendChild(label)
        S.bots.push({ voice: voice(type, S.spawned + S.stage), ...r, type, label, text, pos: 0, x, t: Math.random() * 6, vx: 0, hit: 0, fire: 2 + Math.random() * 3, charge: null, punched: false, enter: 0, side: 0, ez: 0 })
        S.spawned++
        S.next = S.t + (1.2 + 0.55 * text.length) * (cfg.pace ?? 1) / adaptive.speed()
        const nb = S.bots[S.bots.length - 1]
        const way = [0, -1, 0, 1, 2][S.spawned % 5]
        if (!boss && type === 2) {
          nb.x = S.spawned % 2 ? 1.6 : -1.6
          nb.g.position.x = nb.x * 1.6
        } else if (!boss && way) {
          const side = way === 2 ? 0 : way
          nb.enter = side ? 0.8 : 0.6
          nb.ez = -12
          nb.side = side
          if (side) nb.x = side * 1.9
          nb.g.position.set(side * 3, side ? -1.7 : 1.8, nb.ez)
          if (!side && !pr.current.reduceMotion) S.dark = 1.1
          beep(side ? 220 : 160, 0.5, 'sawtooth', 0.07)
        }
        paint()
      }
      const remove = (b: Bot, explode: boolean) => {
        S.bots = S.bots.filter((x) => x !== b)
        if (explode) { beep(1500, 0.12, 'sine', 0.03) }
        b.label.remove()
        b.voice?.stop()
        /* ★ FIX: ลบ laser ที่ค้างใน arena ด้วย */
        if (b.charge?.userData?.laser) {
          const laser = b.charge.userData.laser
          laser.removeFromParent()
          laser.geometry?.dispose()
          laser.material?.dispose()
          b.charge.userData.laser = null
        }
        b.charge?.removeFromParent()
        b.charge = null
        b.g.getObjectByName('shadow')?.removeFromParent()
        if (explode && b.acts?.Death) {
          b.mixer.stopAllAction()
          b.acts.Death.reset().setLoop(THREE.LoopOnce, 1).play()
          b.acts.Death.clampWhenFinished = true
          S.fx.push({ o: b.g, v: null, life: 1.5, mixer: b.mixer })
        } else if (explode && !b.acts) {
          scene.updateMatrixWorld(true)
          const parts: any[] = []
          b.g.traverse((c: any) => c.isMesh && parts.push(c))
          for (const p of parts) {
            scene.attach(p)
            S.fx.push({ o: p, v: new THREE.Vector3((Math.random() - 0.5) * 5, Math.random() * 4, (Math.random() - 0.5) * 4), life: 0.9 })
          }
          b.g.removeFromParent()
        } else {
          if (explode) for (let k = 0; k < 16; k++) {
            const o = box(scene, glow(k % 2 ? 0xffb02e : 0x35d6ff), 0.06, 0.06, 0.06)
            b.g.getWorldPosition(o.position)
            S.fx.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * 6, Math.random() * 4, (Math.random() - 0.5) * 6), life: 0.7 })
          }
          b.g.removeFromParent()
        }
        S.done++
        patch({ done: S.done })
      }
      const spawnSparks = (pos: any, dir: any, color: number, count: number) => {
        const baseDir = dir.clone().normalize()
        for (let k = 0; k < count; k++) {
          const o = box(scene, glow(k % 4 === 0 ? 0xffffff : color), 0.045, 0.045, 0.045)
          o.position.copy(pos)
          const v = baseDir.clone().multiplyScalar(-1.5 - Math.random() * 2.5)
          v.x += (Math.random() - 0.5) * 5.5
          v.y += Math.random() * 4.2
          v.z += (Math.random() - 0.5) * 5.5
          S.fx.push({ o, v, life: 0.26 + Math.random() * 0.22 })
        }
      }
      const shoot = (to: any, side: number, kill: boolean) => {
        S.recoil[side] = 1
        S.recoilV[side] = 18
        flash.intensity = 16
        const tier = tierOf(S.combo)
        const color = tier ? TIER_COLOR[tier] : SKINS[save.skin].c[side]
        if (tier && pr.current.sound) sfx.heavy(tier)
        S.punch = Math.max(S.punch, kill ? 1 : 0.45)
        muzzleFlashes[side].mat.color.setHex(color)
        flash.color.setHex(color)
        const mPos = muzzle[side][S.stage % 3]
        const mf = muzzleFlashes[side]
        mf.grp.position.copy(mPos)
        mf.grp.rotation.z = Math.random() * Math.PI * 2
        mf.grp.scale.setScalar(0.75 + Math.random() * 0.55)
        mf.grp.visible = true
        mf.life = 0.075
        mf.mat.opacity = 1
        const from = guns[side].localToWorld(mPos.clone())
        const dir = to.clone().sub(from)
        const beam = new THREE.Mesh(new THREE.CylinderGeometry([0.018, 0.04, 0.01][S.stage % 3] * (1 + tier * 0.7), 0.018 * (1 + tier * 0.7), dir.length(), 6), glow(color))
        beam.position.copy(from).addScaledVector(dir, 0.5)
        beam.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
        scene.add(beam)
        const core = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, dir.length() || 1, 6), glow(0xffffff))
        core.position.copy(from).add(to).multiplyScalar(0.5)
        core.quaternion.copy(beam.quaternion)
        scene.add(core)
        S.fx.push({ o: beam, v: null, life: 0.12 }, { o: core, v: null, life: 0.12 })
        spawnSparks(to, dir, color, kill ? 14 : 6)
        spawnDecal(to, color, kill ? 1.45 : 0.95)
        ejectShell(side, color)
        S.fovKick = Math.min(2, S.fovKick + (kill ? 1.6 : 0.7))
      }
      const finish = (failed: boolean) => {
        S.phase = 'end'
        clearBullets()
        S.bots.forEach((b) => b.voice?.stop())
        /* ★ FIX: ล้าง laser ทั้งหมดตอนจบเกม */
        clearLasers()
        const codex = !failed && cfg.codex ? [cfg.codex] : []
        const out: SortieStats = {
          hits: S.hits, wave_hits: S.hits, concept: 0, typo: S.typo, miss: S.miss, pred_total: 0, pred_correct: 0,
          waves_total: stages.length, waves_cleared: Math.min(S.cleared, stages.length), shield_left: Math.ceil(S.hp / 5), duration_ms: Math.round(S.play * 1000),
          max_combo: S.max, ...({ missed_words: Array.from(S.missed), swept_words: (S as any).swept ?? [] } as any), key_stats: S.keys, codex, practice: pr.current.practice, guide: pr.current.guide,
        }
        const acc = Math.round((S.hits / Math.max(1, S.hits + S.typo)) * 100)
        let rank = failed ? 'C' : acc >= 96 && S.miss === 0 && S.hp >= 12 ? 'S' : acc >= 90 && S.miss <= 2 ? 'A' : acc >= 80 ? 'B' : 'C'
        if (pr.current.practice && rank === 'S') rank = 'A'
        const dailyDone = !failed && daily().ok({ combo: S.max, streak: S.bestStreak, acc })
        if (dailyDone && save.dailyDate !== today()) {
          const y = new Date(); y.setDate(y.getDate() - 1)
          save.days = save.dailyDate === y.toLocaleDateString('en-CA') ? save.days + 1 : 1
          save.dailyDate = today()
        }
        const earned = [!failed && RANKS.indexOf(rank) >= 2 ? 1 : 0, rank === 'S' ? 2 : 0, dailyDone ? 3 : 0].filter((i) => i && !save.unlocked.includes(i))
        save.unlocked = [...save.unlocked, ...earned]
        const old = save.best[cfg.no]
        save.best = { ...save.best, [cfg.no]: { rank: old && RANKS.indexOf(old.rank) > RANKS.indexOf(rank) ? old.rank : rank, score: Math.max(old?.score ?? 0, S.score) } }
        storeSave(save)
        patch({ save: { ...save }, banner: '', fever: false, result: { ...adaptive.finish(S.keys, S.hits), rank, acc, score: S.score, daily: dailyDone, unlocked: earned.map((i) => SKINS[i].name) } })
        let left = false
        pr.current.onMissed?.([...S.missed])
        leave = () => {
          if (left || dead) return
          left = true
          pr.current.onFinish(out, failed, Object.fromEntries(codex.map((c) => [c, codexText(c)])))
        }
        patch({ phase: 'end', next: '', toast: failed ? 'เกราะหมด กลับไปซ่อมชุดเกราะกัน' : 'ยึดยานคืนได้แล้ว!' })
        setTimeout(() => leave(), 8000)
      }
      /* ★ AIM/TOP เพิ่ม index 6 (robot) */
      const AIM = [1.1, 0.8, 0, 1.8, 1, 0.75, 0.85], TOP = [2.6, 1.6, 0.45, 3.2, 2.1, 1.2, 1.6]
      type Bit = { o: any; v: any; life: number; max: number; g: number; grow: number }
      const bits: Bit[] = []
      let shot: { o: any; v: any; life: number } | null = null
      let orbHits = 0
      const chipGeo = new THREE.BoxGeometry(1, 1, 1), ballGeo = new THREE.SphereGeometry(1, 12, 10)
      const sparkM = glow(0xffd36b), chipM = mat(0x7d8798), orbM = glow(0xff4a2a)
      const emit = (pos: any, m: any, count: number, size: number, speed: number, life: number, gravity: number, ball = false, grow = 0) => {
        for (let i = 0; i < count && bits.length < 220; i++) {
          const o = new THREE.Mesh(ball ? ballGeo : chipGeo, ball ? m.clone() : m)
          o.position.copy(pos)
          o.scale.setScalar(size * (0.6 + Math.random() * 0.8))
          arena.add(o)
          bits.push({ o, v: new THREE.Vector3((Math.random() - 0.5) * speed, Math.random() * speed * 0.6, (Math.random() - 0.3) * speed), life, max: life, g: gravity, grow })
        }
      }
      const smokeM = new THREE.MeshBasicMaterial({ color: 0xaab2bd, transparent: true, opacity: 0.7, depthWrite: false })
      const fireM = new THREE.MeshBasicMaterial({ color: 0xff8a2a, transparent: true, opacity: 0.9, depthWrite: false })
      const damage = (b: Bot) => {
        b.hit = 1
        const at = b.g.position.clone()
        at.y += AIM[b.type]
        at.z += 0.35
        emit(at, sparkM, 9, 0.035, 5, 0.35, 9)
        emit(at, chipM, 3, 0.085, 3.5, 0.8, 11)
        emit(at, smokeM, 3, 0.17, 0.9, 0.9, -1.5, true, 1.8)
      }
      const explode = (b: Bot) => {
        const at = b.g.position.clone()
        at.y += AIM[b.type]
        emit(at, fireM, 5, b.type === 3 ? 0.6 : 0.3, 1.6, 0.4, 0, true, 3)
        emit(at, smokeM, 5, 0.25, 1, 1.1, -0.8, true, 1.2)
        const big = tierOf(S.combo) >= 2
        emit(at, sparkM, big ? 60 : 24, big ? 0.07 : 0.045, big ? 13 : 9, 0.6, 10)
        if (big) emit(at, fireM, 8, 0.6, 2.4, 0.5, 0, true, 3)
        S.shake = Math.max(S.shake, b.type === 3 ? 0.6 : 0.2)
      }
      /* ★ FIX: dropShot ล้าง laser ด้วย */
      const dropShot = () => {
        shot?.o.removeFromParent()
        shot = null
        clearLasers()
      }
      const attack = (b: Bot, dt: number) => {
        const p = b.g.position
        b.hit = Math.max(0, b.hit - dt * 5)
        if (b.type === 2) b.g.rotation.z += Math.sin(b.t * 40) * b.hit * 0.3
        else b.g.rotation.x = -b.hit * (b.type === 3 ? 0.07 : 0.2)
        const hurtRatio = b.type === 3 ? S.done / 4 : b.pos / b.text.length
        if (hurtRatio > 0 && Math.random() < dt * (5 + hurtRatio * 12)) emit(p.clone().setY(p.y + AIM[b.type] + 0.2), smokeM, 1, 0.16, 0.5, 1.2, -1.6, true, 1.6)
        if (b.type !== 3 && p.z > -5) {
          p.z += dt * 0.4 * (cfg.speed ?? 1) * (pr.current.practice ? 0.6 : 1)
          if (b.type === 1 || b.type === 5) p.y += Math.sin(Math.min(1, (p.z + 5) / 3) * Math.PI) * 0.7
        }
        const swing = b.acts?.Punch || b.acts?.Attack || b.acts?.Kick
        if (swing && !b.punched && p.z > (b.type === 3 ? -6 : -4)) {
          b.punched = true
          swing.reset().setLoop(THREE.LoopOnce, 1).fadeIn(0.1).play()
        }
        if (b.charge) {
          b.charge.userData.t += dt
          const t = b.charge.userData.t
          b.charge.position.set(p.x, p.y + AIM[b.type], p.z + 0.55)
          b.charge.scale.setScalar(0.04 + t * 0.22)

          /* ★ Laser telegraph */
          if (!b.charge.userData.laser) {
            const geo = new THREE.CylinderGeometry(0.008, 0.008, 1, 6)
            const mat = new THREE.MeshBasicMaterial({
              color: 0xff2a3c, transparent: true, opacity: 0,
              blending: THREE.AdditiveBlending, depthWrite: false,
            })
            const laser = new THREE.Mesh(geo, mat)
            arena.add(laser)
            b.charge.userData.laser = laser
          }
          const laser = b.charge.userData.laser as any
          const target = new THREE.Vector3(0, -0.15, -0.4)
          const dir = target.clone().sub(b.charge.position)
          const len = dir.length()
          laser.scale.y = len
          laser.position.copy(b.charge.position).addScaledVector(dir, 0.5)
          laser.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize())
          laser.material.opacity = Math.min(0.7, (t / 0.8) * 0.7)

          if (t >= 0.8) {
            /* ★ FIX: ลบ laser ก่อนยิงจริง */
            laser.removeFromParent()
            laser.geometry?.dispose()
            laser.material?.dispose()
            b.charge.userData.laser = null
            const to = new THREE.Vector3(0, -0.15, -0.4)
            shot = { o: b.charge, v: to.sub(b.charge.position).divideScalar(1.1), life: 1.1 }
            b.charge = null
            blast(0.3, 2500, 200, 0.2, p.x / 3)
          }
          return
        }
        b.fire -= dt
        if (b.fire <= 0 && !shot && p.z < -6 && p.z > -15 && !S.bots.some((x) => x.charge)) {
          b.fire = b.type === 3 ? 4 : 6 + Math.random() * 4
          b.charge = new THREE.Mesh(ballGeo, orbM)
          b.charge.userData.t = 0
          arena.add(b.charge)
          beep(300, 0.6, 'sawtooth', 0.05)
        }
      }
      const { clearBullets, startPhase2, stepBoss, shootDown } = createBoss({
        THREE, S, pr, patch, arena, ballGeo, glow, emit, sparkM, fireM, blast, beep, dropShot, breakStreak, finish, AIM, isDead: () => dead,
      })
      const stepEffects = (dt: number) => {
        for (let i = bits.length - 1; i >= 0; i--) {
          const q = bits[i]
          q.life -= dt
          q.v.y -= q.g * dt
          q.o.position.addScaledVector(q.v, dt)
          q.o.rotation.x += dt * 9
          if (q.grow) {
            q.o.scale.multiplyScalar(1 + q.grow * dt)
            q.o.material.opacity = Math.max(0, q.life / q.max) * 0.7
          }
          if (q.life <= 0) {
            q.o.removeFromParent()
            if (q.grow) q.o.material.dispose()
            bits.splice(i, 1)
          }
        }
        if (!shot) return
        shot.life -= dt
        shot.o.position.addScaledVector(shot.v, dt)
        shot.o.scale.setScalar(0.2 + Math.sin(S.t * 40) * 0.03)
        emit(shot.o.position, sparkM, 1, 0.03, 0.8, 0.2, 0)
        if (shot.life > 0) return
        dropShot()
        if (S.combo >= 5) {
          emit(new THREE.Vector3(0, -0.1, -1.2), glow(0x35d6ff), 20, 0.025, 4, 0.35, 0)
          beep(1300, 0.25, 'triangle', 0.08)
          return
        }
        S.shake = 0.45
        breakStreak()
        if (!pr.current.practice && ++orbHits % 3 === 0) S.hp = Math.max(0, S.hp - 1)
        blast(0.4, 1200, 60, 0.3)
        patch({ hp: S.hp, hurt: Date.now() })
        if (S.hp <= 0) finish(true)
      }

      const MAG = 30
      const magM = mat(0x2a3140)
      const startReload = () => {
        if (S.reload > 0 || S.ammo >= MAG) return
        S.reload = 0.8
        patch({ reloading: true })
        beep(260, 0.08, 'square', 0.06)
        blast(0.12, 2500, 400, 0.12)
        for (const g of guns) {
          const o = box(scene, magM.clone(), 0.035, 0.1, 0.05)
          g.getWorldPosition(o.position)
          o.position.y -= 0.05
          S.fx.push({ o, v: new THREE.Vector3(0, -0.3, 0), life: 0.5 })
        }
      }
      const refill = () => {
        S.ammo = MAG; S.reload = 0
        patch({ ammo: MAG, reloading: false })
      }

      const type = (k: string) => {
        const b = S.target
        if (!b || S.trans > 0) return
        const want = b.text[b.pos]
        if (S.reload > 0) return
        if (S.ammo <= 0) { beep(900, 0.04, 'square', 0.04); return }
        adaptive.record(k === want, S.play)
        if (k !== want) {
          if (pr.current.vocab) { S.missed.add(b.text); b.hint = true; paint() }
          S.typo++; S.combo = 0; breakStreak(); stat(want, false); beep(120, 0.18, 'sawtooth')
          if (save.reload) S.ammo--
          patch({ ammo: S.ammo })
          patch({ combo: 0, last: { k, ok: false, n: Date.now() } })
          return
        }
        S.hits++; S.combo++
        const mult = S.fever > 0 ? 3 : 1 + Math.min(4, Math.floor(S.streak / 2)) * 0.25
        const pts = Math.round(10 * mult) * (S.boost > 0 ? 2 : 1)
        S.score += pts; S.max = Math.max(S.max, S.combo); stat(k, true)
        const side = (pr.current.thai ? LEFT.includes(k) : KEY_FINGER[k]?.startsWith('L')) ? 0 : 1
        b.pos++
        b.hint = false
        b.g.position.z -= b.type === 3 ? 0.35 : 0.2
        const doneWord = b.pos >= b.text.length
        const isKill = doneWord && !(b.type === 3 && S.done < 3)
        shoot(b.g.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3((Math.random() - 0.5) * 0.2, AIM[b.type], 0)), side, isKill)
        // ยิงล้มแล้วเด้งคำแปลย้ำตรงจุดเดิม แล้วลอยจางหาย
        const meaning = doneWord && (cfg as any).outdoor ? [...(pr.current.vocab ?? []), ...((pr.current as any).bossLines ?? [])].find((w: any) => w.en === b.text) : null
        const host = b.label.parentElement
        if (meaning && host) {
          const r = b.label.getBoundingClientRect(), h = host.getBoundingClientRect()
          const f = document.createElement('div')
          f.textContent = `${meaning.en} = ${meaning.th}`
          f.className = 'absolute z-10 pointer-events-none px-3 py-1 rounded-lg bg-emerald-950/90 border border-emerald-400 text-2xl font-black text-emerald-200 whitespace-nowrap'
          f.style.left = `${r.left - h.left + r.width / 2}px`
          f.style.top = `${r.top - h.top}px`
          host.appendChild(f)
          // คำแปลหล่นลงพื้น เด้งหนึ่งที ค้างไว้แล้วจางหาย
          const dy = pr.current.reduceMotion ? 0 : Math.max(0, h.height * 0.82 - (r.top - h.top))
          const at = (y: number, x = 0) => `translate(calc(-50% + ${x}px), ${y}px)`
          f.animate([
            { transform: at(0), opacity: 1, easing: 'cubic-bezier(.5,0,1,1)' },
            { transform: at(dy), opacity: 1, offset: 0.25, easing: 'ease-out' },
            { transform: at(dy * 0.93), opacity: 1, offset: 0.32, easing: 'ease-in' },
            { transform: at(dy), opacity: 1, offset: 0.39 },
            { transform: at(dy), opacity: 1, offset: 0.85 },
            { transform: at(dy), opacity: 0 },
          ], { duration: 2200 }).onfinish = () => f.remove()
          // จำคำล่าสุดไว้มุมบนซ้าย เผื่อมองไม่ทัน
          const done = { en: meaning.en, th: meaning.th }
          ;(S as any).last = done
          patch({ words: [done] })
        }
        beep(side ? 880 : 660, 0.09, 'square', 0.025)
        blast(0.18, 6000, 250, 0.16, side ? 0.35 : -0.35)
        if (S.combo % 20 === 0) {
          S.boost = 7
          S.hp = Math.min(15, S.hp + 2)
          dropShot()
          emit(new THREE.Vector3(0, -0.3, -2), glow(0xffd54a), 40, 0.03, 7, 0.8, 1)
          ;[523, 659, 784, 1047].forEach((f, i) => setTimeout(() => !dead && beep(f, 0.3, 'triangle', 0.09), i * 90))
          patch({ boost: true, hp: S.hp })
        }
        if (save.reload) S.ammo--
        patch({ ammo: S.ammo })
        damage(b)
        shootDown()

        const isCrit = S.combo > 0 && S.combo % 10 === 0
        // คอมโบครบ 50: คลื่นพลังกวาดหุ่นธรรมดาตัวอื่น (คำที่ถูกกวาดไม่นับว่าพิมพ์ได้)
        if (S.combo > 0 && S.combo % 50 === 0) {
          comboFx.wave()
          popup('POWER WAVE!', '#fff275')
          S.bots.filter((x) => x !== b && x.type !== 3).forEach((x) => {
            const st = S as any
            ;(st.swept ??= []).push(x.text)
            explode(x); remove(x, false); S.done++; S.score += 50
          })
        }
        spawnDmgNum(
          b.g.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, AIM[b.type] + 0.4, 0)),
          isCrit ? 'CRIT!' : `+${pts}`,
          isCrit ? '#ffd54a' : '#35e6ff'
        )
        S.hitStop = Math.max(S.hitStop, isKill ? 0.06 : isCrit ? 0.045 : 0.02)
        if (isKill && S.combo >= 3 && !pr.current.reduceMotion) {
          S.slowMo = 0.18
          S.slowFactor = 0.35
        }

        if (doneWord) {
          explode(b)
          addKill()
          const said = pr.current.vocab && !pr.current.thai ? [{ en: b.text, th: '' }] : []
          if (said.length && pr.current.sound && window.speechSynthesis) {
            const u = new SpeechSynthesisUtterance(said.map((w) => w.en).join(', '))
            u.lang = 'en-US'; u.rate = 0.8
            window.speechSynthesis.cancel()
            window.speechSynthesis.speak(u)
          }
          beep(220, 0.3, 'sawtooth', 0.06)
          blast(0.8, 1600, 60, 0.28)
          if (b.type === 3 && S.done < 3) {
            S.done++; S.shake = 0.35; b.pos = 0; b.text = pickWord(bossWord); b.g.position.z -= 3
            patch({ done: S.done })
            if (S.done === 2) startPhase2(b)
          } else remove(b, true)
        }
        patch({ combo: S.combo, score: S.score, last: { k, ok: true, n: Date.now() } })
        if (S.combo > 0 && S.combo % 5 === 0) spawnComboPopup(S.combo)
        paint()
      }
      const onKey = (e: KeyboardEvent) => {
        if (e.ctrlKey || e.metaKey || e.altKey) return
        if (['Space', 'Enter', 'Escape', 'Slash', 'Quote'].includes(e.code)) e.preventDefault()
        if (e.repeat) return
        if (S.phase === 'ready') {
          if (e.code === 'Escape') pr.current.onExit()
          if (e.code === 'KeyR') toggleReload.current()
          const pick = Number(e.code.replace('Digit', '')) - 1
          if (save.unlocked.includes(pick)) { save.skin = pick; storeSave(save); patch({ save: { ...save } }) }
          if (e.code === 'Enter') {
            audio.start()
            enterStage(0)
          }
          return
        }
        if (S.phase === 'end') { if (e.code === 'Enter') leave(); return }
        if (e.code === 'Escape' || (S.paused && e.code === 'Enter')) { S.paused = !S.paused; patch({ paused: S.paused }); return }
        if (S.paused) { if (e.code === 'KeyQ') pr.current.onExit(); return }
        // เว้นวรรคในก้อนคำ: ถ้าตัวถัดไปคือช่องว่าง Space = พิมพ์ ไม่ใช่เติมกระสุน
        if (e.code === 'Space' && S.phase === 'fight' && S.target?.text[S.target.pos] === ' ') { type(' '); return }
        if (S.phase === 'walk' && jump.key(e.code)) { e.preventDefault(); return }
        if (e.code === 'Space' && (S.phase === 'fight' || S.phase === 'walk')) { startReload(); return }
        const k = pr.current.thai ? TH[e.code]?.[e.shiftKey ? 1 : 0] : CODE2KEY[e.code]
        if (k && S.phase === 'fight') type(k)
      }
      const onBlur = () => { if (S.phase === 'walk' || S.phase === 'fight') { S.paused = true; patch({ paused: true }) } }
      window.addEventListener('keydown', onKey)
      window.addEventListener('blur', onBlur)
      if ((pr.current as any).auto) { audio.start(); enterStage(0) }

      const update = (dt: number) => {
        S.t += dt
        comboFx.update(S.combo)
        emergency.update(dt, S.phase === 'fight', S.stage, S.target?.label)
        S.dark = Math.max(0, S.dark - dt)

        if (S.hitStop > 0) {
          S.hitStop -= dt
          cam.position.x += (Math.random() - 0.5) * 0.004
          cam.position.y += (Math.random() - 0.5) * 0.004
          dust.rotation.y = S.t * 0.01
          return
        }

        dust.rotation.y = S.t * 0.01
        dust.position.z = (S.t * 0.3) % 4
        shaftGroup.rotation.y = Math.sin(S.t * 0.05) * 0.02

        if (S.reload > 0) {
          const before = S.reload
          S.reload -= dt
          if (before > 0.35 && S.reload <= 0.35) blast(0.1, 4000, 800, 0.16)
          if (S.reload <= 0) { refill(); beep(520, 0.07, 'square', 0.07) }
        }
        if (S.boost > 0) {
          S.boost -= dt
          if (S.boost <= 0) patch({ boost: false })
        }
        if (S.fever > 0 && S.phase === 'fight') {
          S.fever -= dt
          if (S.fever <= 0) patch({ fever: false })
        }
        if (S.phase === 'walk' || S.phase === 'fight') {
          const close = Math.max(0, ...S.bots.map((b) => (b.g.position.z + 14) / 11))
          const tension = Math.min(1, Math.max(close, S.hp <= 5 ? 0.85 : 0))
          /* ชั้น 1 พื้นฐาน, ชั้น 2 เร่ง (คอมโบ/ศัตรูใกล้), ชั้น 3 เมโลดี้ (FEVER/บอสเฟส 2) */
          audio.music([1, S.combo >= 8 || tension > 0.4 || isBoss() ? 1 : 0, S.fever > 0 || S.phase2 ? 1 : 0])
          S.beat -= dt
          if (S.beat <= 0) {
            const i = S.step++ % 16
            S.beat += 30 / (96 + 48 * tension + (S.phase2 ? 20 : 0))
            const root = [55, 55, 65.4, 49][Math.floor((S.step % 64) / 16)] * (isBoss() ? 0.84 : 1)
            if (i % 4 === 0) note(0, 120, 0.14, 'sine', 0.11, 0.4)
            if (i % 8 === 0) note(0, root * 2, 1.2, 'triangle', 0.025)
            if (i % 4 !== 1) note(1, root * (i % 8 === 6 ? 3 : 2), 0.16, 'sawtooth', 0.022, 0.6)
            if (i % 2 === 1) note(1, root * 64, 0.035, 'square', 0.006)
            note(2, root * [8, 12, 16, 19.03, 24, 19.03, 16, 12][i % 8], 0.13, 'square', 0.012)
          }
        }
        renderer.toneMappingExposure = 0.8 - 0.55 * Math.min(1, S.dark)
        if (S.phase !== 'end') stepEffects(dt)
        if (S.phase === 'walk') dropShot()
        const nearest = Math.max(-99, ...S.bots.map((b) => b.g.position.z))
        const canGo = S.phase === 'fight' && nearest < -7 && rig.position.distanceTo(P[S.stage]) < L - 23
        S.speed += ((canGo ? 0.9 : 0) - S.speed) * Math.min(1, dt * 1.5)
        if (S.phase === 'fight') {
          rig.position.addScaledVector(fwd(H[S.stage]), S.speed * dt)
          arena.position.copy(rig.position)
        }
        const walking = (S.phase === 'walk' && S.stage > 0) || S.speed > 0.2
        if (walking) {
          const before = S.gait
          S.gait += dt * (S.phase === 'walk' ? 1.4 : 1.2)
          if (Math.floor(before * 1.6) !== Math.floor(S.gait * 1.6)) beep(90, 0.09, 'triangle', 0.07)
        }
        for (const l of legGroups) l.g.visible = Math.abs(l.i - S.stage) <= 1
        if (S.phase === 'walk') {
          S.walk -= dt
          if (jump.active) S.walk = jump.update(S.walk, rig, dt)
          else if (S.stage > 0) {
            const i = S.stage, elapsed = S.walkT + 0.3 - S.walk
            const ease = (v: number) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c) }
            // เดินตรง แล้วโค้งตัดมุม ไปจบในทางเดินใหม่ ไม่ต้องเดินไปชนผนัง
            const dir = (a: number) => new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))
            const a = P[i].clone().addScaledVector(dir(H[i - 1]), -TURN_RADIUS)
            const end = P[i].clone().addScaledVector(dir(H[i]), TURN_RADIUS)
            const straight = S.from.distanceTo(P[i]) - TURN_RADIUS, arc = 1.62 * TURN_RADIUS
            const gone = cruise(elapsed / S.walkT) * (straight + arc)
            if (gone < straight) rig.position.lerpVectors(S.from, a, gone / straight)
            else {
              const t = Math.min(1, (gone - straight) / arc), u = 1 - t
              rig.position.copy(a).multiplyScalar(u * u).addScaledVector(P[i], 2 * u * t).addScaledVector(end, t * t)
            }
            let turn = ease((gone - straight + 1.5) / (arc + 1.5))
            if (pr.current.reduceMotion) { if (gone > straight && rig.rotation.y !== H[i]) S.dark = 0.9; turn = gone > straight ? 1 : 0 }
            rig.rotation.y = H[i - 1] + (H[i] - H[i - 1]) * turn
            const far = rig.position.distanceTo(P[i - 1])
            for (const d of doors) if (d.leg === i - 1) d.d.position.x = d.side * (1.5 + 3 * Math.max(0, Math.min(1, (far - (L - 14)) / 6)))
          }
          if (S.walk <= 0) {
            jump.end(rig)
            arena.position.copy(rig.position); arena.rotation.y = rig.rotation.y
            S.phase = 'fight'; S.next = S.t; patch({ phase: 'fight' })
          }
        }
        if (S.phase === 'fight') {
          S.play += dt
          const boss = isBoss()
          const st = stages[Math.min(S.stage, stages.length - 1)]
          const count = boss ? 1 : st.count
          if (S.spawned < count && S.bots.length < (cfg.maxActive ?? 3) && (S.t >= S.next || !S.bots.length)) spawn()
          let slow = (pr.current.practice ? 0.6 : 1) * (S.boost > 0 ? 0.5 : 1)
          if (S.slowMo > 0) {
            S.slowMo -= dt
            slow *= S.slowFactor
          } else if (S.slowFactor < 0.999) {
            S.slowFactor += (1 - S.slowFactor) * Math.min(1, dt * 8)
            slow *= S.slowFactor
          }
          for (const b of [...S.bots]) {
            const p = b.g.position
            b.t += dt
            const rush = b.type === 1 && p.z > -9 ? 1.5 : b.type === 3 ? 0.75 : 1
            const v = S.trans > 0 ? 0 : 1.15 * adaptive.speed() * (cfg.speed ?? 1) * slow * rush * (b.type === 3 && S.phase2 ? 1.15 : 1)
            p.z += v * dt
            if (b.type === 2) {
              const goal = b.x + Math.sin(b.t * 0.9) * 1.1 + Math.sin(b.t * 2.3) * 0.25
              b.vx += ((goal - p.x) * 7 - b.vx * 2.5) * dt
              p.x += b.vx * dt
              p.y = 0.3 + Math.sin(b.t * 1.7) * 0.3 + Math.sin(b.t * 5) * 0.04
              b.g.rotation.set(0.18, 0, -b.vx * 0.35)
              for (const l of b.legs) l.rotation.y += dt * 45
            } else {
              p.x = b.x * Math.min(1, 0.35 - p.z / 14)
              if (b.type === 4) {
                const u = Math.max(0, Math.min(1, (p.z + 13) / 3.5))
                for (const l of b.legs) {
                  l.o.position.set(l.from[0] + (l.to[0] - l.from[0]) * u, l.from[1] + (l.to[1] - l.from[1]) * u, 0)
                  l.o.rotation.x = u ? 0 : b.t * 8
                  l.o.scale.setScalar(l.to[1] === 1.35 ? 1 - u * 0.4 : Math.max(0.05, u))
                }
              }
              if (b.type === 1 || b.type === 5) {
                const w = b.t * 7 * rush
                for (const l of b.legs) {
                  l.hip.rotation.x = Math.sin(w + l.phase) * 0.45
                  l.knee.rotation.x = Math.max(0, -Math.cos(w + l.phase)) * 0.9
                }
                p.y = -1.7 + Math.abs(Math.sin(w)) * 0.05
              }
            }
            if (b.type === 3 && Math.floor(b.t / 0.5) !== Math.floor((b.t - dt) / 0.5)) {
              beep(85, 0.18, 'triangle', 0.08 + Math.max(0, 1 + p.z / 18) * 0.14)
              if (p.z > -9) S.shake = Math.max(S.shake, 0.12)
            }
            if (b.enter > 0) {
              b.enter -= dt
              const u = Math.min(1, 1 - b.enter / 0.6)
              p.z = b.ez
              if (b.side) p.x = b.side * 3 * (1 - u) + p.x * u
              else p.y = -1.7 + (1 - u * u) * 3.5
              if (b.enter <= 0) {
                const at = new THREE.Vector3(b.side ? b.side * 2.9 : p.x, -1.4, p.z)
                emit(at, smokeM, 8, 0.22, 3, 0.9, -0.5, true, 2)
                emit(at, chipM, 10, 0.1, 5, 0.9, 10)
                emit(at, sparkM, 16, 0.04, 7, 0.5, 9)
                S.shake = b.side ? 0.2 : 0.4
                blast(0.6, 700, 40, 0.4, p.x / 3)
              }
            }
            if (!(b.type === 3 && S.phase2)) attack(b, dt)
            b.mixer?.update(dt * slow * (b.type === 3 ? 1.25 : 1))

            if (p.z > (b.type === 3 ? -3.5 : -2)) {
              S.miss++; S.missed.add((b as Bot).text); S.combo = 0; breakStreak(); S.shake = 0.6
              if (!pr.current.practice) S.hp = Math.max(0, S.hp - (b.type === 3 ? 4 : 1))
              beep(70, 0.45, 'sawtooth', 0.09)
              blast(0.45, 900, 50, 0.3)
              if (b.type === 3) p.z = -14
              else remove(b, true)
              patch({ hp: S.hp, combo: 0, hurt: Date.now() })
              paint()
              if (S.hp <= 0) return finish(true)
            }
          }
          stepBoss(dt)
          if (S.phase !== 'fight') return
          if (S.spawned >= count && !S.bots.length) {
            S.cleared++
            if (boss) finish(false)
            else enterStage(S.stage + 1)
          }
        }
        weapons.step(dt, gun)
        for (const b of S.bots) b.voice?.set(b.g.position.x, b.g.position.z)
        flash.intensity *= Math.max(0, 1 - dt * 14)
        lamp.color.setHex(isBoss() && Math.sin(S.t * 6) > 0 ? 0xff3040 : 0x9fc4ff)
        for (const f of S.fx) f.mixer?.update(dt)
        for (const f of [...S.fx]) {
          f.life -= dt
          if (f.v) { f.v.y -= 10 * dt; f.o.position.addScaledVector(f.v, dt); f.o.rotation.x += dt * 8 }
          if (f.life <= 0) { f.o.removeFromParent(); f.o.geometry?.dispose(); S.fx.splice(S.fx.indexOf(f), 1) }
        }
        const calm = pr.current.reduceMotion
        const tp = S.target && S.bots.includes(S.target) ? S.target.g.position : null
        const ease = Math.min(1, dt * 5)
        S.yaw += ((tp && !calm ? Math.max(-0.38, Math.min(0.38, Math.atan2(-tp.x, -tp.z) * 0.55)) : 0) - S.yaw) * ease
        S.pitch += ((tp && !calm ? Math.max(-0.22, Math.min(0.22, Math.atan2(tp.y + AIM[S.target!.type], -tp.z) * 0.4)) : 0) - S.pitch) * ease
        const bob = walking && !calm ? S.gait * 10 : 0
        S.shake = Math.max(0, S.shake - dt)
        const sh = calm ? 0 : S.shake * 0.25
        cam.position.set(Math.cos(bob / 2) * (bob ? 0.025 : 0) + (Math.random() - 0.5) * sh, Math.sin(bob) * 0.032 + (Math.random() - 0.5) * sh, 0)
        cam.rotation.set(S.pitch, S.yaw, calm ? 0 : Math.sin(bob / 2) * 0.004)
        S.fovKick = Math.max(0, S.fovKick - dt * 11)
        const wantFov = calm ? 68 : 68 + S.fovKick
        if (Math.abs(cam.fov - wantFov) > 0.01) {
          cam.fov += (wantFov - cam.fov) * Math.min(1, dt * 18)
          cam.updateProjectionMatrix()
        }

        for (let i = S.dmgNums.length - 1; i >= 0; i--) {
          const d = S.dmgNums[i]
          d.life -= dt
          d.pos.y += d.vy * dt
          d.vy -= 6 * dt
          const p = d.pos.clone().project(cam)
          d.el.style.transform =
            `translate(${(p.x + 1) * el.clientWidth / 2}px, ${(1 - p.y) * el.clientHeight / 2}px) translate(-50%,-50%) scale(${1 + (0.7 - d.life) * 0.8})`
          d.el.style.opacity = String(Math.min(1, d.life * 2.5))
          if (d.life <= 0) {
            d.el.style.display = 'none'
            d.el.style.opacity = '0'
            S.dmgNums.splice(i, 1)
          }
        }

        const targetDraw = S.phase === 'fight' || S.phase === 'walk' ? 1 : 0
        S.draw += (targetDraw - S.draw) * Math.min(1, dt * 5.5)
        const drawEase = S.draw * S.draw * (3 - 2 * S.draw)
        const aimLocal = S.target && S.bots.includes(S.target) ? cam.worldToLocal(S.target.g.getWorldPosition(new THREE.Vector3())) : null

        guns.forEach((g, i) => {
          const side = i ? 1 : -1
          const k = 180, c = 22
          const x = S.recoil[i], v = S.recoilV[i]
          S.recoilV[i] += (-k * x - c * v) * dt
          S.recoil[i] = Math.max(0, x + S.recoilV[i] * dt)
          const kick = Math.sin(S.recoil[i] * Math.PI * 0.5)
          const handBob = calm ? 0 : Math.sin(S.t * (walking ? 7.5 : 1.4) + i * Math.PI * 0.4)
          const handSway = calm ? 0 : Math.cos(S.t * (walking ? 3.75 : 0.85) + i * 1.4)
          const aimYaw = aimLocal ? Math.atan2(aimLocal.x, -aimLocal.z) : 0
          const aimPitch = aimLocal ? Math.atan2(aimLocal.y, Math.hypot(aimLocal.x, aimLocal.z)) : 0
          const holsterOffset = 1 - drawEase

          g.position.x = side * Math.min(0.42, 0.23 * cam.aspect) + handSway * 0.009 * drawEase
          g.position.y = -0.29 - holsterOffset * 0.36 + handBob * (walking ? 0.018 : 0.006) * drawEase
          g.position.z = -0.5 + holsterOffset * 0.24 + kick * 0.095
          const dip = S.reload > 0 ? Math.sin(Math.PI * (1 - S.reload / 0.8)) : 0
          g.position.y -= dip * 0.1
          g.rotation.x = -dip * 0.55 + 0.04 + holsterOffset * 0.45 - aimPitch * 0.14 + kick * 0.24 + handBob * 0.008
          g.rotation.y = side * 0.05 + aimYaw * 0.18
          g.rotation.z = -side * 0.025 + handSway * 0.018 * drawEase
        })
      }
      const calmLens = () => pr.current.reduceMotion
      const warm = [sparkM, chipM, orbM, smokeM, fireM].map((m) => new THREE.Mesh(ballGeo, m))
      scene.add(...warm)
      renderer.compile(scene, cam)
      scene.remove(...warm)
      let frames = 0, spent = 0
      let last = performance.now(), raf = 0
      const loop = (now: number) => {
        raf = requestAnimationFrame(loop)
        const dt = Math.min(0.05, (now - last) / 1000)
        if (bloom.enabled && !S.paused && S.phase === 'fight') {
          spent += now - last
          if (++frames === 90) {
            if (spent / frames > 24) { bloom.enabled = false; renderer.setPixelRatio(1); composer.setPixelRatio(1); fit() }
            frames = 0; spent = 0
          }
        }
        last = now
        audio.sync(S.paused)
        if (!S.paused) update(dt)
        S.punch *= Math.exp(-dt * 9)
        lens.uniforms.punch.value = calmLens() ? 0 : S.punch
        lens.uniforms.time.value = calmLens() ? 0 : now / 1000
        lens.uniforms.hurt.value = calmLens() ? 0 : Math.min(1, S.shake * 1.4)
        bloom.strength = 0.35 + Math.min(0.25, flash.intensity * 0.02)
        composer.render()
        const used: { x: number; y: number; w: number }[] = []
        const order = [...S.bots].sort((a, b) => (a === S.target ? -1 : b === S.target ? 1 : b.g.position.z - a.g.position.z))
        for (const b of order) {
          const p = b.g.getWorldPosition(new THREE.Vector3())
          p.y = Math.min(1.7, p.y + TOP[b.type])
          p.project(cam)
          b.label.style.display = p.z > 1 ? 'none' : 'flex'
          const w = b.label.offsetWidth, x = (p.x + 1) * el.clientWidth / 2
          let y = Math.max(140, (1 - p.y) * el.clientHeight / 2)
          while (used.some((u) => Math.abs(u.x - x) < (u.w + w) / 2 + 6 && Math.abs(u.y - y) < 54)) y -= 56
          used.push({ x, y, w })
          b.label.style.transform = `translate(${x}px, ${y}px) translate(-50%,-100%)`
        }
      }
      raf = requestAnimationFrame(loop)
      cleanup = () => {
        weapons.dispose()
        cancelAnimationFrame(raf)
        window.removeEventListener('keydown', onKey)
        window.removeEventListener('blur', onBlur)
        window.removeEventListener('resize', fit)
        window.speechSynthesis?.cancel()
        over.replaceChildren()
        dustGeo.dispose()
        dustMat.dispose()
        shaftMat.dispose()
        for (const t of texCache) t.dispose()
        texCache.length = 0
        scene.traverse((c: any) => { c.geometry?.dispose(); c.material?.map?.dispose(); c.material?.dispose() })
        renderer.dispose()
        renderer.domElement.remove()
        audio.close()
      }
    })()
    return () => { dead = true; cleanup() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return <CorridorHud {...props} hud={hud} mount={mount} layer={layer} onToggleReload={() => toggleReload.current()} />
}
