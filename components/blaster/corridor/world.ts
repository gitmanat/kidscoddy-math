import { ROOMS } from './config'

export function createWorld({ THREE, scene, renderer, cfg }: any) {
      /* ★ Dust motes — ฝุ่นลอยในทางเดิน (1 draw call) */
      const dustCount = 200
      const dustPos = new Float32Array(dustCount * 3)
      for (let i = 0; i < dustCount; i++) {
        dustPos[i * 3] = (Math.random() - 0.5) * 6
        dustPos[i * 3 + 1] = -1.7 + Math.random() * 4
        dustPos[i * 3 + 2] = -Math.random() * 52
      }
      const dustGeo = new THREE.BufferGeometry()
      dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPos, 3))
      const dustMat = new THREE.PointsMaterial({
        color: 0xbcd4ff, size: 0.02, transparent: true, opacity: 0.4,
        blending: THREE.AdditiveBlending, depthWrite: false, sizeAttenuation: true,
      })
      const dust = new THREE.Points(dustGeo, dustMat)
      scene.add(dust)

      /* ★ Volumetric light shafts — 3 cones (ลด overdraw) */
      const shaftMat = new THREE.MeshBasicMaterial({
        color: 0x9fc4ff, transparent: true, opacity: 0.035,
        blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide,
      })
      const shaftGroup = new THREE.Group()
      for (let z = -6; z > -50; z -= 16) {
        const cone = new THREE.Mesh(new THREE.ConeGeometry(1.5, 4, 8, 1, true), shaftMat)
        cone.position.set(0, 0.5, z)
        cone.rotation.x = Math.PI
        shaftGroup.add(cone)
      }
      scene.add(shaftGroup)

      const mat = (color: number, o: any = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.45, ...o })
      const glow = (color: number) => new THREE.MeshBasicMaterial({ color })
      const box = (parent: any, m: any, w: number, hh: number, d: number, x = 0, y = 0, z = 0) => {
        const b = new THREE.Mesh(new THREE.BoxGeometry(w, hh, d), m)
        b.position.set(x, y, z)
        parent.add(b)
        return b
      }
      const texCache: any[] = []
      const makeTex = (canvas: HTMLCanvasElement, repeatX: number, repeatY: number, isColor: boolean) => {
        const t = new THREE.CanvasTexture(canvas)
        t.wrapS = t.wrapT = THREE.RepeatWrapping
        t.repeat.set(repeatX, repeatY)
        t.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy?.() || 1)
        if (isColor) t.colorSpace = THREE.SRGBColorSpace
        texCache.push(t)
        return t
      }

      const panelSet = (baseHex: string, opts: { repeat?: [number, number]; baseRough?: number; seamRough?: number; grooveGlow?: boolean }) => {
        const size = 256
        const [rx, ry] = opts.repeat ?? [2, 2]
        const baseRough = opts.baseRough ?? 0.62
        const seamRough = opts.seamRough ?? 0.92

        const cMap = document.createElement('canvas')
        const cBump = document.createElement('canvas')
        const cRough = document.createElement('canvas')
        cMap.width = cBump.width = cRough.width = size
        cMap.height = cBump.height = cRough.height = size

        const gM = cMap.getContext('2d')!
        const gB = cBump.getContext('2d')!
        const gR = cRough.getContext('2d')!

        const toByte = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255)))
        const rBase = `rgb(${Array(3).fill(toByte(baseRough)).join(',')})`
        const rSeam = `rgb(${Array(3).fill(toByte(seamRough)).join(',')})`
        const rMetal = `rgb(${Array(3).fill(toByte(Math.max(0.18, baseRough * 0.45))).join(',')})`

        gM.fillStyle = baseHex; gM.fillRect(0, 0, size, size)
        gB.fillStyle = '#808080'; gB.fillRect(0, 0, size, size)
        gR.fillStyle = rBase; gR.fillRect(0, 0, size, size)

        for (let i = 0; i < 900; i++) {
          const x = (i * 73) % size
          const y = (i * 137) % size
          const dark = (i & 1) === 0
          gM.fillStyle = dark ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.06)'
          gM.fillRect(x, y, 2, 2)
          gB.fillStyle = dark ? '#747474' : '#8c8c8c'
          gB.fillRect(x, y, 2, 2)
        }

        gM.strokeStyle = '#0b1018'; gM.lineWidth = 8; gM.strokeRect(4, 4, size - 8, size - 8)
        gB.strokeStyle = '#262626'; gB.lineWidth = 8; gB.strokeRect(4, 4, size - 8, size - 8)
        gR.strokeStyle = rSeam; gR.lineWidth = 10; gR.strokeRect(4, 4, size - 8, size - 8)

        gM.strokeStyle = '#111824'; gM.lineWidth = 4; gM.strokeRect(28, 28, size * 0.72, size * 0.46)
        gB.strokeStyle = '#484848'; gB.lineWidth = 4; gB.strokeRect(28, 28, size * 0.72, size * 0.46)
        for (let y = 172; y < 224; y += 14) {
          gM.fillStyle = opts.grooveGlow ? '#2b4c68' : '#131b28'
          gM.fillRect(44, y, size - 88, 6)
          gB.fillStyle = '#1d1d1d'
          gB.fillRect(44, y, size - 88, 6)
          gR.fillStyle = opts.grooveGlow ? rMetal : rSeam
          gR.fillRect(44, y, size - 88, 6)
        }

        const bolts = [[18, 18], [size - 18, 18], [18, size - 18], [size - 18, size - 18]]
        for (const [bx, by] of bolts) {
          gM.fillStyle = '#b9c8dc'; gM.fillRect(bx - 5, by - 5, 10, 10)
          gB.fillStyle = '#e8e8e8'; gB.fillRect(bx - 5, by - 5, 10, 10)
          gR.fillStyle = rMetal; gR.fillRect(bx - 6, by - 6, 12, 12)
        }

        return {
          map: makeTex(cMap, rx, ry, true),
          bumpMap: makeTex(cBump, rx, ry, false),
          roughnessMap: makeTex(cRough, rx, ry, false),
        }
      }

      const wallTex = panelSet('#596a85', { repeat: [4, 1], baseRough: 0.68, seamRough: 0.95 })
      const floorTex = panelSet('#3d495e', { repeat: [2, 8], baseRough: 0.42, seamRough: 0.92, grooveGlow: true })

      const wallM = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...wallTex,
        bumpScale: 0.04,
        metalness: 0.45,
        roughness: 1,
      })
      const floorM = new THREE.MeshStandardMaterial({
        color: 0xffffff,
        ...floorTex,
        bumpScale: 0.035,
        metalness: 0.65,
        roughness: 1,
      })
      const ribM = mat(0x5b6a82)
      const n = cfg.stages!.length + 1
      const L = 52
      const legGroups: { g: any; i: number }[] = []
      const H = Array.from({ length: n }, (_, i) => (i % 2 ? -Math.PI / 2 : 0))
      const fwd = (a: number) => new THREE.Vector3(-Math.sin(a), 0, -Math.cos(a))
      const P = [new THREE.Vector3()]
      for (let i = 0; i < n; i++) P.push(P[i].clone().addScaledVector(fwd(H[i]), L))
      const doors: { d: any; side: number; leg: number }[] = []
      H.forEach((a, i) => {
        const leg = new THREE.Group()
        leg.position.copy(P[i]); leg.rotation.y = a
        scene.add(leg)
        legGroups.push({ g: leg, i })
        const lit = glow(i === n - 1 ? 0xff2a3c : ROOMS[i % 3].color)
        const floorMesh = box(leg, floorM, 6.2, 0.2, L, 0, -1.8, -L / 2)
        floorMesh.receiveShadow = true
        box(leg, wallM, 6.2, 0.2, L, 0, 2.3, -L / 2)
        for (let z = i ? 3.1 : -0.9; z < L - 3.1; z += 4) {
          const len = Math.min(4, L - 3.1 - z), mid = -z - len / 2
          for (const x of [-3.1, 3.1]) {
            box(leg, wallM, 0.2, 4, len, x, 0.25, mid)
            box(leg, ribM, 0.4, 4, 0.35, x * 0.94, 0.25, -z)
            box(leg, lit, 0.05, 0.07, len * 0.7, x * 0.96, 1.3, mid)
            box(leg, lit, 0.1, 0.03, len * 0.8, x * 0.8, -1.68, mid)
            box(leg, ribM, 0.14, 0.14, len, x * 0.9, 1.75, mid)
          }
          box(leg, ribM, 6, 0.3, 0.3, 0, 2.1, -z)
          box(leg, glow(0xbfd6ff), 1, 0.05, 1.2, 0, 2.18, mid)
          if (z % 8 > 4) box(leg, mat(0x8a6a2f), 0.7, 0.9, 0.9, z % 16 > 8 ? 2.5 : -2.5, -1.25, mid)
        }
        if (i < n - 1) for (const side of [-1, 1]) {
          const d = box(leg, mat(0x6b7a93), 3, 4, 0.25, side * 1.5, 0.25, -(L - 4))
          box(d, lit, 0.08, 3, 0.27, -side * 1.35)
          doors.push({ d, side, leg: i })
        }
      })
      H.forEach((a, i) => {
        const leg = new THREE.Group()
        leg.position.copy(P[i]); leg.rotation.y = a
        scene.add(leg)
        legGroups.push({ g: leg, i })
        const lit = glow(ROOMS[(i + 1) % 3].color)
        const glass = mat(ROOMS[i % 3].color, { transparent: true, opacity: 0.3 })
        const mesh = (geo: any, m: any, x: number, y: number, z: number) => {
          const o = new THREE.Mesh(geo, m)
          o.position.set(x, y, z); leg.add(o)
          return o
        }
        for (const z of [-7, -15, -23, -31, -39, -47]) for (const x of [-2.6, 2.6]) {
          if (i % 4 === 0) {
            mesh(new THREE.CylinderGeometry(0.14, 0.14, 3.2, 12), lit, x, -0.1, z)
            for (const y of [-1.3, 0, 1.3]) mesh(new THREE.TorusGeometry(0.28, 0.06, 8, 20), ribM, x, y, z).rotation.x = Math.PI / 2
          } else if (i % 4 === 1) {
            mesh(new THREE.CylinderGeometry(0.36, 0.36, 2.2, 16), glass, x, -0.5, z)
            mesh(new THREE.IcosahedronGeometry(0.22, 0), lit, x, -0.4, z)
          } else if (i % 4 === 2) {
            for (const y of [-1.2, -0.6, 0]) mesh(new THREE.CylinderGeometry(0.16, 0.16, 3, 10), ribM, x, y, z).rotation.x = Math.PI / 2
          } else {
            mesh(new THREE.TorusGeometry(0.4, 0.025, 6, 6), lit, x, 0.2, z)
            mesh(new THREE.OctahedronGeometry(0.18), lit, x, 0.2, z)
          }
        }
      })
      for (let i = 1; i <= n; i++) {
        const closed = [fwd(H[i - 1])]
        if (i < n) closed.push(fwd(H[i]).negate())
        for (const v of closed) box(scene, wallM, v.z ? 6.2 : 0.2, 4, v.x ? 6.2 : 0.2, P[i].x + v.x * 3.1, 0.25, P[i].z + v.z * 3.1)
      }
      return { mat, glow, box, texCache, ribM, L, legGroups, H, fwd, P, doors, dust, dustGeo, dustMat, shaftGroup, shaftMat }
}
