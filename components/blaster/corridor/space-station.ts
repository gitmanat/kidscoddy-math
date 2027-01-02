/* 4 เขตของสถานี: สีอวกาศ, สีกรอบไฟ, สีดาวเคราะห์ (สว่าง, กลาง) */
const THEMES = [
  ['#020617', 0x38bdf8, '#7dd3fc', '#2563eb'], // ดาดฟ้าชมดาว
  ['#1a0505', 0xfb7185, '#fed7aa', '#dc2626'], // เขตดาวแดง
  ['#02120c', 0x4ade80, '#bbf7d0', '#15803d'], // สวนเรือนกระจกโคจร
  ['#14062b', 0xc084fc, '#f5d0fe', '#7e22ce'], // เนบิวลาม่วง
] as const

/** สถานีอวกาศ: ใช้ทางเดินเดิม แล้วเจาะหน้าต่างชมดาวบนผนังทั้งสองข้าง */
export function spaceStation(THREE: any, scene: any, { legGroups, L, theme = 0 }: any) {
  const [space, trim, lightCol, midCol] = THEMES[theme % THEMES.length]
  const canvas = (w: number, h: number, draw: (c: any) => void) => {
    const el = document.createElement('canvas'); el.width = w; el.height = h
    draw(el.getContext('2d'))
    const t = new THREE.CanvasTexture(el); t.wrapS = THREE.RepeatWrapping
    return t
  }
  const sky = canvas(1024, 512, (c) => {
    c.fillStyle = space; c.fillRect(0, 0, 1024, 512)
    for (let i = 0; i < 500; i++) {
      c.fillStyle = ['#ffffff', '#93c5fd', '#fde68a'][i % 3]
      const r = Math.random() < 0.95 ? 1.5 : 3.5
      c.fillRect(Math.random() * 1024, Math.random() * 512, r, r)
    }
  })
  const planet = canvas(256, 256, (c) => {
    const g = c.createRadialGradient(90, 90, 10, 128, 128, 120)
    g.addColorStop(0, lightCol); g.addColorStop(0.6, midCol); g.addColorStop(1, '#0b1a4a')
    c.fillStyle = g; c.beginPath(); c.arc(128, 128, 110, 0, Math.PI * 2); c.fill()
    c.strokeStyle = '#fbbf24'; c.lineWidth = 8; c.beginPath(); c.ellipse(128, 128, 125, 30, -0.3, 0, Math.PI * 2); c.stroke()
  })
  const view = new THREE.MeshBasicMaterial({ map: sky, fog: false })
  const globe = new THREE.MeshBasicMaterial({ map: planet, transparent: true, fog: false })
  const frame = new THREE.MeshBasicMaterial({ color: trim })
  const add = (g: any, w: number, h: number, m: any, x: number, y: number, z: number, side: number) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m)
    o.position.set(x, y, z); o.rotation.y = (-side * Math.PI) / 2; g.add(o)
    return o
  }
  legGroups.forEach(({ g }: any, i: number) => {
    for (let z = 11; z < L - 6; z += 8) for (const side of [-1, 1]) {
      const win = add(g, 5, 2.2, view, side * 2.97, 0.4, -z, side)
      // ดาวเคลื่อนช้าๆ เหมือนสถานีกำลังโคจร
      win.onBeforeRender = () => { sky.offset.x = (performance.now() / 90000) % 1 }
      for (const y of [-0.74, 1.54]) add(g, 5.1, 0.08, frame, side * 2.95, y, -z, side)
      if ((i + z) % 3 === 0 && side === (i % 2 ? 1 : -1)) add(g, 1.7, 1.7, globe, side * 2.94, 0.5, -z, side)
    }
  })
}
