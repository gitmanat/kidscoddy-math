export function createWeapons({ THREE, scene, cam, box, mat, glow, ribM }: any) {
      /* ปืนสองมือ */
      const guns = [-1, 1].map((sx) => {
        const g = new THREE.Group()
        box(g, mat(0x39465c), 0.08, 0.09, 0.36)
        box(g, glow(sx < 0 ? 0x35d6ff : 0xffb02e), 0.082, 0.02, 0.24, 0, 0.035, -0.02)
        g.position.set(sx * 0.44, -0.34, -0.46)
        g.rotation.y = sx * 0.05
        cam.add(g)
        return g
      })

      const makeFlashTex = () => {
        const c = document.createElement('canvas')
        c.width = c.height = 128
        const g = c.getContext('2d')!
        const rad = g.createRadialGradient(64, 64, 2, 64, 64, 60)
        rad.addColorStop(0, 'rgba(255,255,255,1)')
        rad.addColorStop(0.3, 'rgba(255,255,255,0.85)')
        rad.addColorStop(1, 'rgba(255,255,255,0)')
        g.fillStyle = rad
        g.fillRect(0, 0, 128, 128)
        g.fillStyle = 'rgba(255,255,255,0.95)'
        for (const a of [0, Math.PI / 2, Math.PI / 4, -Math.PI / 4]) {
          g.save(); g.translate(64, 64); g.rotate(a)
          g.fillRect(-58, -5, 116, 10)
          g.restore()
        }
        return new THREE.CanvasTexture(c)
      }
      const flashTex = makeFlashTex()

      const makeDecalTex = () => {
        const c = document.createElement('canvas')
        c.width = c.height = 64
        const g = c.getContext('2d')!
        const r = g.createRadialGradient(32, 32, 2, 32, 32, 30)
        r.addColorStop(0, 'rgba(255,255,255,0.95)')
        r.addColorStop(0.28, 'rgba(255,140,40,0.85)')
        r.addColorStop(0.55, 'rgba(20,24,32,0.82)')
        r.addColorStop(1, 'rgba(0,0,0,0)')
        g.fillStyle = r
        g.fillRect(0, 0, 64, 64)
        return new THREE.CanvasTexture(c)
      }
      const decalTex = makeDecalTex()
      const decalGeo = new THREE.PlaneGeometry(0.24, 0.24)
      const decalPool = Array.from({ length: 28 }, () => {
        const m = new THREE.MeshBasicMaterial({
          map: decalTex,
          transparent: true,
          opacity: 0,
          depthWrite: false,
          polygonOffset: true,
          polygonOffsetFactor: -2,
          side: THREE.DoubleSide,
        })
        const mesh = new THREE.Mesh(decalGeo, m)
        mesh.visible = false
        scene.add(mesh)
        return { mesh, mat: m, life: 0, max: 1.8 }
      })
      let decalIdx = 0
      const spawnDecal = (worldPos: any, color: number, size = 1) => {
        const d = decalPool[decalIdx++ % decalPool.length]
        d.mesh.position.copy(worldPos)
        d.mesh.position.z += 0.26
        d.mesh.lookAt(cam.getWorldPosition(new THREE.Vector3()))
        d.mesh.scale.setScalar(size * (0.85 + Math.random() * 0.35))
        d.mat.color.setHex(color)
        d.mat.opacity = 0.95
        d.mesh.visible = true
        d.life = d.max
      }

      const shellGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.055, 6)
      const shellPool = Array.from({ length: 16 }, () => {
        const m = new THREE.MeshBasicMaterial({ color: 0x35d6ff, transparent: true, opacity: 1 })
        const mesh = new THREE.Mesh(shellGeo, m)
        mesh.visible = false
        scene.add(mesh)
        return { mesh, mat: m, v: new THREE.Vector3(), rv: new THREE.Vector3(), life: 0, max: 0.7 }
      })
      let shellIdx = 0
      const ejectShell = (side: number, color: number) => {
        const sh = shellPool[shellIdx++ % shellPool.length]
        const origin = guns[side].localToWorld(new THREE.Vector3(side ? 0.05 : -0.05, 0.05, -0.12))
        sh.mesh.position.copy(origin)
        sh.mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3)
        const right = new THREE.Vector3(side ? 1 : -1, 0, 0).applyQuaternion(cam.quaternion)
        const up = new THREE.Vector3(0, 1, 0).applyQuaternion(cam.quaternion)
        const back = new THREE.Vector3(0, 0, 1).applyQuaternion(cam.quaternion)
        sh.v.copy(right).multiplyScalar(1.9 + Math.random() * 0.9)
          .addScaledVector(up, 1.4 + Math.random() * 0.8)
          .addScaledVector(back, 0.5 + Math.random() * 0.5)
        sh.rv.set(12 + Math.random() * 8, 8 + Math.random() * 8, 10 + Math.random() * 8)
        sh.mat.color.setHex(color)
        sh.mat.opacity = 1
        sh.mesh.visible = true
        sh.life = sh.max
      }

      const muzzleFlashes = guns.map((g, side) => {
        const color = side ? 0xffb02e : 0x35d6ff
        const m = new THREE.MeshBasicMaterial({ map: flashTex, color, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })
        const grp = new THREE.Group()
        const p1 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), m)
        const p2 = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.24), m)
        p2.rotation.y = Math.PI / 2
        grp.add(p1, p2)
        grp.position.set(0, 0, -0.34)
        grp.visible = false
        g.add(grp)
        return { grp, mat: m, life: 0 }
      })

      const muzzle = guns.map(() => [0, 1, 2].map(() => new THREE.Vector3(0, 0, -0.32)))
      const kits = guns.map((g) => [0, 1, 2].map((k) => {
        const kit = new THREE.Group()
        if (k === 0) box(kit, ribM, 0.03, 0.035, 0.14, 0, 0.06, 0)
        if (k === 1) for (const x of [-0.05, 0.05]) {
          const orb = new THREE.Mesh(new THREE.SphereGeometry(0.028, 12, 10), glow(0x7dff9a))
          orb.position.set(x, 0, 0.02); kit.add(orb)
        }
        if (k === 2) for (const y of [-0.035, 0.035]) {
          box(kit, ribM, 0.02, 0.02, 0.3, 0, y, -0.24)
          box(kit, glow(0xd08bff), 0.01, 0.006, 0.28, 0, y * 0.65, -0.24)
        }
        g.add(kit)
        return kit
      }))

      const attachModels = (lib: any) => {
      if (lib.Gun_Pistol && lib.Gun_Rifle && lib.Gun_Sniper) guns.forEach((gun, side) => {
        gun.children.forEach((c: any) => { if (c.isMesh) c.visible = false })
        ;['Gun_Pistol', 'Gun_Rifle', 'Gun_Sniper'].forEach((nm, k) => {
          const gm = lib[nm].scene.clone()
          gm.rotation.y = -Math.PI / 2
          gm.scale.setScalar(1)
          gm.updateMatrixWorld(true)
          let bb = new THREE.Box3().setFromObject(gm)
          const rawLength = Math.max(0.001, bb.max.z - bb.min.z)
          const targetLength = [0.38, 0.47, 0.54][k]
          gm.scale.multiplyScalar(targetLength / rawLength)
          gm.updateMatrixWorld(true)
          bb = new THREE.Box3().setFromObject(gm)

          const sizeY = bb.max.y - bb.min.y
          const sizeZ = bb.max.z - bb.min.z
          const pivotY = bb.max.y - sizeY * [0.30, 0.28, 0.26][k]
          const pivotZ = bb.min.z + sizeZ * [0.76, 0.72, 0.70][k]

          const kit = kits[side][k]
          kit.clear()
          kit.add(gm)
          kit.position.set(0, -pivotY, -pivotZ)

          muzzle[side][k].set(0, (bb.max.y - sizeY * 0.24) - pivotY, bb.min.z - pivotZ)
        })
      })
      }
      const step = (dt: number, stage: number) => {
        kits.forEach((set) => set.forEach((k: any, i: number) => (k.visible = i === stage % set.length)))
        for (const mf of muzzleFlashes) {
          if (mf.life > 0) {
            mf.life = Math.max(0, mf.life - dt)
            mf.mat.opacity = mf.life / 0.075
            if (mf.life === 0) mf.grp.visible = false
          }
        }
        for (const d of decalPool) {
          if (d.life > 0) {
            d.life = Math.max(0, d.life - dt)
            d.mat.opacity = (d.life / d.max) * 0.95
            if (d.life === 0) d.mesh.visible = false
          }
        }
        for (const sh of shellPool) {
          if (sh.life > 0) {
            sh.life = Math.max(0, sh.life - dt)
            sh.v.y -= 9.8 * dt
            sh.mesh.position.addScaledVector(sh.v, dt)
            sh.mesh.rotation.x += sh.rv.x * dt
            sh.mesh.rotation.y += sh.rv.y * dt
            sh.mesh.rotation.z += sh.rv.z * dt
            sh.mat.opacity = Math.min(1, (sh.life / sh.max) * 1.4)
            if (sh.life === 0) sh.mesh.visible = false
          }
        }
      }
      const dispose = () => {
        flashTex.dispose(); decalTex.dispose(); decalGeo.dispose(); shellGeo.dispose()
        for (const q of decalPool) q.mat.dispose()
        for (const q of shellPool) q.mat.dispose()
      }
      return { guns, muzzle, muzzleFlashes, spawnDecal, ejectShell, attachModels, step, dispose }
}
