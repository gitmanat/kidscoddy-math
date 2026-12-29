'use client'

import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import { CoinIcon } from '@/components/CoinIcon'
import { CompletedAvatarsBadge } from '@/components/AvatarDisplay'
import AdventureMap from '@/components/AdventureMap'

// ---------- วันที่ (เวลาท้องถิ่น) — ใช้แค่ตรวจ "เปิด/หมดเขต" ถ้า admin ตั้งไว้ ----------
const pad2 = (n: number) => String(n).padStart(2, '0')
const toLocalDateStr = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const parseDateStr = (s: string) => {
  const [y, m, d] = s.split('-').map(Number)
  return new Date(y, m - 1, d)
}
const shortThai = (s: string) => parseDateStr(s).toLocaleDateString('th-TH', { day: 'numeric', month: 'short' })
const startOf = (q: any) => (q.start_date ? toLocalDateStr(new Date(q.start_date)) : '')
const endOf = (q: any) => (q.end_date ? toLocalDateStr(new Date(q.end_date)) : '')

// ดาวตามเปอร์เซ็นต์ที่เคยทำได้สูงสุด: 100% = 3 ดาว, 80%+ = 2 ดาว, น้อยกว่านั้น = 1 ดาว
const starsFromPercent = (pct: number) => (pct >= 100 ? 3 : pct >= 80 ? 2 : 1)

export default function ExamPrepPage() {
  const router = useRouter()
  const [student, setStudent] = useState<any>(null)
  const [quests, setQuests] = useState<any[]>([])
  const [myBestPercent, setMyBestPercent] = useState<Record<string, number>>({})
  const [questCompletionsByQuest, setQuestCompletionsByQuest] = useState<Record<string, any[]>>({})
  // ความคืบหน้าของแต่ละชุดโจทย์ { [set_id]: ทำแล้วกี่ข้อ / ถูกกี่ข้อ / ทั้งหมด } และด่านที่เล่นล่าสุด
  const [setProgress, setSetProgress] = useState<Record<string, { answered: number; correct: number; total: number }>>({})
  const [lastQuestId, setLastQuestId] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [todayStr, setTodayStr] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [categoryFilter, setCategoryFilter] = useState<string>('ALL') // หมวดของด่าน: ข้อสอบเก่า / แนวข้อสอบ ฯลฯ

  useEffect(() => {
    setTodayStr(toLocalDateStr(new Date())) // เฉพาะฝั่ง client กัน prerender error
  }, [])

  useEffect(() => {
    const storedUser = localStorage.getItem('kidscoddy_user')
    if (!storedUser) {
      router.push('/login')
      return
    }
    const userData = JSON.parse(storedUser)
    setStudent(userData)
    ;(async () => {
      // 🔐 ตรวจสิทธิ์จากฐานข้อมูลล่าสุด (กันข้อมูลเก่าใน localStorage): admin หรือถูกเปิดสิทธิ์เท่านั้น
      const { data: me } = await supabase.from('users').select('role, can_exam_prep').eq('id', userData.id).maybeSingle()
      const allowed = (me?.role ?? userData.role) === 'admin' || !!me?.can_exam_prep
      if (!allowed) {
        router.replace('/dashboard')
        return
      }
      fetchQuestsData(userData.id)
    })()
  }, [router])

  const fetchQuestsData = async (userId: string) => {
    try {
      // 1. ภารกิจที่เปิดใช้งาน เรียงตามลำดับด่านที่ admin กำหนด
      const { data: questData } = await supabase
        .from('special_quests')
        .select('*')
        .eq('is_active', true)
        .eq('track', 'exam_prep') // เฉพาะด่านเตรียมสอบเข้า ม.1
        .order('stage_order', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: true })
      const loadedQuests = questData || []
      setQuests(loadedQuests)

      // 2. ประวัติพิชิตของทุกคน (ไว้โชว์เพื่อนยืนข้างด่าน)
      const { data: allQuestComps } = await supabase
        .from('quest_completions')
        .select(`quest_id, user_id, completed_at, best_percent,
          users ( id, display_name, avatar_config, avatar_url, equipped_outfit )`)
        .order('completed_at', { ascending: true })

      // 3. คะแนนจากชุดโจทย์ ไว้คำนวณคอยน์รวมที่โชว์ในกลุ่มเพื่อน (เหมือนเดิม)
      const { data: setComps } = await supabase.from('set_completions').select('user_id, set_id, score, total_questions')
      const scoreMap: Record<string, { score: number; total: number }> = {}
      setComps?.forEach((sc) => {
        scoreMap[`${sc.user_id}_${sc.set_id}`] = { score: sc.score || 0, total: sc.total_questions || 0 }
      })

      const myBest: Record<string, number> = {}
      const grouped: Record<string, any[]> = {}
      allQuestComps?.forEach((item: any) => {
        if (item.user_id === userId) myBest[item.quest_id] = item.best_percent ?? 100
        const userObj = Array.isArray(item.users) ? item.users[0] : item.users
        const questObj = loadedQuests.find((q) => q.id === item.quest_id)
        if (!userObj || !questObj) return
        const info = scoreMap[`${item.user_id}_${questObj.target_set_id}`] || { score: 0, total: 0 }
        ;(grouped[item.quest_id] ||= []).push({
          ...userObj,
          coinsEarned: info.score + Math.round((questObj.reward_coins || 0) * ((item.best_percent ?? 100) / 100)),
          isPerfect: info.total > 0 && info.score === info.total,
          completedAt: item.completed_at,
        })
      })
      Object.values(grouped).forEach((arr) => arr.sort((a, b) => b.coinsEarned - a.coinsEarned))

      setMyBestPercent(myBest)
      setQuestCompletionsByQuest(grouped)

      // 4. ความคืบหน้ารายข้อ (ทำค้างไว้กี่ข้อ) + ด่านที่เล่นล่าสุด — ถ้าส่วนนี้พังหน้ายังใช้ได้ตามปกติ
      try {
        const fetchAll = async (build: (a: number, b: number) => any) => {
          const out: any[] = []
          for (let from = 0; ; from += 1000) {
            const { data, error } = await build(from, from + 999)
            if (error || !data) break
            out.push(...data)
            if (data.length < 1000) break
          }
          return out
        }
        const setIds = new Set<string>(loadedQuests.map((q: any) => q.target_set_id).filter(Boolean))
        const probs = (await fetchAll((a, b) => supabase.from('problems').select('id, set_id').order('id').range(a, b))).filter((p) => setIds.has(p.set_id))
        const subs = await fetchAll((a, b) => supabase.from('submissions').select('problem_id, is_correct').eq('user_id', userId).order('problem_id').range(a, b))
        const subMap = new Map<string, boolean>(subs.map((x) => [x.problem_id, !!x.is_correct]))
        const prog: Record<string, { answered: number; correct: number; total: number }> = {}
        probs.forEach((p) => {
          const e = (prog[p.set_id] ||= { answered: 0, correct: 0, total: 0 })
          e.total += 1
          if (subMap.has(p.id)) {
            e.answered += 1
            if (subMap.get(p.id)) e.correct += 1
          }
        })
        setSetProgress(prog)

        // ── หาด่านที่ "ทำค้างล่าสุด" ──
        const questBySet = new Map<string, any>(
          loadedQuests.filter((q: any) => q.target_set_id).map((q: any) => [q.target_set_id, q])
        )
        const recent: { questId: string; t: number }[] = []

        // (ก) log การตอบ: ดึงเฉพาะชุดภารกิจพิเศษ (แบ่งทีละ 80 ชุดกัน URL ยาวเกิน)
        const idList = Array.from(setIds)
        for (let i = 0; i < idList.length; i += 80) {
          const { data: att, error: attErr } = await supabase
            .from('submission_attempts')
            .select('set_id, submitted_at') // ← ตรวจชื่อคอลัมน์ให้ตรงกับตารางจริง
            .eq('user_id', userId)
            .in('set_id', idList.slice(i, i + 80))
            .order('submitted_at', { ascending: false })
            .limit(100)
          if (attErr) {
            console.warn('โหลดประวัติการตอบไม่สำเร็จ:', attErr.message)
            break
          }
          att?.forEach((a: any) => {
            const q = questBySet.get(a.set_id)
            if (q) recent.push({ questId: q.id, t: Date.parse(a.submitted_at) || 0 })
          })
        }

        // (ข) ด่านที่เด็กเพิ่งเข้าไปทำบนเครื่องนี้ (จำได้แม้ยังไม่ทันตอบข้อแรก)
        try {
          const raw = localStorage.getItem(`kidscoddy_last_exam_set_${userId}`)
          if (raw) {
            const { setId, at } = JSON.parse(raw)
            const q = questBySet.get(setId)
            if (q) recent.push({ questId: q.id, t: Number(at) || 0 })
          }
        } catch {}

        // เลือก "ด่านที่ยังไม่ผ่านที่ทำล่าสุด" ก่อน ถ้าไม่มีค่อยใช้ด่านล่าสุดเฉยๆ
        recent.sort((a, b) => b.t - a.t)
        const pick = recent.find((r) => myBest[r.questId] === undefined) ?? recent[0]
        setLastQuestId(pick?.questId ?? null)
      } catch (e) {
        console.warn('โหลดความคืบหน้ารายข้อไม่สำเร็จ:', e)
      }
    } catch (err) {
      console.error('Error fetching quests:', err)
    } finally {
      setLoading(false)
    }
  }

  // แปลงภารกิจ -> ด่านบนแผนที่ (ผ่านด่าน = เคยได้รางวัลแล้ว ถ้าไม่ถึง 100% ทำซ้ำเพื่อเก็บเพิ่ม/เก็บดาวได้)
  const categories = useMemo(() => Array.from(new Set(quests.map((q) => (q.category || '').trim()).filter(Boolean))), [quests])
  const visibleQuests = useMemo(
    () => (categoryFilter === 'ALL' ? quests : quests.filter((q) => (q.category || '').trim() === categoryFilter)),
    [quests, categoryFilter]
  )
  const stages = useMemo(
    () =>
      visibleQuests.map((q) => {
        const done = myBestPercent[q.id] !== undefined
        const start = startOf(q)
        const end = endOf(q)
        let lock_reason: string | undefined
        if (!done && todayStr) {
          if (start && start > todayStr) lock_reason = `เปิด ${shortThai(start)}`
          else if (end && end < todayStr) lock_reason = 'หมดเขต'
        }
        return {
          id: q.id,
          name: q.title,
          emoji: q.emoji || '🎯',
          min_player_level: 0,
          wins: done ? 1 : 0,
          reward_coins: q.reward_coins || 0,
          // ทำแล้ว = ตอบ "ถูก" แล้ว (ข้อที่ตอบผิดยังไม่นับ)
          progress: setProgress[q.target_set_id] ? { done: setProgress[q.target_set_id].correct, total: setProgress[q.target_set_id].total } : undefined,
          reward_xp: q.reward_xp || 0,
          is_boss: q.is_boss ?? undefined, // null = ให้แผนที่ตั้งบอสท้ายโซนให้เอง
          lock_reason,
        }
      }),
    [visibleQuests, myBestPercent, todayStr, setProgress]
  )

  // ด่านที่ตัวละครควรยืน: ด่านที่เล่นล่าสุด (ไม่รู้ = ด่านที่ทำค้างไว้ด่านแรก)
  const currentId = useMemo(() => {
    if (lastQuestId && visibleQuests.some((q) => q.id === lastQuestId)) return lastQuestId
    const partial = visibleQuests.find((q) => {
      const pr = setProgress[q.target_set_id]
      return pr && pr.answered > 0 && pr.correct < pr.total && myBestPercent[q.id] === undefined
    })
    return partial?.id ?? null
  }, [visibleQuests, lastQuestId, setProgress, myBestPercent])

  const stars = useMemo(() => {
    const m: Record<string, { stars: number }> = {}
    Object.entries(myBestPercent).forEach(([id, pct]) => (m[id] = { stars: starsFromPercent(pct) }))
    return m
  }, [myBestPercent])

  const selected = quests.find((q) => q.id === selectedId) || null
  const selectedStage = stages.find((s) => s.id === selectedId) || null
  const selectedIndex = selected ? quests.findIndex((q) => q.id === selected.id) + 1 : 0
  const selProg = selected ? setProgress[selected.target_set_id] : undefined
  const isAdmin = student?.role === 'admin'

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังเปิดแผนที่เตรียมสอบ...</div>
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-blue-50 to-orange-50 pb-12">
      <header className="bg-white/85 backdrop-blur-md shadow-sm border-b border-indigo-100 px-6 py-4 sticky top-0 z-30">
        <div className="w-full flex justify-between items-center">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-indigo-600 to-blue-500 text-white flex items-center justify-center text-lg shadow-md shadow-indigo-200">🎓</div>
            <div>
              <h1 className="font-extrabold text-gray-800 text-base">เตรียมสอบเข้า ม.1</h1>
              <p className="text-xs text-indigo-600 font-bold">ข้อสอบเก่า แนวข้อสอบ แตะด่านเพื่อลุยได้เลย</p>
            </div>
          </div>
          <button onClick={() => router.push('/dashboard')} className="px-4 py-2 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-xl transition cursor-pointer">
            🏠 กลับหน้าหลัก
          </button>
        </div>
      </header>

      <main className="w-full max-w-[1000px] mx-auto px-2 sm:px-4 mt-4 sm:mt-6">
        {categories.length > 0 && (
          <div className="flex gap-2 overflow-x-auto pb-2 mb-2 px-1">
            {['ALL', ...categories].map((c) => (
              <button
                key={c}
                onClick={() => setCategoryFilter(c)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full text-xs font-extrabold border transition cursor-pointer ${
                  categoryFilter === c ? 'bg-indigo-600 text-white border-indigo-600 shadow' : 'bg-white/90 text-gray-600 border-indigo-100 hover:bg-indigo-50'
                }`}
              >
                {c === 'ALL' ? `ทั้งหมด (${quests.length})` : `${c} (${quests.filter((q) => (q.category || '').trim() === c).length})`}
              </button>
            ))}
          </div>
        )}
        {stages.length === 0 ? (
          <div className="bg-white/90 rounded-3xl p-12 text-center border border-indigo-100 space-y-3">
            <span className="text-4xl">📭</span>
            <p className="text-sm font-bold text-gray-600">ยังไม่มีด่านเตรียมสอบในหมวดนี้ รอติดตามประกาศจากคุณครูได้เลย!</p>
          </div>
        ) : (
          <AdventureMap responsive strictPath compact currentId={currentId} stages={stages} level={student?.level ?? 1} student={student} stars={stars} clearedBy={questCompletionsByQuest} onSelect={(s: any) => setSelectedId(s.id)} />
        )}
      </main>

      {/* รายละเอียดด่าน */}
      {selected && selectedStage && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-3" onClick={() => setSelectedId(null)}>
          <div className="w-full max-w-md bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] overflow-y-auto" onClick={(e) => e.stopPropagation()}>
            <div className="bg-gradient-to-r from-indigo-600 to-blue-600 text-white px-6 py-5 flex items-start gap-4">
              <div className="text-5xl leading-none">{selected.emoji || '🎯'}</div>
              <div className="min-w-0 flex-1">
                <p className="text-[11px] font-bold text-indigo-100">ด่านที่ {selectedIndex}{selectedStage.is_boss ? ' • 👑 บอส' : ''}{selected.category ? ` • ${selected.category}` : ''}</p>
                <h2 className="text-lg font-black leading-snug">{selected.title}</h2>
              </div>
              <button onClick={() => setSelectedId(null)} aria-label="ปิด" className="w-8 h-8 shrink-0 rounded-full bg-white/25 text-sm font-bold cursor-pointer">✕</button>
            </div>

            <div className="p-6 space-y-4">
              <p className="text-sm text-gray-600 leading-relaxed">{selected.description || 'ฝึกทำชุดนี้เพื่อเตรียมสอบเข้า ม.1 และรับรางวัลพิเศษ'}</p>

              <div className="flex flex-wrap items-center gap-2">
                <div className="flex items-center gap-1 text-xs font-bold text-yellow-700 bg-yellow-50 px-2.5 py-1 rounded-xl border border-yellow-200">
                  <CoinIcon className="w-4 h-4" />
                  <span>+{selected.reward_coins}</span>
                </div>
                <div className="text-xs font-bold px-2.5 py-1 rounded-xl border text-purple-700 bg-purple-50 border-purple-200">✨ +{selected.reward_xp} XP</div>
              </div>

              <p className="text-[11px] font-bold text-gray-500">🎯 ได้รางวัลตามเปอร์เซ็นต์ข้อที่ตอบถูก (ต้องถูกอย่างน้อย {selected.min_percent ?? 50}%)</p>

              {myBestPercent[selected.id] !== undefined && (
                <p className="text-xs font-black text-emerald-700">
                  {myBestPercent[selected.id] >= 100
                    ? '👑 คุณทำได้เต็ม 100% แล้ว!'
                    : `✅ คะแนนสูงสุดของคุณ ${myBestPercent[selected.id]}% — ทำอีกครั้งเพื่อเก็บรางวัลที่เหลือ`}
                </p>
              )}
              {endOf(selected) && selectedStage.wins === 0 && (
                <p className="text-[11px] font-bold text-orange-600">⏰ หมดเขต {shortThai(endOf(selected))}</p>
              )}

              {selProg && selProg.total > 0 && (
                <div className="p-3 rounded-2xl bg-orange-50 border border-orange-200 space-y-1.5">
                  <div className="flex justify-between text-xs font-black text-orange-800">
                    <span>📝 ทำแล้ว (ตอบถูก) {selProg.correct}/{selProg.total} ข้อ</span>
                    <span>เหลืออีก {Math.max(0, selProg.total - selProg.correct)} ข้อ</span>
                  </div>
                  <div className="h-2 rounded-full bg-white overflow-hidden border border-orange-100">
                    <div className="h-full bg-gradient-to-r from-amber-400 to-orange-500" style={{ width: `${(selProg.correct / selProg.total) * 100}%` }} />
                  </div>
                  {selProg.answered > selProg.correct && (
                    <p className="text-[11px] font-bold text-orange-700">ลองตอบแล้วแต่ยังไม่ถูก {selProg.answered - selProg.correct} ข้อ — กลับไปแก้ให้ถูกนะ</p>
                  )}
                </div>
              )}

              <CompletedAvatarsBadge completedUsers={questCompletionsByQuest[selected.id] || []} />

              {selectedStage.lock_reason ? (
                <div className="w-full py-3 bg-gray-100 text-gray-500 text-xs font-extrabold rounded-2xl text-center border border-gray-200">🔒 {selectedStage.lock_reason}</div>
              ) : (myBestPercent[selected.id] ?? 0) >= 100 ? (
                <div className="space-y-2">
                  <div className="w-full py-3 bg-emerald-100 text-emerald-800 text-xs font-extrabold rounded-2xl text-center border border-emerald-200">✓ พิชิตด่านนี้เต็มแล้ว</div>
                  <button
                    onClick={() => router.push(`/practice/${selected.target_set_id}?from=exam-prep&review=1`)}
                    className="w-full py-3 bg-white hover:bg-indigo-50 text-indigo-700 text-sm font-black rounded-2xl border-2 border-indigo-200 transition active:scale-[0.98] cursor-pointer"
                  >
                    📖 ทบทวนภารกิจ (เริ่มใหม่ทั้งชุด)
                  </button>
                  <p className="text-[11px] font-bold text-gray-500 text-center">โหมดทบทวนจะรีเซ็ตคำตอบให้ทำใหม่ ไม่เพิ่ม XP/รางวัล และคะแนนสูงสุดเดิมของคุณไม่หาย</p>
                </div>
              ) : (
                <button
                  onClick={() => router.push(`/practice/${selected.target_set_id}?from=exam-prep`)}
                  className="w-full py-3.5 bg-gradient-to-r from-indigo-600 to-blue-600 hover:from-indigo-700 hover:to-blue-700 text-white text-sm font-black rounded-2xl shadow-lg shadow-indigo-200 transition active:scale-95 cursor-pointer"
                >
                  {myBestPercent[selected.id] !== undefined
                    ? '🔁 ทำอีกครั้งเพื่อเก็บรางวัลเพิ่ม'
                    : selProg && selProg.answered > 0 && selProg.correct < selProg.total
                    ? `▶️ ทำต่อ (เหลืออีก ${selProg.total - selProg.correct} ข้อที่ยังไม่ถูก)`
                    : '🚀 ลุยด่านนี้เลย!'}
                </button>
              )}

              {isAdmin && (
                <button onClick={() => router.push('/admin/exam-prep')} className="w-full py-2 text-[11px] font-extrabold text-indigo-600 bg-indigo-50 hover:bg-indigo-100 rounded-xl cursor-pointer">
                  🛠️ แก้ไขลำดับ/รายละเอียดด่านนี้ (Admin)
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
