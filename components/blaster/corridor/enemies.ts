export function createRobotFactory({ THREE, box, mat, glow, ribM, model, sectorNo }: any) {
      const MECHS = ['George', 'Leela', 'Mike', 'Stan']
      const PAINT = [0x5d6b3a, 0x2f4f6f, 0xb5651d, 0x6b2f5c, 0x8a8f99, 0x1f6f66]

      return (type: number, seed: number) => {
        const pick: [string, number] | null =
          type === 0 ? [MECHS[seed % 4], 2.4] :
          type === 3 ? [['Stan', 'Mike', 'George'][(sectorNo - 1) % 3], 3.3] :
          type === 1 ? ['Enemy_QuadShell', 1.5] :
          type === 5 ? ['Enemy_Trilobite', 1.6] :
          type === 6 ? ['robot', 1.4] :
          type === 2 ? ['Enemy_EyeDrone', 1] : null
        const found = pick && model(pick[0], pick[1], type === 2)
        if (found) {
          const { g, mixer, acts } = found
          const move = acts.Walk || acts.Run || acts.Idle
          move?.play()
          acts.Death = acts.Death || acts.TurnOff || acts.Die
          return { g, legs: [] as any[], mixer, acts: acts.Death ? acts : { ...acts, Death: null } }
        }
        const g = new THREE.Group(), legs: any[] = []
        const boss = type === 3
        const body = mat(type === 3 ? 0x9b2432 : PAINT[Math.floor(Math.random() * PAINT.length)], { metalness: 0.8, roughness: 0.3 })
        const dark = mat(0x222936), eye = glow(0xff3d5a)
        let mixer: any = null, acts: any = null
        if (type === 0 || boss) {
          box(g, body, 0.7, 0.7, 0.45, 0, 1.25)
          box(g, dark, 0.42, 0.32, 0.36, 0, 1.8)
          box(g, eye, 0.3, 0.07, 0.02, 0, 1.82, 0.19)
          for (const x of [-0.2, 0.2]) box(g, dark, 0.18, 0.9, 0.2, x, 0.45)
          if (boss) g.scale.setScalar(1.5)
        } else if (type === 1) {
          box(g, body, 0.5, 0.42, 0.75, 0, 0.85, 0.15)
          box(g, dark, 0.36, 0.3, 0.6, 0, 0.82, -0.45)
          box(g, body, 0.34, 0.3, 0.36, 0, 1.12, 0.68)
          box(g, dark, 0.22, 0.14, 0.3, 0, 1.03, 0.96)
          box(g, eye, 0.28, 0.05, 0.02, 0, 1.17, 0.87)
          for (const x of [-0.13, 0.13]) box(g, body, 0.07, 0.22, 0.1, x, 1.36, 0.6)
          box(g, dark, 0.08, 0.08, 0.6, 0, 1.05, -0.95).rotation.x = 0.5
          for (const x of [-0.32, 0.32]) for (const z of [-0.5, 0.45]) {
            const hip = new THREE.Group(), knee = new THREE.Group()
            hip.position.set(x, 0.8, z); knee.position.y = -0.42
            box(hip, body, 0.14, 0.45, 0.2, 0, -0.2)
            box(knee, dark, 0.09, 0.4, 0.09, 0, -0.18)
            box(knee, body, 0.14, 0.08, 0.22, 0, -0.38, 0.04)
            hip.add(knee); g.add(hip)
            legs.push({ hip, knee, phase: (x > 0) === (z > 0) ? 0 : Math.PI })
          }
        } else if (type === 4) {
          const part = (to: number[], from: number[], o: any) => { legs.push({ o, to, from }); g.add(o); return o }
          for (const sx of [-1, 1]) {
            const half = new THREE.Group()
            const shell = new THREE.Mesh(new THREE.SphereGeometry(0.45, 20, 14, 0, Math.PI), body)
            shell.rotation.y = sx * Math.PI / 2
            half.add(shell)
            const tire = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.09, 8, 24), dark)
            tire.rotation.y = Math.PI / 2; tire.position.x = sx * 0.1
            half.add(tire)
            part([sx * 0.55, 1.35, 0], [0, 0.5, 0], half)
            const limb = new THREE.Group()
            box(limb, dark, 0.16, 0.9, 0.18, 0, 0)
            box(limb, body, 0.26, 0.12, 0.38, 0, -0.43, 0.06)
            part([sx * 0.22, 0.49, 0], [0, 0.5, 0], limb)
          }
          const torso = new THREE.Group()
          box(torso, body, 0.6, 0.65, 0.4)
          box(torso, dark, 0.34, 0.3, 0.32, 0, 0.5)
          box(torso, eye, 0.24, 0.06, 0.02, 0, 0.52, 0.17)
          part([0, 1.25, 0], [0, 0.5, 0], torso)
        } else if (type === 5) {
          box(g, body, 0.55, 0.28, 0.7, 0, 0.72)
          box(g, dark, 0.34, 0.22, 0.3, 0, 0.76, 0.48)
          for (const x of [-0.1, 0, 0.1]) box(g, eye, 0.06, 0.06, 0.02, x, 0.8, 0.64)
          for (const sx of [-1, 1]) [-0.28, 0, 0.28].forEach((z, i) => {
            const hip = new THREE.Group(), knee = new THREE.Group()
            hip.position.set(sx * 0.26, 0.72, z); hip.rotation.z = sx * 1.1
            knee.position.y = -0.45; knee.rotation.z = -sx
            box(hip, body, 0.09, 0.45, 0.09, 0, -0.22)
            box(knee, dark, 0.06, 0.55, 0.06, 0, -0.26)
            hip.add(knee); g.add(hip)
            legs.push({ hip, knee, phase: (i + (sx > 0 ? 1 : 0)) % 2 ? Math.PI : 0 })
          })
        } else if (type === 6) {
          // ★ NEW: robot fallback (กรณีโหลด robot.glb ไม่ได้)
          box(g, mat(0xd0d8e4), 0.45, 0.5, 0.35, 0, 0.85)
          box(g, dark, 0.3, 0.28, 0.28, 0, 1.38)
          box(g, glow(0x35d6ff), 0.22, 0.06, 0.02, 0, 1.4, 0.15)
          box(g, dark, 0.12, 0.5, 0.14, -0.16, 0.35)
          box(g, dark, 0.12, 0.5, 0.14, 0.16, 0.35)
        } else {
          const core = new THREE.Mesh(new THREE.SphereGeometry(0.28, 24, 16), body)
          core.scale.y = 0.65
          g.add(core)
          box(g, eye, 0.14, 0.09, 0.05, 0, -0.03, 0.27)
          for (const x of [-0.5, 0.5]) for (const z of [-0.35, 0.35]) {
            box(g, dark, 0.56, 0.04, 0.05, x / 2, 0, z / 2).rotation.y = -Math.atan2(z, x)
            const guard = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.018, 6, 24), dark)
            guard.rotation.x = Math.PI / 2
            guard.position.set(x, 0.05, z)
            g.add(guard)
            legs.push(box(g, ribM, 0.38, 0.008, 0.04, x, 0.07, z))
          }
        }
        if (type === 0 || boss) {
          const y = boss ? 2.2 : 1.35, w = boss ? 0.9 : 0.5, kind = Math.floor(Math.random() * 3)
          for (const x of [-w, w]) {
            if (kind === 0) box(g, dark, 0.2, 0.2, 0.7, x, y + 0.15, 0.1)
            if (kind === 1) box(g, eye, 0.05, 0.9, 0.12, x, y - 0.4, 0.25).rotation.x = 0.7
            if (kind === 2) box(g, body, 0.1, 0.6, 0.1, x * 0.7, y + 0.55).rotation.z = -Math.sign(x) * 0.5
          }
        }
        return { g, legs, mixer, acts }
      }

}
