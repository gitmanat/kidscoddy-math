import type { Ref } from 'react'
import { FINGER_COLOR, FINGER_TH, KEY_FINGER } from '@/lib/blaster/content'
import { KeyboardGuide, type BlasterGameProps } from '../BlasterGame'
import { ThaiKeys } from './thai'
import { HUD0, ROOMS, SKINS, daily, today } from './config'

type Props = BlasterGameProps & { hud: typeof HUD0; mount: Ref<HTMLDivElement>; layer: Ref<HTMLDivElement>; onToggleReload: () => void; thai?: boolean }

export default function CorridorHud({ hud, mount, layer, onToggleReload, ...props }: Props) {
  const cfg = props.sector
  const stage = cfg.stages![hud.stage] ?? { title: 'คำเตือน: บอสผู้พิทักษ์แกนยาน', text: 'ทำลายเกราะ 4 ชั้นด้วยคำยาว อย่าให้มันเข้าถึงตัว' }
  const finger = KEY_FINGER[hud.next]
  const bossRoom = hud.stage === cfg.stages!.length
  const low = hud.hp <= 5
  const armor = low ? '#ff3d5a' : hud.hp <= 10 ? '#ffb02e' : '#35e6ff'
  const cells = (total: number, filled: number, color: string) => (
    <div className="flex gap-[3px]">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className="cg-cell" style={i < filled ? { background: color, boxShadow: `0 0 8px ${color}` } : undefined} />
      ))}
    </div>
  )
  return (
    <div className="fixed inset-0 z-[60] bg-slate-950 text-white select-none overflow-hidden">
      <div ref={mount} className="absolute inset-0" />
      <div ref={layer} className="absolute inset-0 overflow-hidden pointer-events-none" />
      {hud.hurt > 0 && <div key={hud.hurt} className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 120px 30px #e11d48', animation: 'cg-hurt .6s forwards' }} />}
      <style>{`
        @keyframes cg-hurt{to{opacity:0}}
        @keyframes cg-alarm{50%{opacity:.35}}
        .cg-frame{clip-path:polygon(14px 0,100% 0,100% calc(100% - 14px),calc(100% - 14px) 100%,0 100%,0 14px);background:var(--c,#35e6ff);padding:2px;filter:drop-shadow(0 0 6px rgba(0,0,0,.6))}
        .cg-body{clip-path:inherit;background:repeating-linear-gradient(0deg,rgba(255,255,255,.035) 0 1px,transparent 1px 4px),linear-gradient(135deg,#16233a,#060b14);padding:8px 14px}
        .cg-cell{display:block;width:9px;height:16px;background:#23304a;transform:skewX(-20deg)}
        .cg-lock::before,.cg-lock::after{content:'';position:absolute;width:14px;height:14px;border:3px solid #ff3d5a}
        .cg-lock::before{left:-10px;top:-10px;border-right:0;border-bottom:0}
        .cg-lock::after{right:-10px;bottom:-10px;border-left:0;border-top:0}
      `}</style>

      <div className="absolute top-3 left-3 max-w-[19rem] space-y-2 pointer-events-none">
        <div className="cg-frame"><div className="cg-body">
          <p className="text-sm font-black">{cfg.title}</p>
          <p className="text-xs font-bold text-cyan-300">{bossRoom ? 'ห้องบอส' : ROOMS[hud.stage % 3].name}</p>
          <div className="mt-1">{cells(Math.min(hud.total, 20), Math.round((hud.done / (hud.total || 1)) * Math.min(hud.total, 20)), '#7dff9a')}</div>
        </div></div>
        {hud.phase === 'fight' && hud.words.length > 0 && (
          <div className="cg-frame" style={{ ['--c' as any]: '#ffd54a' }}><div className="cg-body">
            <p className="text-xs font-bold text-amber-300">คู่หูแปลให้</p>
            {hud.words.map((w, i) => (
              <p key={i} className="text-sm font-bold"><span className="text-lg font-black text-cyan-300">{w.en}</span> = {w.th}</p>
            ))}
          </div></div>
        )}
      </div>

      <div className="absolute top-3 right-3 w-60 space-y-2 pointer-events-none">
        <div className="cg-frame" style={{ ['--c' as any]: armor }}><div className="cg-body">
          <div className="flex justify-between text-xs font-black mb-1" style={{ color: armor }}>
            <span>{low ? 'เกราะวิกฤต!' : 'เกราะป้องกัน'}</span><span>{Math.round((hud.hp / 15) * 100)}%</span>
          </div>
          <div style={low ? { animation: 'cg-alarm 1s infinite' } : undefined}>{cells(15, hud.hp, armor)}</div>
          {hud.combo >= 5 && <p className="mt-1 text-xs font-black text-cyan-200">โล่พลังงานพร้อม</p>}
        </div></div>
        <div className="cg-frame" style={{ ['--c' as any]: '#ffb02e' }}><div className="cg-body">
          <p className="text-xs font-black text-amber-300 mb-1">{hud.boost ? 'พลังแม่นยำทำงาน x2' : `พลังแม่นยำ ${hud.combo % 20}/20`}</p>
          {cells(20, hud.boost ? 20 : hud.combo % 20, '#ffd54a')}
          <div className="flex justify-between items-end mt-2">
            <span className="text-2xl font-black tabular-nums">{String(hud.score).padStart(5, '0')}</span>
            {hud.combo > 1 && <span className="text-lg font-black italic text-amber-300">x{hud.combo}</span>}
          </div>
        </div></div>
      </div>

      {bossRoom && hud.phase === 'fight' && (
        <div className="absolute top-3 left-1/2 -translate-x-1/2 w-72 pointer-events-none">
          <div className="cg-frame" style={{ ['--c' as any]: '#ff3d5a' }}><div className="cg-body text-center">
            <p className="text-xs font-black text-rose-400 mb-1">เกราะบอส</p>
            <div className="grid grid-cols-4 gap-1">
              {[0, 1, 2, 3].map((i) => <span key={i} className="h-3 -skew-x-12" style={{ background: i < 4 - hud.done ? '#ff3d5a' : '#23304a' }} />)}
            </div>
          </div></div>
        </div>
      )}
      {hud.boost && hud.phase === 'fight' && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 90px 12px rgba(255,205,70,.55)' }} />}
      {hud.fever && hud.phase === 'fight' && <div className="absolute inset-0 pointer-events-none" style={{ boxShadow: 'inset 0 0 130px 25px rgba(255,60,210,.6)' }} />}
      {hud.streak >= 2 && hud.phase === 'fight' && (
        <p className="absolute bottom-72 right-4 text-right text-xl font-black text-fuchsia-300 pointer-events-none">
          {hud.fever ? 'FEVER ×3' : `สตรีค ${hud.streak}`}
        </p>
      )}
      {hud.banner && <p className="absolute top-1/4 inset-x-0 text-center text-3xl font-black text-rose-400 pointer-events-none" style={{ textShadow: '0 0 20px #e11d48' }}>{hud.banner}</p>}
      {hud.save.reload && (hud.phase === 'fight' || hud.phase === 'walk') && (
        <div className="absolute bottom-40 right-3 w-36 pointer-events-none">
          <div className="cg-frame" style={{ ['--c' as any]: hud.ammo <= 8 ? '#ff3d5a' : '#35e6ff' }}><div className="cg-body text-right">
            <p className="text-xs font-black text-cyan-300">{hud.reloading ? 'กำลังเติมแม็ก…' : 'กระสุน'}</p>
            <p className="text-3xl font-black tabular-nums">{hud.ammo}<span className="text-sm text-slate-400">/30</span></p>
            <p className="text-[11px] font-bold text-slate-300">SPACE = เติมแม็ก</p>
          </div></div>
        </div>
      )}
      {(hud.phase === 'fight' || hud.phase === 'walk') && hud.ammo === 0 && !hud.reloading && (
        <p className="absolute bottom-52 inset-x-0 text-center text-2xl font-black text-amber-300 pointer-events-none">กระสุนหมด! ใช้นิ้วโป้งกด SPACE</p>
      )}
      {hud.phase === 'walk' && (
        <div className="absolute top-36 left-1/2 -translate-x-1/2 w-[28rem] max-w-[90vw] text-center pointer-events-none">
          <div className="cg-frame" style={{ ['--c' as any]: bossRoom ? '#ff3d5a' : '#35e6ff' }}><div className="cg-body">
            <p className="text-2xl font-black">{stage.title}</p>
            <p className="text-cyan-100 font-bold">{stage.text}</p>
          </div></div>
        </div>
      )}
      <div className="absolute bottom-2 inset-x-0 flex flex-col items-center gap-1 pointer-events-none">
        {!props.thai && hud.next && props.guide !== 'off' && (
          <p className="px-4 py-1 border-x-4 border-cyan-300 bg-slate-950/85 text-sm font-bold">
            <span className={`inline-block px-2 mr-2 rounded uppercase text-slate-900 ${FINGER_COLOR[finger]}`}>{hud.next}</span>{FINGER_TH[finger]}
          </p>
        )}
        {props.thai ? (props.guide !== 'off' && <ThaiKeys next={hud.next} guide={props.guide} />) : (
        <div className="scale-90 origin-bottom opacity-90">
          <KeyboardGuide keys={cfg.keys} newKeys={cfg.newKeys} active={hud.next ? [hud.next] : []} guide={props.guide} last={hud.last} />
        </div>
        )}
      </div>
      {(hud.phase === 'ready' || hud.phase === 'end' || hud.paused || hud.fatal) && (
        <div className="absolute inset-0 bg-slate-950/75 flex items-center justify-center p-6 text-center">
          <div className="cg-frame max-w-md pointer-events-auto"><div className="cg-body space-y-3 !p-6">
            {hud.fatal ? (
              <><p>{hud.fatal}</p><button type="button" onClick={props.onExit} className="px-4 py-2 rounded-lg bg-slate-700">กลับ</button></>
            ) : hud.paused ? (
              <><p className="text-2xl font-black">พักเกม</p><p>ENTER เล่นต่อ, Q ออกจากภารกิจ</p></>
            ) : hud.phase === 'end' ? (
              <>
                <p className="text-2xl font-black">{hud.toast}</p>
                {hud.result && (<>
                  <p className="text-8xl font-black text-amber-300">{hud.result.rank}</p>
                  <p className="font-bold">คะแนน {hud.result.score} | ความแม่น {hud.result.acc}%</p>
                  <p className="text-sm font-bold">ความเร็วพิมพ์ {hud.result.wpm} WPM</p>
                  {hud.result.weak.length > 0 && <p className="text-sm font-bold text-amber-300">ปุ่มที่ควรฝึกต่อ: {hud.result.weak.join(' ').toUpperCase()}</p>}
                  {hud.result.daily && <p className="text-emerald-300 font-bold">ผ่านภารกิจประจำวัน ต่อเนื่อง {hud.save.days} วัน</p>}
                  {hud.result.unlocked.length > 0 && <p className="text-fuchsia-300 font-black">ปลดล็อกเลเซอร์: {hud.result.unlocked.join(', ')}</p>}
                </>)}
                <p className="text-sm text-slate-300">กด ENTER เพื่อไปต่อ</p>
              </>
            ) : (
              <>
                <p className="text-2xl font-black">{cfg.title}</p>
                <p className="text-slate-200">หุ่นยนต์ยึดยานอวกาศ! เดินลุยเข้าไปแล้วพิมพ์ตัวอักษรบนหุ่นเพื่อยิง กรอบสีเหลืองคือเป้าที่ล็อกอยู่</p>
                <p className="text-slate-300 text-sm">{cfg.intro}</p>
                <p className="text-sm font-bold text-emerald-300">ภารกิจวันนี้: {daily().text}{hud.save.dailyDate === today() ? ' (สำเร็จแล้ว)' : ''}</p>
                {hud.save.best[cfg.no] && <p className="text-sm">สถิติดีสุด: แรงก์ {hud.save.best[cfg.no].rank}, {hud.save.best[cfg.no].score} คะแนน</p>}
                <div className="text-sm text-left">
                  {SKINS.map((k, i) => (
                    <p key={k.name} className={hud.save.skin === i ? 'font-black text-cyan-300' : hud.save.unlocked.includes(i) ? '' : 'text-slate-500'}>
                      กด {i + 1}: เลเซอร์{k.name}{hud.save.unlocked.includes(i) ? '' : ` (ล็อก: ${k.need})`}
                    </p>
                  ))}
                </div>
                <button type="button" onClick={onToggleReload} className="px-4 py-2 rounded-lg border-2 border-cyan-400 text-sm font-black cursor-pointer">
                  โหมดเติมกระสุน: {hud.save.reload ? 'เปิด' : 'ปิด'} (กด R เพื่อสลับ)
                </button>
                <p className="text-amber-300 font-black">กด ENTER เพื่อเริ่ม, ESC เพื่อออก</p>
              </>
            )}
          </div></div>
        </div>
      )}
    </div>
  )
}
