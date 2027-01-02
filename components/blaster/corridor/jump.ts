/* กระโดดออกหน้าต่าง: วิ่งถึงมุม → พิมพ์ JUMP → กระจกแตก ลอยในอวกาศ → ลงทางเดินถัดไป */
import { sfx } from './jump-sfx'

const RUN_SPEED = 8, WAIT = 4, FLIGHT = 4

export function createJump(THREE: any, scene: any, host: HTMLElement | null, { P, H, L, doors, radius, onBreak, onBonus, sound }: any) {
  const play = (f: () => void) => { if (sound()) f() }
  const dir = (a: number) => new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))
  const ease = (v: number) => { const c = Math.max(0, Math.min(1, v)); return c * c * (3 - 2 * c) }
  const mesh = (geo: any, color: number, opacity = 1) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, opacity, transparent: opacity < 1, side: THREE.DoubleSide, fog: false }))

  const space = new THREE.Group(); space.visible = false; scene.add(space)
  const pts = new Float32Array(3600)
  for (let i = 0; i < 1200; i++) {
    const v = new THREE.Vector3().randomDirection().multiplyScalar(55 + Math.random() * 25)
    pts.set([v.x, v.y, v.z], i * 3)
  }
  const stars = new THREE.BufferGeometry(); stars.setAttribute('position', new THREE.BufferAttribute(pts, 3))
  space.add(new THREE.Points(stars, new THREE.PointsMaterial({ color: 0xffffff, size: 0.35, fog: false })))
  const planet = new THREE.Group(); space.add(planet)
  planet.add(mesh(new THREE.SphereGeometry(9, 32, 24), 0x2563eb))
  const ring = mesh(new THREE.TorusGeometry(13, 0.5, 8, 64), 0xfbbf24); ring.rotation.x = 1.3; planet.add(ring)

  const pane = new THREE.Group(); pane.visible = false; scene.add(pane)
  const glass = mesh(new THREE.PlaneGeometry(4.6, 2.8), 0x7dd3fc, 0.35); pane.add(glass)
  for (const [w, h, x, y] of [[4.9, 0.16, 0, 1.45], [4.9, 0.16, 0, -1.45], [0.16, 2.9, 2.38, 0], [0.16, 2.9, -2.38, 0]]) {
    const f = mesh(new THREE.PlaneGeometry(w, h), 0x38bdf8); f.position.set(x, y, 0.02); pane.add(f)
  }
  const shards = Array.from({ length: 40 }, () => {
    const m = mesh(new THREE.CircleGeometry(0.12 + Math.random() * 0.22, 3), 0xbae6fd, 0.8)
    m.visible = false; scene.add(m)
    return { m, v: new THREE.Vector3() }
  })

  // ช่องลงท่อที่พื้น
  const hatch = new THREE.Group(); hatch.visible = false; scene.add(hatch)
  const hole = mesh(new THREE.PlaneGeometry(3, 3), 0x000000); hole.rotation.x = -Math.PI / 2; hatch.add(hole)
  const rim = mesh(new THREE.RingGeometry(2.1, 2.35, 4), 0xfbbf24); rim.rotation.set(-Math.PI / 2, 0, Math.PI / 4); rim.position.y = 0.02; hatch.add(rim)
  // ท่อสไลด์ วางไว้ใต้ยาน มีวงไฟนีออนวิ่งผ่าน
  const tube = new THREE.Group(); tube.visible = false; scene.add(tube)
  const wall = mesh(new THREE.CylinderGeometry(2.4, 2.4, 90, 24, 1, true), 0x0b1730); wall.rotation.x = Math.PI / 2; wall.position.z = -35; tube.add(wall)
  for (let k = 0; k < 24; k++) {
    const r = mesh(new THREE.TorusGeometry(2.3, 0.07, 8, 32), [0x22d3ee, 0xa855f7, 0xfbbf24][k % 3]); r.position.z = 6 - k * 3.4; tube.add(r)
  }

  let last: boolean | null = null
  let J: any = null
  const text = (html: string) => { if (J?.el) J.el.innerHTML = html }
  const prompt = () => text(`พิมพ์เพื่อ${J.slide ? 'สไลด์' : 'กระโดด'}<br>` + [...J.word].map((c, k) => `<span style="font-size:52px;color:${k < J.n ? '#34d399' : k === J.n ? '#fbbf24' : '#fff'}">${c}</span>`).join(' '))
  const end = () => {
    J?.el?.remove()
    space.visible = pane.visible = hatch.visible = tube.visible = false
    J?.fade?.remove()
    shards.forEach((s) => (s.m.visible = false))
    J = null
  }

  return {
    get active() { return !!J },
    /** กระโดดตอนจบคลื่นที่ 1 และก่อนเจอบอส */
    wants: (i: number) => i % 2 === 1,
    start(i: number, from: any) {
      end()
      const out = dir(H[i]).negate()
      const a = P[i].clone(); a.y = from.y
      const b = a.clone().addScaledVector(dir(H[i]), radius)
      const side = H[i] + Math.PI
      const turn = Math.atan2(Math.sin(side - H[i - 1]), Math.cos(side - H[i - 1]))
      const run = Math.max(1.5, from.distanceTo(a) / RUN_SPEED)
      J = { i, n: 0, step: 0, foot: 0, ready: false, leapt: false, spaced: false, from: from.clone(), a, b, run, turn, broke: false,
        c1: a.clone().addScaledVector(out, 20).setY(a.y + 2), c2: a.clone().addScaledVector(out, 16).setY(a.y + 7) }
      pane.position.copy(a).addScaledVector(out, 2.95); pane.position.y = a.y
      pane.rotation.y = H[i]; pane.visible = true
      space.position.copy(a); space.visible = true
      planet.position.copy(out).multiplyScalar(48).setY(6)
      // ครั้งแรกสุ่ม ครั้งต่อไปสลับกัน
      J.slide = last = last === null ? Math.random() < 0.5 : !last
      J.word = J.slide ? 'SLIDE' : 'JUMP'
      if (J.slide) {
        J.turn = Math.atan2(Math.sin(H[i] - H[i - 1]), Math.cos(H[i] - H[i - 1]))
        pane.visible = space.visible = false
        hatch.position.copy(a); hatch.position.y = a.y - 1.72; hatch.visible = true
        tube.position.copy(a); tube.position.y = a.y - 40; tube.rotation.y = H[i]
      }
      if (host) {
        J.el = document.createElement('div')
        J.el.style.cssText = 'position:absolute;left:50%;top:16%;transform:translateX(-50%);z-index:20;text-align:center;font-weight:900;color:#fff;font-size:20px;text-shadow:0 2px 8px #000;white-space:nowrap;pointer-events:none'
        host.appendChild(J.el); prompt()
      }
      return run + WAIT + FLIGHT
    },
    key(code: string) {
      if (!J || J.n >= J.word.length) return false
      if (code !== 'Key' + J.word[J.n]) return code.startsWith('Key')
      J.n++; prompt(); play(() => sfx.key(J.n))
      if (J.n === J.word.length) { onBonus(); text('<span style="color:#34d399;font-size:34px">ยอดเยี่ยม! +200</span>') }
      return true
    },
    /** คืนเวลาที่เหลือของช่วงเดิน */
    update(left: number, rig: any, dt: number) {
      const i = J.i, runLeft = left - WAIT - FLIGHT
      if (runLeft > 0) {
        const t = 1 - runLeft / J.run
        J.step -= dt
        if (J.step <= 0 && t < 0.95) { J.step = 0.3; const l = J.foot++ % 2 === 0; play(() => sfx.step(l)) }
        rig.position.lerpVectors(J.from, J.a, ease(t))
        rig.rotation.y = H[i - 1] + J.turn * ease((t - 0.6) / 0.4)
      } else if (left > FLIGHT && J.n < J.word.length) {
        rig.position.copy(J.a); rig.rotation.y = H[i - 1] + J.turn
        if (!J.ready) { J.ready = true; play(sfx.ready) }
      } else {
        left = Math.min(left, FLIGHT)
        const t = Math.max(0, Math.min(1, 1 - left / FLIGHT)), u = 1 - t, s = ease(t)
        if (J.slide) {
          if (!J.leapt) { J.leapt = true; text(''); play(sfx.slide) }
          if (!J.fade && host) {
            J.fade = document.createElement('div')
            J.fade.style.cssText = 'position:absolute;inset:0;background:#000;z-index:15;pointer-events:none;opacity:0'
            host.appendChild(J.fade)
          }
          // มืดชั่วครู่ตอนสลับฉาก
          if (J.fade) J.fade.style.opacity = String(Math.max(0, 1 - Math.min(Math.abs(t - 0.15), Math.abs(t - 0.85)) / 0.06))
          rig.rotation.order = 'YXZ'
          rig.rotation.y = H[i]
          if (t < 0.15) { const k = t / 0.15; rig.position.copy(J.a); rig.position.y -= 3 * k * k; rig.rotation.x = -0.6 * ease(k) }
          else if (t < 0.85) {
            const k = (t - 0.15) / 0.7
            tube.visible = true; hatch.visible = false
            rig.position.copy(tube.position).addScaledVector(dir(H[i]), 70 * k * k * 0.5 + 35 * k)
            rig.position.addScaledVector(dir(H[i] - Math.PI / 2), Math.sin(k * 9) * 0.7)
            rig.position.y += Math.cos(k * 7) * 0.4
            rig.rotation.x = -0.12
          } else {
            const k = (t - 0.85) / 0.15
            tube.visible = false
            rig.position.copy(J.b); rig.position.y += 1.5 * (1 - k * k); rig.rotation.x = -0.25 * (1 - k)
          }
        } else {
        if (J.n < J.word.length) text('')
        if (!J.leapt) { J.leapt = true; play(sfx.leap) }
        if (t > 0.3 && !J.spaced) { J.spaced = true; play(sfx.space) }
        rig.position.copy(J.a).multiplyScalar((1 - s) ** 3)
          .addScaledVector(J.c1, 3 * (1 - s) ** 2 * s).addScaledVector(J.c2, 3 * (1 - s) * s * s).addScaledVector(J.b, s ** 3)
        rig.rotation.y = H[i - 1] + J.turn + (J.turn > 0 ? 1 : -1) * Math.PI * ease((t - 0.35) / 0.45)
        if (t > 0.3 && u > 0) text('')
        if (!J.broke && rig.position.distanceTo(J.a) > 2.4) {
          J.broke = true; glass.visible = false; onBreak(); play(sfx.glass)
          const out = dir(H[i]).negate()
          shards.forEach(({ m, v }) => {
            m.position.copy(pane.position); m.position.x += (Math.random() - 0.5) * 3; m.position.y += (Math.random() - 0.5) * 2; m.position.z += (Math.random() - 0.5) * 3
            v.randomDirection().multiplyScalar(3).addScaledVector(out, 4 + Math.random() * 4); m.visible = true
          })
        }
        }
      }
      if (J.broke) shards.forEach(({ m, v }) => { m.position.addScaledVector(v, dt); m.rotation.x += dt * 5; m.rotation.y += dt * 3 })
      planet.rotation.y += dt * 0.2
      const far = rig.position.distanceTo(P[i - 1])
      for (const d of doors) if (d.leg === i - 1) d.d.position.x = d.side * (1.5 + 3 * Math.max(0, Math.min(1, (far - (L - 14)) / 6)))
      return left
    },
    end(rig: any) {
      if (!J) return
      rig.position.copy(J.b); rig.rotation.set(0, H[J.i], 0)
      play(sfx.land)
      end(); glass.visible = true
    },
  }
}
