export function createBoss({ THREE, S, pr, patch, arena, ballGeo, glow, emit, sparkM, fireM, blast, beep, dropShot, breakStreak, finish, AIM, isDead }: any) {
      const bulletM = glow(0xff3dbb)
      let bullets: { o: any; a: number; u: number; wait: number }[] = []
      const clearBullets = () => { for (const q of bullets) q.o.removeFromParent(); bullets = [] }
      const startPhase2 = (b: any) => {
        S.phase2 = true; S.trans = 2.4; S.volley = 0.2; S.shake = 0.8; S.punch = 1.5; S.dark = 0.7
        dropShot()
        b.charge?.removeFromParent(); b.charge = null
        b.g.position.z = -13
        b.g.traverse((c: any) => {
          if (!c.isMesh || !c.material?.emissive) return
          c.material = c.material.clone()
          c.material.emissive.setHex(0x8a0828)
        })
        emit(b.g.position.clone().setY(0), fireM, 14, 0.4, 7, 0.9, 0, true, 2)
        blast(1.6, 1800, 40, 0.5)
        ;[110, 147, 196, 294].forEach((f, i) => setTimeout(() => !isDead() && beep(f, 0.5, 'sawtooth', 0.09), i * 220))
        patch({ phase2: true, banner: 'เฟส 2: แกนคลั่ง พิมพ์เพื่อยิงกระสุนเกลียวให้ร่วง' })
      }
      const stepBoss = (dt: number) => {
        if (S.trans > 0) {
          S.trans -= dt
          if (S.trans <= 0) patch({ banner: '' })
          return
        }
        const boss = S.bots.find((b: any) => b.type === 3)
        if (!S.phase2 || !boss) return
        S.volley -= dt
        if (S.volley <= 0) {
          S.volley = 6
          for (let i = 0; i < 18; i++) {
            const o = new THREE.Mesh(ballGeo, bulletM)
            o.scale.setScalar(0.07)
            o.visible = false
            arena.add(o)
            bullets.push({ o, a: (i % 3) * 2.09 + i * 0.35, u: 0, wait: i * 0.09 })
          }
          beep(420, 0.5, 'sawtooth', 0.06)
        }
        const from = boss.g.position
        for (const q of [...bullets]) {
          if (q.wait > 0) { q.wait -= dt; continue }
          q.u += (dt / 3.6) * (pr.current.practice || S.boost > 0 ? 0.6 : 1)
          const r = Math.sin(q.u * Math.PI) * 1.5 + 0.12, ang = q.a + q.u * 5
          q.o.visible = true
          q.o.position.set(from.x * (1 - q.u) + Math.cos(ang) * r, (from.y + AIM[3]) * (1 - q.u) - 0.15 * q.u + Math.sin(ang) * r * 0.6, from.z + (-0.5 - from.z) * q.u)
          if (q.u < 1) continue
          q.o.removeFromParent()
          bullets.splice(bullets.indexOf(q), 1)
          S.shake = Math.max(S.shake, 0.18)
          if (!pr.current.practice && ++S.bulletHits % 6 === 0) {
            S.hp = Math.max(0, S.hp - 1)
            breakStreak()
            patch({ hp: S.hp, hurt: Date.now() })
            if (S.hp <= 0) return finish(true)
          }
        }
      }
      const shootDown = () => {
        for (const q of bullets.filter((x) => x.wait <= 0).sort((x, y) => y.u - x.u).slice(0, 2)) {
          emit(q.o.position, sparkM, 5, 0.03, 3, 0.25, 0)
          q.o.removeFromParent()
          bullets.splice(bullets.indexOf(q), 1)
        }
      }
      return { clearBullets, startPhase2, stepBoss, shootDown }
}
