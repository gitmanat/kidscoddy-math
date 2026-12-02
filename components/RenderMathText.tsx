'use client'

import 'katex/dist/katex.min.css'
import { InlineMath } from 'react-katex'

// แสดงข้อความ + LaTeX ($...$) โดยรองรับการขึ้นบรรทัดใหม่ (\n และ \\n จาก JSON)
// ใช้ร่วมกันทั้งหน้า admin และหน้า practice เพื่อให้แสดงผลตรงกัน 100%
export default function RenderMathText({
  text,
  className = 'space-y-1.5 leading-relaxed',
  inline = false,
}: {
  text: string
  className?: string
  inline?: boolean // true = ใช้ในตัวเลือก (ไม่ห่อเป็นหลาย div)
}) {
  if (!text) return null

  const cleanText = String(text)
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/\\n/g, '\n')

  const renderLine = (line: string) =>
    line.split(/(\$[^$]+\$)/g).map((part, pIdx) => {
      if (part.startsWith('$') && part.endsWith('$') && part.length > 2) {
        return <InlineMath key={pIdx} math={part.slice(1, -1).trim()} />
      }
      return <span key={pIdx} style={{ whiteSpace: 'pre-wrap' }}>{part}</span>
    })

  if (inline) {
    return <span>{renderLine(cleanText.replace(/\n/g, ' '))}</span>
  }

  return (
    <div className={className}>
      {cleanText.split('\n').map((line, i) => (
        <div key={i} className="min-h-[1.25rem]">
          {renderLine(line)}
        </div>
      ))}
    </div>
  )
}
