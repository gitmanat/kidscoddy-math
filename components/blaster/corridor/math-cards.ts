/* การ์ดสูตรคณิต: [หัวข้อ, สูตร, ตัวอย่าง, รูป] เรียงง่ายไปยาก */
const CARDS = [
  ['ความยาวรอบรูปสี่เหลี่ยมผืนผ้า', '2 × (กว้าง + ยาว)', '2 × (5 + 8) = 26', 'rect'],
  ['พื้นที่สี่เหลี่ยมจัตุรัส', 'ด้าน × ด้าน', '6 × 6 = 36', 'square'],
  ['พื้นที่สี่เหลี่ยมผืนผ้า', 'กว้าง × ยาว', '5 × 8 = 40', 'rect'],
  ['มุมตรง', 'มุมตรง = 180°', '120° + 60° = 180°', 'line'],
  ['พื้นที่สี่เหลี่ยมด้านขนาน', 'ฐาน × สูง', '7 × 4 = 28', 'para'],
  ['พื้นที่ขนมเปียกปูน', '½ × ผลคูณเส้นทแยงมุม', '½ × 8 × 6 = 24', 'rhombus'],
  ['ปริมาตรทรงสี่เหลี่ยมมุมฉาก', 'กว้าง × ยาว × สูง', '4 × 5 × 3 = 60', 'box'],
  ['ร้อยละ', '¾ = 0.75 = 75%', '25% ของ 200 = 50', 'pie'],
  ['ค่าเฉลี่ย', 'ผลรวม ÷ จำนวน', '(70 + 80 + 90) ÷ 3 = 80', 'bars'],
  ['พื้นที่สามเหลี่ยม', '½ × ฐาน × สูง', '½ × 6 × 4 = 12', 'tri'],
  ['มุมภายในสามเหลี่ยม', 'รวมกัน = 180°', '90° + 60° + 30° = 180°', 'tri'],
  ['เส้นรอบวงกลม', '2 × π × รัศมี', '2 × 22/7 × 7 = 44', 'circle'],
  ['พื้นที่วงกลม', 'π × รัศมี × รัศมี', '22/7 × 7 × 7 = 154', 'circle'],
  ['พื้นที่สี่เหลี่ยมคางหมู', '½ × ผลบวกด้านคู่ขนาน × สูง', '½ × (5 + 7) × 4 = 24', 'trap'],
]

const SHAPES: Record<string, number[][]> = {
  rect: [[20, 60, 180, 60, 180, 180, 20, 180, 20, 60]],
  square: [[40, 60, 160, 60, 160, 180, 40, 180, 40, 60]],
  line: [[15, 160, 185, 160], [100, 160, 60, 80]],
  para: [[55, 60, 185, 60, 145, 180, 15, 180, 55, 60], [55, 60, 55, 180]],
  rhombus: [[100, 40, 180, 120, 100, 200, 20, 120, 100, 40], [100, 40, 100, 200], [20, 120, 180, 120]],
  box: [[20, 90, 130, 90, 130, 190, 20, 190, 20, 90, 70, 50, 180, 50, 180, 150, 130, 190], [130, 90, 180, 50]],
  bars: [[25, 190, 25, 110, 65, 110, 65, 190], [80, 190, 80, 80, 120, 80, 120, 190], [135, 190, 135, 50, 175, 50, 175, 190], [10, 190, 190, 190]],
  tri: [[70, 55, 185, 185, 15, 185, 70, 55], [70, 55, 70, 185]],
  trap: [[60, 60, 140, 60, 185, 180, 15, 180, 60, 60], [60, 60, 60, 180]],
}

function draw([title, formula, example, shape]: string[]) {
  const el = document.createElement('canvas'); el.width = 720; el.height = 240
  const c = el.getContext('2d')!
  const bg = c.createLinearGradient(0, 0, 0, 240)
  bg.addColorStop(0, '#10233f'); bg.addColorStop(1, '#060d1c')
  c.fillStyle = bg; c.fillRect(0, 0, 720, 240)
  c.fillStyle = 'rgba(125,211,252,0.06)'
  for (let y = 0; y < 240; y += 6) c.fillRect(0, y, 720, 2)
  c.strokeStyle = '#67e8f9'; c.lineWidth = 4; c.shadowColor = '#22d3ee'; c.shadowBlur = 10
  if (shape === 'pie' || shape === 'circle') {
    c.beginPath(); c.arc(105, 120, 80, 0, Math.PI * 2); c.stroke()
    c.beginPath(); c.moveTo(105, 120); c.lineTo(185, 120)
    if (shape === 'pie') { c.moveTo(105, 40); c.lineTo(105, 200); c.moveTo(105, 120); c.lineTo(25, 120) }
    c.stroke()
  } else SHAPES[shape].forEach((p) => {
    c.beginPath(); c.moveTo(p[0] + 5, p[1])
    for (let i = 2; i < p.length; i += 2) c.lineTo(p[i] + 5, p[i + 1])
    c.stroke()
  })
  c.textAlign = 'center'
  const text = (s: string, y: number, size: number, color: string) => { c.font = `bold ${size}px sans-serif`; c.fillStyle = color; c.fillText(s, 460, y, 490) }
  text(title, 55, 32, '#7dd3fc'); text(formula, 128, 50, '#ecfeff'); text(example, 196, 34, '#a5f3fc')
  return el
}

export function setupMath(THREE: any, host: HTMLElement | null, { legGroups, L, cfg }: any) {
  const thai = cfg.no >= 300 && cfg.no < 400
  const index = cfg.theme ?? Math.max(0, thai ? cfg.no - 300 : cfg.no - 1)
  const card = draw(CARDS[index % CARDS.length])
  const mat = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(card), fog: false })
  // ฝั่งขวาเป็นสูตรถัดไป
  const card2 = draw(CARDS[(index + 1) % CARDS.length])
  const mat2 = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(card2), fog: false })
  const dark = new THREE.MeshLambertMaterial({ color: 0x1e293b })
  const glow = new THREE.MeshBasicMaterial({ color: 0x38bdf8 })
  const box = (g: any, w: number, h: number, d: number, m: any, x: number, y: number, z: number) => {
    const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y, z); g.add(o); return o
  }
  // จอฝังในกรอบ มีแถบไฟบนล่าง
  const screen = (parent: any, w: number, x: number, y: number, z: number, turn: number, m: any) => {
    const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = turn; parent.add(g)
    const h = w / 3
    box(g, w + 0.28, h + 0.28, 0.1, dark, 0, 0, 0)
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m); face.position.z = 0.06; g.add(face)
    for (const k of [-1, 1]) box(g, w * 0.8, 0.04, 0.04, glow, 0, k * (h / 2 + 0.09), 0.07)
  }
  // จอคู่ซ้ายขวา อยู่กลางช่องหน้าต่างอวกาศ (ตำแหน่งตรงกับ space-station.ts: z = 11 + 8k)
  const endless = true // ทุกด่านวนครบทุกสูตร และต่อจากใบที่ดูค้างไว้
  let next = index
  if (endless) { try { next = Number(localStorage.getItem('math-card')) || 0 } catch {} }
  const mats: any[] = []
  const matOf = (k: number) => (mats[k] ??= new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(draw(CARDS[k])), fog: false }))
  let placed = next
  legGroups.forEach(({ g }: any) => {
    for (let d = 11; d < L - 6; d += 16)
      for (const side of [-1, 1]) screen(g, 2.8, side * 2.35, 0.45, -d, (-side * Math.PI) / 2, endless ? matOf(placed++ % CARDS.length) : side < 0 ? mat : mat2)
  })
  // บทพิมพ์ 6 บทแรกมีแค่ป้าย ไม่มีการ์ดเด้ง
  const quiet = cfg.theme === undefined && index < 6
  let turn = 0
  return {
    show() {
      if (quiet || !host) return
      host.querySelector('[data-math-card]')?.remove()
      const img = document.createElement('img')
      const k = (endless ? next++ : index + (turn++ % 2)) % CARDS.length
      if (endless) { try { localStorage.setItem('math-card', String(next % CARDS.length)) } catch {} }
      img.src = draw(CARDS[k]).toDataURL(); img.alt = CARDS[k].slice(0, 3).join(' ')
      img.dataset.mathCard = '1'
      img.title = 'คลิกเพื่อปิด'
      img.style.cssText = 'position:absolute;left:50%;top:12%;transform:translateX(-50%);width:min(70%,440px);z-index:20;border-radius:12px;cursor:pointer'
      img.onclick = () => img.remove()
      host.appendChild(img)
      setTimeout(() => img.remove(), 5000)
    },
  }
}