'use client'

import React from 'react'
import 'katex/dist/katex.min.css'
import { InlineMath, BlockMath } from 'react-katex'

// =====================================================================
// แสดงเนื้อหา "ความรู้" ที่ครูเขียน — รองรับ
//   สูตรคณิต      $\frac{a}{b}$  (ในบรรทัด)   และ  $$ ... $$  (บรรทัดเด่น ขึ้นหลายบรรทัดได้)
//   ตัวหนา/เอียง/ไฮไลต์/โค้ด   **หนา**  *เอียง*  ==ไฮไลต์==  `โค้ด`
//   หัวข้อ / รายการ / ตาราง / เส้นคั่น / รูปภาพ / ลิงก์
//   กล่องเน้น    :::tip ... :::   (tip, formula, warn, example, note, key)
// ไม่ใช้ dangerouslySetInnerHTML ทั้งหมดสร้างเป็น React node จึงปลอดภัยจากการแทรก HTML
// =====================================================================

const CALLOUTS: Record<string, { icon: string; title: string; box: string; head: string }> = {
  tip: { icon: '💡', title: 'ทริก', box: 'bg-amber-50 border-amber-300', head: 'text-amber-800' },
  formula: { icon: '📌', title: 'สูตร', box: 'bg-indigo-50 border-indigo-300', head: 'text-indigo-800' },
  warn: { icon: '⚠️', title: 'ระวัง', box: 'bg-rose-50 border-rose-300', head: 'text-rose-700' },
  example: { icon: '✏️', title: 'ตัวอย่าง', box: 'bg-emerald-50 border-emerald-300', head: 'text-emerald-800' },
  note: { icon: '📝', title: 'จดไว้', box: 'bg-sky-50 border-sky-300', head: 'text-sky-800' },
  key: { icon: '⭐', title: 'สรุป', box: 'bg-violet-50 border-violet-300', head: 'text-violet-800' },
}

function Tex({ math, block }: { math: string; block?: boolean }) {
  const C: any = block ? BlockMath : InlineMath
  return (
    <C
      math={math}
      renderError={() => (
        <code className="text-rose-600 bg-rose-50 px-1 rounded text-xs">⚠ สูตรผิดรูปแบบ: {math}</code>
      )}
    />
  )
}

// ---------- inline ----------
// ลำดับสำคัญ: \$ | `code` | **bold** | ==mark== | $$x$$ | $x$ | *italic* | [text](url)
const INLINE_SRC =
  /(\\\$)|`([^`\n]+)`|\*\*(.+?)\*\*|==(.+?)==|\$\$(.+?)\$\$|\$([^$\n]+?)\$|\*([^\s*](?:[^*\n]*[^\s*])?)\*|\[([^\]\n]+)\]\((https?:\/\/[^)\s]+)\)/

function renderInline(text: string, kp: string): React.ReactNode[] {
  const out: React.ReactNode[] = []
  const re = new RegExp(INLINE_SRC.source, 'g')
  let last = 0
  let i = 0
  let m: RegExpExecArray | null
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index))
    const k = `${kp}-${i++}`
    if (m[1]) out.push('$')
    else if (m[2] !== undefined)
      out.push(
        <code key={k} className="px-1.5 py-0.5 rounded bg-gray-100 text-pink-700 font-mono text-[0.9em]">
          {m[2]}
        </code>
      )
    else if (m[3] !== undefined)
      out.push(
        <strong key={k} className="font-black text-gray-900">
          {renderInline(m[3], k)}
        </strong>
      )
    else if (m[4] !== undefined)
      out.push(
        <mark key={k} className="bg-yellow-200/80 px-1 rounded">
          {renderInline(m[4], k)}
        </mark>
      )
    else if (m[5] !== undefined) out.push(<Tex key={k} math={m[5]} />)
    else if (m[6] !== undefined) out.push(<Tex key={k} math={m[6]} />)
    else if (m[7] !== undefined) out.push(<em key={k}>{renderInline(m[7], k)}</em>)
    else if (m[8] !== undefined)
      out.push(
        <a key={k} href={m[9]} target="_blank" rel="noopener noreferrer" className="text-indigo-600 underline font-bold">
          {m[8]}
        </a>
      )
    last = re.lastIndex
  }
  if (last < text.length) out.push(text.slice(last))
  return out
}

// ตัดเซลล์ตาราง โดยไม่ตัดตรง | ที่อยู่ในสูตร $...$
function splitRow(line: string): string[] {
  let s = line.trim()
  if (s.startsWith('|')) s = s.slice(1)
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1)
  const cells: string[] = []
  let cur = ''
  let inMath = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (c === '$' && s[i - 1] !== '\\') inMath = !inMath
    if (c === '|' && !inMath) {
      cells.push(cur.trim())
      cur = ''
    } else cur += c
  }
  cells.push(cur.trim())
  return cells
}

const isSeparatorRow = (line: string) => /^\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)*\|?\s*$/.test(line.trim())

// ---------- blocks ----------
function renderBlocks(src: string, kp: string): React.ReactNode[] {
  const lines = src.replace(/\r\n?/g, '\n').split('\n')
  const out: React.ReactNode[] = []
  let n = 0
  let para: string[] = []
  const key = () => `${kp}-b${n++}`

  const flushPara = () => {
    if (!para.length) return
    const k = key()
    const ls = para
    para = []
    out.push(
      <p key={k} className="leading-relaxed">
        {ls.map((l, idx) => (
          <React.Fragment key={idx}>
            {idx > 0 && <br />}
            {renderInline(l, `${k}-${idx}`)}
          </React.Fragment>
        ))}
      </p>
    )
  }

  let i = 0
  while (i < lines.length) {
    const t = lines[i].trim()

    if (!t) {
      flushPara()
      i++
      continue
    }

    // --- กล่องเน้น :::type ชื่อ ... :::
    if (t.startsWith(':::')) {
      flushPara()
      if (t === ':::') {
        i++
        continue
      }
      const m = t.match(/^:::\s*(\w+)?\s*(.*)$/)
      let type = 'note'
      let title = ''
      if (m) {
        const word = (m[1] || '').toLowerCase()
        if (word && CALLOUTS[word]) {
          type = word
          title = m[2]
        } else {
          title = `${m[1] || ''}${m[1] && m[2] ? ' ' : ''}${m[2] || ''}`.trim()
        }
      }
      const inner: string[] = []
      i++
      while (i < lines.length && lines[i].trim() !== ':::') {
        inner.push(lines[i])
        i++
      }
      i++ // ข้ามบรรทัดปิด
      const c = CALLOUTS[type]
      const k = key()
      out.push(
        <div key={k} className={`rounded-2xl border-2 px-4 py-3 space-y-2 ${c.box}`}>
          <div className={`font-black text-sm ${c.head}`}>
            {c.icon} {title || c.title}
          </div>
          <div className="space-y-2">{renderBlocks(inner.join('\n'), k)}</div>
        </div>
      )
      continue
    }

    // --- สูตรบรรทัดเด่น $$ ... $$
    if (t.startsWith('$$')) {
      flushPara()
      let buf = t.slice(2)
      let math = ''
      if (buf.includes('$$')) {
        math = buf.slice(0, buf.indexOf('$$'))
        i++
      } else {
        const parts = [buf]
        i++
        while (i < lines.length) {
          const l = lines[i]
          if (l.includes('$$')) {
            parts.push(l.slice(0, l.indexOf('$$')))
            i++
            break
          }
          parts.push(l)
          i++
        }
        math = parts.join('\n')
      }
      const k = key()
      out.push(
        <div key={k} className="overflow-x-auto py-1 text-center">
          <Tex math={math.trim()} block />
        </div>
      )
      continue
    }

    // --- หัวข้อ
    const h = t.match(/^(#{1,3})\s+(.+)$/)
    if (h) {
      flushPara()
      const k = key()
      const lvl = h[1].length
      const cls =
        lvl === 1
          ? 'text-xl font-black text-indigo-800 border-b-2 border-indigo-100 pb-1 pt-1'
          : lvl === 2
            ? 'text-lg font-black text-indigo-700 pt-1'
            : 'text-base font-extrabold text-gray-800'
      out.push(
        <div key={k} className={cls}>
          {renderInline(h[2], k)}
        </div>
      )
      i++
      continue
    }

    // --- เส้นคั่น
    if (/^(-{3,}|\*{3,})$/.test(t)) {
      flushPara()
      out.push(<hr key={key()} className="border-gray-200" />)
      i++
      continue
    }

    // --- รูปภาพ
    const img = t.match(/^!\[([^\]]*)\]\(((?:https?:\/\/|\/)[^)\s]+)\)$/)
    if (img) {
      flushPara()
      const k = key()
      out.push(
        <figure key={k} className="flex flex-col items-center gap-1">
          <img src={img[2]} alt={img[1]} className="max-w-full max-h-72 object-contain rounded-xl border border-gray-100 bg-white" />
          {img[1] && <figcaption className="text-xs font-semibold text-gray-500">{img[1]}</figcaption>}
        </figure>
      )
      i++
      continue
    }

    // --- ตาราง
    if (t.startsWith('|') && i + 1 < lines.length && isSeparatorRow(lines[i + 1])) {
      flushPara()
      const head = splitRow(t)
      const aligns = splitRow(lines[i + 1]).map((c) => (c.startsWith(':') && c.endsWith(':') ? 'center' : c.endsWith(':') ? 'right' : 'left'))
      i += 2
      const rows: string[][] = []
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        rows.push(splitRow(lines[i]))
        i++
      }
      const k = key()
      const al = (idx: number) => (aligns[idx] === 'center' ? 'text-center' : aligns[idx] === 'right' ? 'text-right' : 'text-left')
      out.push(
        <div key={k} className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="w-full border-collapse text-sm">
            <thead className="bg-indigo-50">
              <tr>
                {head.map((c, ci) => (
                  <th key={ci} className={`px-3 py-2 font-extrabold text-indigo-800 border-b border-gray-200 ${al(ci)}`}>
                    {renderInline(c, `${k}-h${ci}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, ri) => (
                <tr key={ri} className={ri % 2 ? 'bg-gray-50/60' : ''}>
                  {head.map((_, ci) => (
                    <td key={ci} className={`px-3 py-2 border-b border-gray-100 font-semibold ${al(ci)}`}>
                      {renderInline(r[ci] ?? '', `${k}-${ri}-${ci}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )
      continue
    }

    // --- รายการ (ไม่เรียงลำดับ / เรียงลำดับ)
    const bullet = /^(\s*)([-*•])\s+(.*)$/
    const numbered = /^(\s*)(\d+)[.)]\s+(.*)$/
    if (bullet.test(lines[i]) || numbered.test(lines[i])) {
      flushPara()
      const ordered = numbered.test(lines[i])
      const re = ordered ? numbered : bullet
      const items: { level: number; text: string }[] = []
      while (i < lines.length && re.test(lines[i])) {
        const mm = lines[i].match(re)!
        items.push({ level: mm[1].replace(/\t/g, '  ').length >= 2 ? 1 : 0, text: mm[3] })
        i++
      }
      const k = key()
      const Tag: any = ordered ? 'ol' : 'ul'
      out.push(
        <Tag key={k} className={`space-y-1 pl-6 ${ordered ? 'list-decimal' : 'list-disc'} marker:text-indigo-400 marker:font-black`}>
          {items.map((it, ii) => (
            <li key={ii} className="leading-relaxed" style={it.level ? { marginLeft: '1.25rem' } : undefined}>
              {renderInline(it.text, `${k}-${ii}`)}
            </li>
          ))}
        </Tag>
      )
      continue
    }

    // --- อ้างอิง >
    if (t.startsWith('>')) {
      flushPara()
      const quote: string[] = []
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quote.push(lines[i].trim().replace(/^>\s?/, ''))
        i++
      }
      const k = key()
      out.push(
        <blockquote key={k} className="border-l-4 border-indigo-300 bg-indigo-50/50 rounded-r-xl px-4 py-2 space-y-1 font-semibold text-gray-700">
          {renderBlocks(quote.join('\n'), k)}
        </blockquote>
      )
      continue
    }

    // --- ย่อหน้าปกติ (ขึ้นบรรทัดใหม่ตามที่ครูพิมพ์)
    para.push(lines[i].replace(/\s+$/, ''))
    i++
  }
  flushPara()
  return out
}

export default function KnowledgeContent({ text, className = '' }: { text: string; className?: string }) {
  return <div className={`space-y-3 text-gray-800 text-[15px] md:text-base ${className}`}>{renderBlocks(text || '', 'k')}</div>
}
