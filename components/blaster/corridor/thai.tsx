/* แป้นเกษมณี: อ้างตามตำแหน่งปุ่ม จึงพิมพ์ได้แม้เครื่องตั้งภาษาอังกฤษอยู่ [ปกติ, กด Shift] */
const ROWS: [string, string, string][] = [
  ['Digit1 Digit2 Digit3 Digit4 Digit5 Digit6 Digit7 Digit8 Digit9 Digit0 Minus Equal', 'ๅ/-ภถุึคตจขช', '+๑๒๓๔ู฿๕๖๗๘๙'],
  ['KeyQ KeyW KeyE KeyR KeyT KeyY KeyU KeyI KeyO KeyP BracketLeft BracketRight', 'ๆไำพะัีรนยบล', '๐"ฎฑธํ๊ณฯญฐ,'],
  ['KeyA KeyS KeyD KeyF KeyG KeyH KeyJ KeyK KeyL Semicolon Quote', 'ฟหกดเ้่าสวง', 'ฤฆฏโฌ็๋ษศซ.'],
  ['KeyZ KeyX KeyC KeyV KeyB KeyN KeyM Comma Period Slash', 'ผปแอิืทมใฝ', '()ฉฮฺ์?ฒฬฦ'],
]
export const TH: Record<string, string[]> = Object.fromEntries(ROWS.flatMap(([codes, a, b]) => codes.split(' ').map((c, i) => [c, [[...a][i], [...b][i]]])))
export const LEFT = 'ๅ/-ภถๆไำพะฟหกดเผปแอิ+๑๒๓๔๐"ฎฑธฤฆฏโฌ()ฉฮฺ'

/* ต้องอยู่ใน span เดียว สระและวรรณยุกต์จึงวางถูกที่ */
export function thaiLabel(label: HTMLElement, text: string, pos: number, on: boolean) {
  const wrap = document.createElement('span')
  wrap.style.lineHeight = '1.8'
  ;[[text.slice(0, pos), '#34d399'], [text.slice(pos, pos + 1), on ? '#fcd34d' : '#fff'], [text.slice(pos + 1), '#fff']].forEach(([part, color]) => {
    const s = document.createElement('span')
    s.textContent = part
    s.style.color = color
    wrap.appendChild(s)
  })
  label.replaceChildren(wrap)
}

export function ThaiKeys({ next, guide }: { next: string; guide: string }) {
  const shift = ROWS.some(([, , b]) => b.includes(next || ' '))
  return (
    <div className="flex flex-col items-center gap-1" style={{ opacity: guide === 'dim' ? 0.5 : 1 }}>
      {next && <p className="px-4 py-1 bg-slate-950/90 rounded text-lg font-bold">ปุ่มต่อไป <span className="text-3xl text-amber-300 px-2">{next}</span>{shift ? '(กด Shift ค้าง)' : ''}</p>}
      {ROWS.map(([codes, a, b], r) => (
        <div key={codes} className="flex gap-1" style={{ marginLeft: r * 16 }}>
          {[...a].map((c, i) => {
            const hit = next && (c === next || [...b][i] === next)
            return <span key={c} className={`w-9 h-9 flex items-center justify-center rounded border text-lg ${hit ? 'bg-amber-300 text-slate-900 border-amber-100' : 'bg-slate-900/85 border-slate-600'}`}>{hit ? next : c}</span>
          })}
        </div>
      ))}
    </div>
  )
}
