'use client'

import { useEffect, useRef, useState, use, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase'
import confetti from 'canvas-confetti'
import 'katex/dist/katex.min.css'
import { InlineMath } from 'react-katex'
import RenderMathText from '@/components/RenderMathText'
import { checkAnswer, answerToTex } from '@/lib/answerMath'
import { isMultiChoice, parseChoices, normalizeMulti, toMultiString, checkMultiAnswer, circled } from '@/lib/multiChoice'
import SosChatDrawer, { type SosChatDrawerHandle } from '@/components/SosChatDrawer'
import { useClassroomPresence, getTeacherStatus } from '@/lib/chat'
import { useActivityReporter } from '@/lib/activity'
import { useAttemptTracker, type InputSource } from '@/lib/attemptTracker'
import KnowledgeModal from '@/components/KnowledgeModal'

function PracticeContent({ params }: { params: Promise<{ setId: string }> }) {
  const resolvedParams = use(params)
  const setId = resolvedParams.setId
  const router = useRouter()
  const searchParams = useSearchParams()

  // 🗺️ ทำภารกิจพิเศษ (มาจากแผนที่ภารกิจ หรือชุดนี้ผูกกับภารกิจ) -> จบ/ออกแล้วกลับไปแผนที่ภารกิจ ไม่ใช่แดชบอร์ด
  const [isQuestSet, setIsQuestSet] = useState(false)
  const fromParam = searchParams.get('from')
  // 📖 โหมดทบทวน (?review=1): เริ่มทำใหม่ด้วยคำตอบว่าง ไม่ดึงคำตอบเดิมมาเติม และไม่บันทึกคะแนน/รางวัลซ้ำ
  //    (ประวัติเดิมในฐานข้อมูลคงอยู่ ทำให้ XP/Coins รายข้อ คะแนนสูงสุด และดาว ไม่ถูกฟาร์มซ้ำ)
  const isReview = searchParams.get('review') === '1'
  const backPath = fromParam === 'exam-prep' ? '/exam-prep' : fromParam === 'quests' || isQuestSet ? '/quests' : '/dashboard'
  const backNoun = backPath === '/exam-prep' ? 'แผนที่เตรียมสอบ ม.1' : backPath === '/quests' ? 'แผนที่ภารกิจ' : 'แดชบอร์ดหลัก'

  const [student, setStudent] = useState<any>(null)
  const [problemSet, setProblemSet] = useState<any>(null)
  const [problems, setProblems] = useState<any[]>([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [loading, setLoading] = useState(true)

  // 🧭 จำด่านภารกิจที่เด็กเข้าไปทำล่าสุด ให้แผนที่ภารกิจพาโลโก้กลับมาที่นี่
  useEffect(() => {
    const from = searchParams.get('from')
    if ((from !== 'quests' && from !== 'exam-prep') || !student?.id) return
    try {
      localStorage.setItem(
        from === 'exam-prep' ? `kidscoddy_last_exam_set_${student.id}` : `kidscoddy_last_quest_set_${student.id}`,
        JSON.stringify({ setId, at: Date.now() })
      )
    } catch {}
  }, [student?.id, setId, searchParams])

  const [isSosModalOpen, setIsSosModalOpen] = useState(false)
  const [isKnowledgeOpen, setIsKnowledgeOpen] = useState(false) // 📚 popup ความรู้เรื่องนี้
  const knowledgeBeforeRef = useRef(false) // เด็กเคยเปิดอ่านความรู้ในรอบเข้าหน้านี้แล้วหรือยัง
  const [sosMessage, setSosMessage] = useState('')
  const [sosSending, setSosSending] = useState(false)
  const [sosError, setSosError] = useState('')
  const [wrongCounts, setWrongCounts] = useState<{ [problemId: string]: number }>({})
  const sosChatRef = useRef<SosChatDrawerHandle>(null)
  const { users: classroomUsers, ready: presenceReady } = useClassroomPresence(student)
  const teacherStatus = getTeacherStatus(classroomUsers)

  // ⌨️ ช่องคำตอบ / แป้นพิมพ์ / การเลื่อนไปข้อถัดไปอัตโนมัติ
  const inputRef = useRef<HTMLInputElement>(null)
  const advanceTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const tracker = useAttemptTracker() // ⏱ จับเวลา/พฤติกรรมการตอบรายครั้ง
  const [advancing, setAdvancing] = useState(false)
  // ❌ popup บอกว่าตอบผิด (เด้งกลางจอ เห็นชัด) + กันเด็กกดส่งรัว ๆ ระหว่างที่ popup แสดงอยู่
  const [wrongPopup, setWrongPopup] = useState<{ hint?: string } | null>(null)
  const wrongPopupTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const finishingRef = useRef(false) // กันจบภารกิจซ้ำ (อัตโนมัติ + กดเอง)
  // true = ใช้คีย์บอร์ดของเครื่อง / false = ซ่อนคีย์บอร์ดเครื่อง ใช้แป้นพิมพ์คณิตในแอป (ค่าเริ่มต้นของแท็บเล็ต/มือถือ)
  const [useNativeKeyboard, setUseNativeKeyboard] = useState(true)

  // เก็บคำตอบและสถานะการตรวจของแต่ละข้อ { [problemId]: string }
  const [userAnswers, setUserAnswers] = useState<{ [key: string]: string }>({})
  const [results, setResults] = useState<{ [key: string]: { isCorrect: boolean; checked: boolean; showSolution: boolean; hint?: string } }>({})

  // สถานะหน้าสรุปภารกิจ (Mission Complete)
  const [isCompleted, setIsCompleted] = useState(false)
  const [summaryData, setSummaryData] = useState({ score: 0, total: 0, stars: 0, bonusMessage: '' })
  const [savingSummary, setSavingSummary] = useState(false)

  useEffect(() => {
    const storedUser = localStorage.getItem('kidscoddy_user')
    if (!storedUser) {
      router.push('/login')
      return
    }
    const parsedUser = JSON.parse(storedUser)
    setStudent(parsedUser)
    fetchProblemSetAndData(parsedUser.id)

    // 🔥 เข้ามาทำแบบฝึก = นับ 1 วัน (นับได้วันละครั้ง ฝั่งเซิร์ฟเวอร์เป็นคนตัดสิน)
    supabase
      .rpc('record_practice_day', { p_user_id: parsedUser.id })
      .then(({ data, error }) => {
        if (error || !data?.ok) {
          console.error('record_practice_day failed:', error || data)
          return
        }
        setStudent((prev: any) => (prev ? { ...prev, streak_days: data.streak_days } : prev))
        try {
          const cur = JSON.parse(localStorage.getItem('kidscoddy_user') || '{}')
          localStorage.setItem('kidscoddy_user', JSON.stringify({ ...cur, streak_days: data.streak_days }))
        } catch {}
      })
  }, [setId, router])

  // 🟢 heartbeat: ระหว่างทำแบบฝึกก็ยังนับว่าออนไลน์อยู่
  useEffect(() => {
    const uid = student?.id
    if (!uid) return
    const ping = () => {
      if (document.visibilityState !== 'visible') return
      supabase.rpc('touch_last_seen', { p_user_id: uid }).then(
        () => {},
        () => {}
      )
    }
    ping()
    const beat = setInterval(ping, 60_000)
    document.addEventListener('visibilitychange', ping)
    return () => {
      clearInterval(beat)
      document.removeEventListener('visibilitychange', ping)
    }
  }, [student?.id])

  useEffect(() => {
    // อุปกรณ์สัมผัส (แท็บเล็ต/มือถือ) → ใช้แป้นพิมพ์คณิตในแอปเป็นค่าเริ่มต้น ไม่เด้งคีย์บอร์ดเครื่อง
    if (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) {
      setUseNativeKeyboard(false)
    }
    return () => {
      if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current)
      if (wrongPopupTimerRef.current) clearTimeout(wrongPopupTimerRef.current)
    }
  }, [])

  // โฟกัสช่องคำตอบทุกครั้งที่เปลี่ยนข้อ
  useEffect(() => {
    if (!loading) inputRef.current?.focus()
  }, [currentIndex, loading])

  const fetchProblemSetAndData = async (userId: string) => {
    try {
      // 📌 รีเซ็ตสถานะหน้าต่างสรุปผลให้ปิดลงก่อน เมื่อเข้ามาหน้าทำแบบฝึกหัดใหม่
      setIsCompleted(false)

      // 1. ดึงข้อมูลชุดโจทย์
      const { data: setData } = await supabase
        .from('problem_sets')
        .select('*')
        .eq('id', setId)
        .single()
      setProblemSet(setData)

      // 2. ดึงรายการข้อสอบทั้งหมด
      const { data: probData } = await supabase
        .from('problems')
        .select('*')
        .eq('set_id', setId)
        .order('order_num', { ascending: true })

      const loadedProblems = probData || []
      setProblems(loadedProblems)

      // 3. ดึงประวัติการทำข้อสอบเก่าของเด็กคนนี้ (ถ้ามี) เพื่อเติมคำตอบและสถานะเดิม
      const { data: subData } = await supabase
        .from('submissions')
        .select('*')
        .eq('user_id', userId)

      if (!isReview && subData && subData.length > 0) {
        const ansMap: { [key: string]: string } = {}
        const resMap: { [key: string]: { isCorrect: boolean; checked: boolean; showSolution: boolean; hint?: string } } = {}

        subData.forEach((sub) => {
          ansMap[sub.problem_id] = sub.student_answer
          resMap[sub.problem_id] = {
            isCorrect: sub.is_correct,
            checked: true,
            showSolution: false,
          }
        })

        setUserAnswers(ansMap)
        setResults(resMap)
        // กลับมาทำต่อ: เริ่มที่ข้อแรกที่ยังไม่ได้ตอบถูก (ถ้าถูกครบทุกข้อ อยู่ข้อแรกเหมือนเดิม)
        const firstTodo = loadedProblems.findIndex((pr: any) => !resMap[pr.id]?.isCorrect)
        if (firstTodo > 0) setCurrentIndex(firstTodo)
      }
    } catch (err) {
      console.error('Error fetching practice data:', err)
    } finally {
      setLoading(false)
    }
  }

  const currentProb = problems[currentIndex]
  const wrongCount = currentProb ? wrongCounts[currentProb.id] || 0 : 0

  // ⏱ เปิดข้อใหม่ = เริ่มจับเวลาใหม่
  const currentProbId = currentProb?.id ? String(currentProb.id) : ''
  useEffect(() => {
    if (!loading && currentProbId) tracker.start(currentProbId)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentProbId, loading])
  useActivityReporter({
    me: student,
    setId,
    problemId: currentProb?.id,
    problemNo: currentIndex + 1,
    total: problems.length,
    wrongCount,
    enabled: !loading && !isCompleted, // ทำจบชุดแล้ว = ไม่ได้กำลังทำ ระบบจะลบสถานะให้
  })

  // 📚 ความรู้เรื่องนี้: เด็กอ่านอย่างเดียว / แอดมิน (role = 'admin') แก้ไขได้
  const isAdmin = student?.role === 'admin'
  const knowledgeText: string = problemSet?.knowledge_text || ''
  const saveKnowledge = async (text: string): Promise<string | void> => {
    const prevText: string = problemSet?.knowledge_text || ''
    const adminName: string = student?.display_name || student?.username || 'แอดมิน'
    let warning: string | undefined

    // 1) เก็บเป็นเวอร์ชันในประวัติก่อน (ตารางเพิ่มได้อย่างเดียว) แล้วค่อยทับของจริง
    try {
      const { data: last, error: lastErr } = await supabase
        .from('problem_set_knowledge_versions')
        .select('knowledge_text')
        .eq('set_id', setId)
        .order('saved_at', { ascending: false })
        .limit(1)
      if (lastErr) throw lastErr
      const rows: any[] = []
      // ฉบับเดิมที่ยังไม่เคยอยู่ในประวัติ (เช่น เขียนไว้ก่อนมีระบบประวัติ) เก็บไว้ด้วย
      if (prevText.trim() && (!last?.length || last[0].knowledge_text !== prevText)) {
        rows.push({
          set_id: setId,
          knowledge_text: prevText,
          note: 'ฉบับก่อนแก้ไข',
          saved_by_name: null,
          saved_at: problemSet?.knowledge_updated_at || new Date(Date.now() - 1000).toISOString(),
        })
      }
      rows.push({ set_id: setId, knowledge_text: text, note: text.trim() ? null : 'ลบเนื้อหาทั้งหมด', saved_by_name: adminName })
      const { error: insErr } = await supabase.from('problem_set_knowledge_versions').insert(rows)
      if (insErr) throw insErr
    } catch (e: any) {
      console.warn('บันทึกประวัติเวอร์ชันไม่สำเร็จ:', e?.message || e)
      warning = 'บันทึกประวัติเวอร์ชันไม่สำเร็จ (ยังไม่ได้รัน sql/knowledge_tracking_and_versions.sql?) จึงย้อนกลับฉบับเดิมไม่ได้'
    }

    // 2) บันทึกเนื้อหาจริง
    const { data, error } = await supabase
      .from('problem_sets')
      .update({ knowledge_text: text, knowledge_updated_at: new Date().toISOString() })
      .eq('id', setId)
      .select('id')
    if (error) {
      throw new Error(error.message?.includes('knowledge_text') ? 'ยังไม่มีคอลัมน์ knowledge_text ในฐานข้อมูล (รัน sql/set_knowledge.sql ก่อน)' : error.message)
    }
    if (!data || data.length === 0) throw new Error('ไม่มีสิทธิ์บันทึก (ตรวจนโยบาย RLS ของตาราง problem_sets)')
    setProblemSet((prev: any) => ({ ...prev, knowledge_text: text, knowledge_updated_at: new Date().toISOString() }))
    return warning
  }

  const loadKnowledgeHistory = async () => {
    const { data, error } = await supabase
      .from('problem_set_knowledge_versions')
      .select('id, knowledge_text, note, saved_by_name, saved_at')
      .eq('set_id', setId)
      .order('saved_at', { ascending: false })
      .limit(50)
    if (error) throw new Error('โหลดประวัติไม่ได้ (ยังไม่ได้รัน sql/knowledge_tracking_and_versions.sql?)')
    return data || []
  }

  // 📚 เปิด/ปิด popup ความรู้ — เด็กเท่านั้นที่ถูกบันทึกการเปิดอ่าน (แอดมินแค่เปิดดู/แก้)
  const openKnowledge = () => {
    if (!isAdmin) {
      tracker.knowledgeOpen()
      knowledgeBeforeRef.current = true
    }
    setIsKnowledgeOpen(true)
  }
  const closeKnowledge = () => {
    if (!isAdmin) tracker.knowledgeClose()
    setIsKnowledgeOpen(false)
  }

  const closeWrongPopup = () => {
    if (wrongPopupTimerRef.current) clearTimeout(wrongPopupTimerRef.current)
    setWrongPopup(null)
    tracker.afterAttempt() // เริ่มจับเวลาการคิดครั้งต่อไปใหม่ (ไม่นับเวลาที่ popup ค้างอยู่)
    requestAnimationFrame(() => inputRef.current?.focus())
  }

  // เปลี่ยนข้อด้วยมือ (ยกเลิกตัวนับเวลาเลื่อนข้ออัตโนมัติถ้ามี)
  const goToIndex = (idx: number) => {
    if (wrongPopupTimerRef.current) clearTimeout(wrongPopupTimerRef.current)
    setWrongPopup(null)
    if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current)
    setAdvancing(false)
    setCurrentIndex(idx)
  }
  // 🚨 ส่งโจทย์ที่ติดเข้าแชทของครู (เป็นการ์ดโจทย์) + บันทึกลง student_sos_requests ให้เหมือนเดิม
  const handleSendSOSWithNote = async () => {
    if (!currentProb || !student || sosSending) return
    setSosSending(true)
    setSosError('')
    const res = await sosChatRef.current?.sendSos({
      setId,
      problemId: String(currentProb.id),
      problemNo: currentIndex + 1,
      note: sosMessage,
    })
    setSosSending(false)
    if (!res?.ok) {
      setSosError(res?.errorText || 'ส่งไม่สำเร็จ ลองใหม่อีกครั้งนะ')
      return
    }
    setIsSosModalOpen(false) // ลิ้นชักแชทจะเด้งขึ้นมาให้เด็กเห็นว่าส่งถึงครูแล้ว
    setSosMessage('')
  }


  // 👁️ เปิด/ปิดวิธีทำ: ถ้า "เปิดดู" จะบันทึกลงฐานข้อมูลว่าเด็กดูเฉลยแล้ว (และดูก่อนที่จะตอบถูกหรือไม่)
  const handleToggleSolution = async () => {
    if (!currentProb) return
    const probId = currentProb.id
    const wasOpen = !!results[probId]?.showSolution

    setResults((prev) => ({
      ...prev,
      [probId]: { ...prev[probId], showSolution: !wasOpen },
    }))

    if (wasOpen || !student || isReview) return // บันทึกเฉพาะตอนกด "เปิดดู" (โหมดทบทวนไม่แตะสถิติเดิม)

    try {
      const { data: row } = await supabase
        .from('submissions')
        .select('is_correct, viewed_solution_before_correct, viewed_solution_at')
        .eq('user_id', student.id)
        .eq('problem_id', probId)
        .maybeSingle()

      if (!row) return // ยังไม่มีการส่งคำตอบข้อนี้ (ปกติปุ่มดูเฉลยจะแสดงหลังส่งคำตอบแล้ว)

      await supabase
        .from('submissions')
        .update({
          viewed_solution: true,
          // ถ้ายังไม่เคยตอบถูกข้อนี้เลย = ดูเฉลยก่อนตอบถูก (ถ้าเคยถูกแล้วค่านี้คงเดิม)
          viewed_solution_before_correct: row.is_correct ? !!row.viewed_solution_before_correct : true,
          viewed_solution_at: row.viewed_solution_at || new Date().toISOString(),
        })
        .eq('user_id', student.id)
        .eq('problem_id', probId)
    } catch (err) {
      console.error('Error saving solution view:', err)
    }
  }

  // ตรวจคำตอบอัจฉริยะด้วย mathjs
  const handleCheckAnswer = async () => {
    if (!currentProb || advancing || wrongPopup) return
    const studentAns = (userAnswers[currentProb.id] || '').trim()
    if (!studentAns) return

    // ⏱ ถ่ายเวลา/พฤติกรรมของ "ครั้งนี้" ทันที (ก่อน await ใด ๆ) แล้วเริ่มจับเวลาครั้งถัดไป
    const metrics = { ...tracker.snapshot(), knowledge_before: knowledgeBeforeRef.current }
    tracker.afterAttempt()

    // ตรวจด้วยตัวตรวจคำตอบคณิตศาสตร์ (เศษส่วน/จำนวนคละ/สมการ/รากที่สอง/ยกกำลัง) — ดู lib/answerMath.ts
    // ข้อแบบตัวเลือก (เลือกได้หลายข้อ): ต้องเลือกตรงกับเฉลยครบพอดี / ข้อแบบเดิม: ตรวจด้วย mathjs
    const { correct: isCorrect, hint } = isMultiChoice(currentProb)
      ? checkMultiAnswer(studentAns, String(currentProb.correct_answer ?? ''))
      : checkAnswer(studentAns, String(currentProb.correct_answer ?? ''))

    // เช็กว่าข้อนี้เคยตอบถูกไปหรือยัง (ถ้าเคยถูกแล้ว จะไม่บวก XP ซ้ำ)
    const prevResult = results[currentProb.id]
    const wasAlreadyCorrect = prevResult?.checked && prevResult?.isCorrect

    const submittedIndex = currentIndex
    const newResults: { [key: string]: { isCorrect: boolean; checked: boolean; showSolution: boolean; hint?: string } } = {
      ...results,
      [currentProb.id]: { isCorrect, checked: true, showSolution: false, hint },
    }
    setResults(newResults)

    if (!isCorrect) {
      setWrongCounts((w) => ({ ...w, [currentProb.id]: (w[currentProb.id] || 0) + 1 }))
    }

    if (isCorrect) {
      confetti({ particleCount: 40, spread: 50, origin: { y: 0.7 } })

      // ✅ ตอบถูก → ไปข้อถัดไปที่ "ยังไม่ถูก" ให้อัตโนมัติ (รอ ~1 วินาทีให้เห็นผลก่อน)
      let nextIdx = -1
      for (let i = submittedIndex + 1; i < problems.length; i++) {
        if (!newResults[problems[i].id]?.isCorrect) {
          nextIdx = i
          break
        }
      }
      if (nextIdx >= 0) {
        setAdvancing(true)
        if (advanceTimerRef.current) clearTimeout(advanceTimerRef.current)
        advanceTimerRef.current = setTimeout(() => {
          // ถ้าเด็กกดเปลี่ยนข้อเองไปแล้ว จะไม่เลื่อนซ้ำ
          setCurrentIndex((cur) => (cur === submittedIndex ? nextIdx : cur))
          setAdvancing(false)
        }, 1000)
      } else if (!wasAlreadyCorrect && problems.every((p) => newResults[p.id]?.isCorrect)) {
        setAdvancing(true) // ถูกครบทุกข้อ: ล็อกปุ่มไว้จนกว่าจะจบภารกิจอัตโนมัติ
      }
    } else {
      // ❌ ตอบผิด → อยู่ข้อเดิม เด้ง popup ให้เห็นชัด ๆ แล้วให้แก้คำตอบต่อ
      setWrongPopup({ hint })
      if (wrongPopupTimerRef.current) clearTimeout(wrongPopupTimerRef.current)
      wrongPopupTimerRef.current = setTimeout(closeWrongPopup, hint ? 2800 : 2000)
    }

    // บันทึกลง Supabase submissions (นับจำนวนครั้งที่ลองตอบสะสม)
    let latestStudent = student
    if (student) {
      const { data: existingSub } = await supabase
        .from('submissions')
        .select('attempts, is_correct, student_answer, attempts_to_correct, viewed_solution')
        .eq('user_id', student.id)
        .eq('problem_id', currentProb.id)
        .maybeSingle()

      const prevAttempts = existingSub?.attempts || 0
      const nextAttempts = prevAttempts + 1
      const alreadySolvedInDb = !!existingSub?.is_correct // เคยตอบถูกข้อนี้ไปแล้ว (ดูจากฐานข้อมูล ไม่ใช่แค่หน้าจอ)

      // 🔢 ลองกี่ครั้งจนถูก "ครั้งแรก": บันทึกครั้งเดียวตอนที่ถูกครั้งแรก ครั้งที่ทบทวนทีหลังไม่นับ
      let attemptsToCorrect: number | null = existingSub?.attempts_to_correct ?? null
      if (attemptsToCorrect === null && isCorrect && !alreadySolvedInDb) {
        attemptsToCorrect = nextAttempts
      }

      await supabase.from('submissions').upsert({
        user_id: student.id,
        problem_id: currentProb.id,
        // ถ้าเคยตอบถูกแล้ว ให้คงคำตอบที่ถูกไว้ ไม่ให้การทบทวนที่ตอบพลาดทีหลังมาทับ
        student_answer: alreadySolvedInDb ? existingSub?.student_answer ?? studentAns : studentAns,
        is_correct: alreadySolvedInDb ? true : isCorrect,
        attempts: nextAttempts,
        attempts_to_correct: attemptsToCorrect,
        ...(isCorrect && !alreadySolvedInDb ? { first_correct_at: new Date().toISOString() } : {}),
      }, { onConflict: 'user_id,problem_id' })

      // 🧾 บันทึก log รายครั้ง (ไม่ให้กระทบการทำโจทย์ ถ้าบันทึกไม่สำเร็จแค่เตือนใน console)
      const attemptRow = {
        user_id: student.id,
        problem_id: currentProb.id,
        set_id: setId,
        attempt_no: nextAttempts,
        answer: studentAns.slice(0, 500),
        is_correct: isCorrect,
        is_review: alreadySolvedInDb,
        viewed_solution_before: !!existingSub?.viewed_solution,
        ...metrics,
      }
      supabase
        .from('submission_attempts')
        .insert(attemptRow)
        .then(async ({ error }) => {
          if (!error) return
          // ถ้ายังไม่ได้รัน SQL คอลัมน์ knowledge_* ให้ลองบันทึกใหม่แบบไม่มีฟิลด์ความรู้ (ไม่ให้ประวัติการตอบหาย)
          if (/knowledge_/.test(error.message || '')) {
            const { knowledge_opened, knowledge_ms, knowledge_before, ...legacy } = attemptRow
            const retry = await supabase.from('submission_attempts').insert(legacy)
            if (retry.error) console.warn('บันทึกประวัติการตอบรายครั้งไม่สำเร็จ:', retry.error.message)
            return
          }
          console.warn('บันทึกประวัติการตอบรายครั้งไม่สำเร็จ:', error.message)
        })

      // ถ้าตอบถูกครั้งแรก และยังไม่เคยถูกข้อนี้มาก่อน -> บวก +1 XP, +1 Coin และอัปเดต Streak ทันที!
      // (เช็กจากฐานข้อมูลด้วย กันเด็กตอบผิดแล้วตอบถูกซ้ำเพื่อเก็บ XP เพิ่ม)
      if (isCorrect && !wasAlreadyCorrect && !alreadySolvedInDb) {
        const todayStr = new Date().toISOString().split('T')[0] // YYYY-MM-DD (ใช้วันปัจจุบันของระบบ)

        const currentXP = (student.xp || 0) + 1
        const currentCoins = (student.coins || 0) + 1
        const newLevel = Math.floor(currentXP / 50) + 1

        const updatedStudent = {
          ...student,
          xp: currentXP,
          coins: currentCoins,
          level: newLevel,
          last_active_date: todayStr
        }
        setStudent(updatedStudent)
        latestStudent = updatedStudent

        await supabase.from('users').update({
          xp: currentXP,
          coins: currentCoins,
          level: newLevel,
          last_active_date: todayStr
        }).eq('id', student.id)

        localStorage.setItem('kidscoddy_user', JSON.stringify(updatedStudent))
      }
    }

    // 🏁 ตอบข้อนี้แล้วถูกครบทุกข้อ → จบภารกิจให้อัตโนมัติ (รอ 1.5 วิให้เด็กเห็นว่าถูกครบ)
    // ไม่ทำถ้าเข้ามาทบทวนชุดที่เคยถูกครบแล้ว (wasAlreadyCorrect)
    if (isCorrect && !wasAlreadyCorrect && problems.length > 0 && problems.every((p) => newResults[p.id]?.isCorrect)) {
      try {
        await new Promise((r) => setTimeout(r, 1500))
        if (isReview) finishReview(newResults)
        else await handleFinishMission({ results: newResults, student: latestStudent })
      } finally {
        setAdvancing(false)
      }
    }
  }

  // 📖 จบการทบทวน: แสดงสรุปเฉยๆ ไม่แตะ set_completions / ภารกิจ / XP (กันเก็บรางวัลซ้ำและกันคะแนนสูงสุดถูกทับ)
  const finishReview = (res?: typeof results) => {
    const r = res ?? results
    const total = problems.length
    const score = problems.filter((p) => r[p.id]?.isCorrect).length
    const stars = score === total && total > 0 ? 3 : score >= total / 2 ? 2 : 1
    setSummaryData({ score, total, stars, bonusMessage: '' })
    setIsCompleted(true)
    if (score > 0) confetti({ particleCount: 120, spread: 80, origin: { y: 0.6 } })
  }

  // กดปุ่มจบภารกิจและสรุปผล
  const handleFinishMission = async (override?: { results?: typeof results; student?: any }) => {
    if (finishingRef.current) return
    finishingRef.current = true
    const res = override?.results ?? results // ค่าล่าสุดที่ส่งมาจากการตอบข้อสุดท้าย (กัน state เก่า)
    const stu = override?.student ?? student
    setSavingSummary(true)
    const total = problems.length
    let score = 0

    problems.forEach((prob) => {
      if (res[prob.id]?.isCorrect) score += 1
    })

    let stars = 1
    if (score === total && total > 0) stars = 3
    else if (score >= total / 2) stars = 2

    let bonusMsg = ''

    if (stu) {
      try {
        
        // 1. บันทึกผลชุดโจทย์
        const { data: existing } = await supabase
          .from('set_completions')
          .select('stars, score')
          .eq('user_id', stu.id)
          .eq('set_id', setId)
          .maybeSingle()

        const bestStars = existing ? Math.max(existing.stars, stars) : stars
        const bestScore = existing ? Math.max(existing.score, score) : score

        await supabase.from('set_completions').upsert({
          user_id: stu.id,
          set_id: setId,
          score: bestScore,
          total_questions: total,
          stars: bestStars,
          completed_at: new Date().toISOString()
        }, { onConflict: 'user_id,set_id' })

        // 2. (Streak ย้ายไปนับตอนเข้าหน้าทำแบบฝึกแล้ว — ดู record_practice_day)
        const todayStr = new Date().toISOString().split('T')[0]
        let bonusXP = 0
        let bonusCoins = 0

        // 🌟 3. ภารกิจพิเศษ: รางวัลตามเปอร์เซ็นต์ข้อที่ตอบถูก
        //    เซิร์ฟเวอร์นับข้อที่ถูกจาก submissions จริง (ตอบมั่วจนถูกน้อยกว่าเกณฑ์ = ไม่ได้รางวัล)
        const { data: questRes, error: questErr } = await supabase.rpc('award_special_quest', {
          p_user_id: stu.id,
          p_set_id: setId,
        })

        if (questErr) {
          console.error('award_special_quest failed:', questErr)
        } else if (questRes?.ok && questRes.has_quest) {
          setIsQuestSet(true)
          const qTitle = questRes.quest_title
          if (questRes.awarded) {
            bonusXP += questRes.xp || 0
            bonusCoins += questRes.coins || 0
            const rest = questRes.percent < 100 ? ' ทำอีกครั้งให้ถูกมากขึ้นเพื่อเก็บรางวัลที่เหลือได้นะ' : ''
            bonusMsg += `⭐ ภารกิจพิเศษ "${qTitle}" ตอบถูก ${questRes.percent}% รับรางวัล +${questRes.coins} Coins และ +${questRes.xp} XP!${rest}`
          } else if (questRes.reason === 'below_min') {
            bonusMsg += `🎯 ภารกิจพิเศษ "${qTitle}" ตอบถูก ${questRes.percent}% ต้องถูกอย่างน้อย ${questRes.min_percent}% ถึงจะได้รางวัล ลองทำอีกครั้งนะ 💪`
          } else if (questRes.reason === 'no_improvement' && questRes.best_percent < 100) {
            bonusMsg += `ภารกิจพิเศษ "${qTitle}" คะแนนสูงสุดของคุณคือ ${questRes.best_percent}% ทำให้ได้มากกว่านี้เพื่อรับรางวัลเพิ่ม`
          }
        }

        // 🎁 แจ้งเด็กถ้ามีกล่องของขวัญ Streak รอรับ (ไปกดรับที่หน้าแดชบอร์ด)
        try {
          const { data: sInfo } = await supabase.rpc('get_streak_status', { p_user_id: stu.id })
          if (sInfo?.ok && sInfo.pending > 0) {
            bonusMsg += `${bonusMsg ? '\n' : ''}🎁 สะสมครบ ${sInfo.days_per_reward} วันแล้ว! กลับไปหน้าแดชบอร์ดเพื่อเปิดกล่องของขวัญรับ ${sInfo.reward_coins} เหรียญ และ ${sInfo.reward_xp ?? 0} XP`
          }
        } catch (e) {
          console.error('get_streak_status failed:', e)
        }

        const currentXP = (stu.xp || 0) + bonusXP
        const currentCoins = (stu.coins || 0) + bonusCoins
        const newLevel = Math.floor(currentXP / 50) + 1

        await supabase.from('users').update({
          last_active_date: todayStr,
          xp: currentXP,
          coins: currentCoins,
          level: newLevel
        }).eq('id', stu.id)

        const updatedStudent = { 
          ...stu, 
          last_active_date: todayStr,
          xp: currentXP,
          coins: currentCoins,
          level: newLevel
        }
        setStudent(updatedStudent)
        localStorage.setItem('kidscoddy_user', JSON.stringify(updatedStudent))

      } catch (err) {
        console.error('Error saving mission summary:', err)
      }
    }

    setSummaryData({ score, total, stars, bonusMessage: bonusMsg })
    setSavingSummary(false)
    setIsCompleted(true)
    finishingRef.current = false

    if (score > 0) {
      confetti({ particleCount: 150, spread: 90, origin: { y: 0.6 } })
    }
  }

  // ===== ตัวช่วยพิมพ์ด้วยแป้นพิมพ์คณิต (แทรก/ลบ ตรงตำแหน่งเคอร์เซอร์) =====
  const setAnswer = (value: string, source: InputSource = 'key') => {
    if (!currentProb) return
    tracker.noteInput(userAnswers[currentProb.id] || '', value, source)
    setUserAnswers((prev) => ({ ...prev, [currentProb.id]: value }))
  }

  // ☑️ ติ๊กเลือก/ยกเลิกตัวเลือก (เก็บเป็น "1,3" ในรูปแบบเดียวกับคำตอบปกติ)
  const toggleChoice = (n: number) => {
    if (!currentProb || advancing) return
    const cur = normalizeMulti(userAnswers[currentProb.id] || '')
    const next = cur.includes(n) ? cur.filter((x) => x !== n) : [...cur, n]
    setAnswer(toMultiString(next), 'choice')
  }

  const placeCaret = (pos: number) => {
    requestAnimationFrame(() => {
      const input = inputRef.current
      if (!input) return
      input.focus()
      input.setSelectionRange(pos, pos)
    })
  }

  // แทรกข้อความที่ตำแหน่งเคอร์เซอร์ caretOffset = ให้เคอร์เซอร์อยู่ห่างจากจุดเริ่มแทรกกี่ตัวอักษร (เช่น วางในวงเล็บแรก)
  const insertAtCursor = (text: string, caretOffset?: number) => {
    if (!currentProb) return
    const val = userAnswers[currentProb.id] || ''
    const start = inputRef.current?.selectionStart ?? val.length
    const end = inputRef.current?.selectionEnd ?? val.length
    setAnswer(val.slice(0, start) + text + val.slice(end), 'keypad')
    placeCaret(start + (caretOffset ?? text.length))
  }

  const backspaceAtCursor = () => {
    if (!currentProb) return
    const val = userAnswers[currentProb.id] || ''
    const start = inputRef.current?.selectionStart ?? val.length
    const end = inputRef.current?.selectionEnd ?? val.length
    if (start !== end) {
      setAnswer(val.slice(0, start) + val.slice(end), 'keypad')
      placeCaret(start)
    } else if (start > 0) {
      setAnswer(val.slice(0, start - 1) + val.slice(start), 'keypad')
      placeCaret(start - 1)
    }
  }

  const moveCaret = (delta: number) => {
    const input = inputRef.current
    if (!input) return
    const pos = Math.max(0, Math.min(input.value.length, (input.selectionStart ?? 0) + delta))
    placeCaret(pos)
  }

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center text-indigo-600 font-bold">กำลังโหลดโจทย์...</div>
  }

  // ค่าที่ใช้แสดงผลของข้อปัจจุบัน
  const currentAnswer = currentProb ? userAnswers[currentProb.id] || '' : ''
  const currentResult = currentProb ? results[currentProb.id] : undefined
  const isMulti = isMultiChoice(currentProb)
  const currentChoices = isMulti ? parseChoices(currentProb?.choices) : []
  const selectedChoices = isMulti ? normalizeMulti(currentAnswer) : []
  const answerTex = isMulti ? '' : answerToTex(currentAnswer) // '' = ยังไม่พิมพ์, null = แปลงไม่ได้ (โชว์ข้อความดิบ)
  const allCorrect = problems.length > 0 && problems.every((p) => results[p.id]?.isCorrect)
  const inputTone = currentResult?.checked
    ? currentResult.isCorrect
      ? 'border-emerald-300 bg-emerald-50/40'
      : 'border-rose-300 bg-rose-50/40'
    : 'border-gray-200'

  return (
    <div className="min-h-screen bg-gradient-to-br from-indigo-50 via-purple-50 to-pink-50 pb-12">
      {/* 📚 Popup ความรู้เรื่องนี้ (แอดมินแก้ไขได้) */}
      <KnowledgeModal
        open={isKnowledgeOpen}
        onClose={closeKnowledge}
        title={problemSet?.title}
        text={knowledgeText}
        isAdmin={isAdmin}
        onSave={saveKnowledge}
        onLoadHistory={isAdmin ? loadKnowledgeHistory : undefined}
      />

      {/* ❌ Popup ตอบผิด: เด้งกลางจอให้เห็นชัด แตะที่ไหนก็ปิดได้ (ปิดเองใน 2 วิ) */}
      {wrongPopup && (
        <div onClick={closeWrongPopup} className="fixed inset-0 bg-black/30 backdrop-blur-[2px] flex items-center justify-center z-40 p-4 cursor-pointer">
          <div className="bg-white rounded-3xl p-7 max-w-xs w-full text-center shadow-2xl border-2 border-rose-200 animate-fadeIn space-y-3">
            <div className="w-20 h-20 bg-gradient-to-tr from-rose-400 to-orange-300 rounded-3xl mx-auto flex items-center justify-center text-4xl shadow-lg shadow-rose-200 animate-bounce">🤔</div>
            <h3 className="text-xl font-black text-rose-600">ยังไม่ถูกนะ</h3>
            <p className="text-sm font-bold text-gray-600">ตอบผิด ลองคิดใหม่อีกครั้งนะ สู้ ๆ!</p>
            {wrongPopup.hint && <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-3 py-2">💬 {wrongPopup.hint}</p>}
            <button type="button" className="px-5 py-2 bg-rose-500 hover:bg-rose-600 text-white text-xs font-extrabold rounded-xl cursor-pointer">ลองใหม่ 💪</button>
          </div>
        </div>
      )}

      {/* Modal สรุปผลภารกิจ (Mission Complete) */}
      {isCompleted && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-3xl p-8 max-w-md w-full text-center shadow-2xl border border-purple-100 animate-fadeIn space-y-6">
            {/* ไอคอนฉลอง */}
            <div className="w-20 h-20 bg-gradient-to-tr from-amber-400 to-yellow-300 rounded-3xl mx-auto flex items-center justify-center text-4xl shadow-lg shadow-yellow-200 animate-bounce">
              🏆
            </div>

            <div>
              <h3 className="text-2xl font-black text-gray-800">{isReview ? 'ทบทวนเสร็จแล้ว!' : 'ภารกิจสำเร็จแล้ว!'}</h3>
              <p className="text-sm text-gray-500 mt-1">
                {isReview ? 'เก่งมาก! โหมดทบทวนไม่เพิ่ม XP/รางวัล และไม่กระทบคะแนนสูงสุดเดิมของคุณ' : 'ยอดเยี่ยมมาก! บันทึกผลคะแนนเรียบร้อยแล้ว'}
              </p>
            </div>

            {/* กล่องโชว์คะแนนรอบนี้ */}
            <div className="bg-gradient-to-r from-indigo-50 to-purple-50 border border-purple-200 p-5 rounded-2xl flex items-center justify-center gap-3">
              <span className="text-3xl">✨</span>
              <div className="text-left">
                <span className="text-xs font-bold text-purple-500 block">สรุปผลงานในชุดนี้</span>
                <span className="text-2xl font-black text-indigo-700">ถูกต้อง {summaryData.score} / {summaryData.total} ข้อ</span>
              </div>
            </div>

            {/* แสดงกล่องแจ้งเตือนโบนัส (ภารกิจพิเศษ / กล่องของขวัญ Streak รอรับ) */}
            {summaryData.bonusMessage && (
              <div className="bg-amber-50 border-2 border-amber-300 p-4 rounded-2xl text-amber-900 text-xs font-extrabold animate-pulse shadow-sm whitespace-pre-line">
                {summaryData.bonusMessage}
              </div>
            )}

            <button
              onClick={() => router.push(backPath)}
              className="w-full py-3.5 bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-extrabold rounded-2xl shadow-lg shadow-purple-200 transition cursor-pointer"
            >
              {backPath !== '/dashboard' ? '🗺️' : '🏠'} กลับสู่{backNoun}
            </button>
          </div>
        </div>
      )}

      {/* Top Navbar */}
      <header className="bg-white/80 backdrop-blur-md shadow-sm border-b border-indigo-100 px-6 py-4 sticky top-0 z-10">
        <div className="max-w-3xl mx-auto flex justify-between items-center">
          <button
            onClick={() => router.push(backPath)}
            className="text-xs font-bold text-indigo-600 hover:underline cursor-pointer"
          >
            ← ออกภารกิจ
          </button>
          <h1 className="font-extrabold text-gray-800 text-sm truncate max-w-[220px] md:max-w-md">
            {problemSet?.title}
          </h1>
          <span className="text-xs font-bold bg-indigo-100 text-indigo-700 px-3 py-1 rounded-full">
            ข้อ {currentIndex + 1} / {problems.length}
          </span>
        </div>
      </header>

      {isReview && (
        <div className="bg-indigo-600 text-white text-center text-[11px] font-extrabold px-4 py-2">
          📖 โหมดทบทวน — คำตอบถูกรีเซ็ตให้ทำใหม่ทั้งชุด • ไม่เพิ่ม XP/รางวัล • คะแนนสูงสุดเดิมของคุณไม่หาย
        </div>
      )}

      <main className="max-w-3xl mx-auto px-6 mt-6">
        {/* Question Navigator (แถบเลือกข้อด้านบน) */}
        <div className="bg-white/90 backdrop-blur-sm p-4 rounded-2xl shadow-sm border border-indigo-100 mb-6 flex flex-wrap gap-2 items-center justify-center">
          <span className="text-xs font-bold text-gray-500 mr-2">เลือกข้อ:</span>
          {problems.map((prob, idx) => {
            const res = results[prob.id]
            let badgeColor = 'bg-gray-100 text-gray-600 border-gray-200 hover:bg-gray-200'
            if (res?.checked) {
              badgeColor = res.isCorrect
                ? 'bg-emerald-500 text-white border-emerald-600 shadow-sm'
                : 'bg-rose-500 text-white border-rose-600 shadow-sm'
            }
            if (currentIndex === idx) {
              badgeColor += ' ring-2 ring-indigo-500 ring-offset-2'
            }

            return (
              <button
                key={prob.id}
                onClick={() => goToIndex(idx)}
                className={`w-9 h-9 rounded-xl font-extrabold text-xs border flex items-center justify-center transition cursor-pointer ${badgeColor}`}
              >
                {idx + 1}
              </button>
            )
          })}
        </div>

        {/* Problem Card */}
        {currentProb && (
          <div className="bg-white/95 backdrop-blur-sm p-6 md:p-8 rounded-3xl shadow-xl border border-indigo-100 space-y-6">
            <div className="flex justify-between items-center">
              <span className="px-3.5 py-1 bg-indigo-50 text-indigo-700 text-xs font-extrabold rounded-full">
                ข้อที่ {currentIndex + 1}
              </span>
            </div>

            {/* โจทย์คำถาม รองรับ LaTeX */}
            <div className="text-lg md:text-xl font-extrabold text-gray-800 leading-relaxed">
              <RenderMathText text={currentProb.question_text} />
            </div>

            {/* 🖼️ แสดงรูปภาพประกอบโจทย์ (ถ้ามี) */}
            {currentProb.image_url && (
              <div className="my-4 flex justify-center bg-white p-3 rounded-2xl border border-indigo-100 shadow-sm">
                <img
                  src={currentProb.image_url}
                  alt="รูปภาพประกอบโจทย์"
                  className="max-h-60 object-contain rounded-xl"
                />
              </div>
            )}

            {/* ฟอร์มกรอกคำตอบ + พรีวิวสมการสด */}
            <div className="space-y-3">
              <div className="flex justify-between items-center">
                <label className="block text-xs font-bold text-gray-500">
                  {isMulti ? '☑️ เลือกคำตอบที่ถูกต้อง (อาจจะมากกว่า 1 ข้อ)' : 'คำตอบของคุณ:'}
                </label>
                <div className="flex flex-wrap items-center justify-end gap-2">
                {(knowledgeText.trim() || isAdmin) && (
                  <button
                    type="button"
                    onClick={openKnowledge}
                    className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-extrabold rounded-xl border border-amber-200 transition cursor-pointer flex items-center gap-1 shadow-xs"
                  >
                    <span>📚</span> ความรู้เรื่องนี้{isAdmin && !knowledgeText.trim() && <span className="text-[10px] font-bold text-amber-600">(ยังว่าง)</span>}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setIsSosModalOpen(true)}
                  className="px-3 py-1.5 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-extrabold rounded-xl border border-rose-200 transition cursor-pointer flex items-center gap-1 shadow-xs"
                >
                  <span>🙋‍♂️</span> ติดโจทย์? ขอความช่วยเหลือจากคุณครู
                </button>
                </div>
              </div>

              {isMulti ? (
                <div className="space-y-3">
                  <div className="space-y-2.5">
                    {currentChoices.map((choiceText: string, i: number) => {
                      const n = i + 1
                      const checked = selectedChoices.includes(n)
                      const tone = checked
                        ? currentResult?.checked
                          ? currentResult.isCorrect
                            ? 'border-emerald-400 bg-emerald-50 ring-2 ring-emerald-200'
                            : 'border-rose-300 bg-rose-50 ring-2 ring-rose-100'
                          : 'border-indigo-400 bg-indigo-50 ring-2 ring-indigo-200'
                        : 'border-gray-200 bg-white hover:bg-indigo-50/50 hover:border-indigo-300'
                      return (
                        <button
                          key={i}
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() => toggleChoice(n)}
                          className={`w-full flex items-center gap-3 text-left px-4 py-3.5 rounded-2xl border-2 transition cursor-pointer active:scale-[0.99] ${tone}`}
                        >
                          <span
                            className={`w-7 h-7 shrink-0 rounded-lg border-2 flex items-center justify-center text-sm font-black transition ${
                              checked ? 'bg-indigo-600 border-indigo-600 text-white' : 'bg-white border-gray-300 text-transparent'
                            }`}
                          >
                            ✓
                          </span>
                          <span className="text-xl font-black text-purple-700 shrink-0">{circled(n)}</span>
                          <span className="flex-1 min-w-0 text-base font-bold text-gray-800 leading-relaxed">
                            <RenderMathText text={choiceText} inline />
                          </span>
                        </button>
                      )
                    })}
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={handleCheckAnswer}
                      disabled={advancing || !!wrongPopup || selectedChoices.length === 0}
                      className="flex-1 sm:flex-none px-8 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold rounded-2xl shadow-md transition cursor-pointer"
                    >
                      ส่งคำตอบ
                    </button>
                    <button
                      type="button"
                      onClick={() => setAnswer('')}
                      disabled={selectedChoices.length === 0}
                      className="px-4 py-3 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 disabled:cursor-not-allowed text-gray-600 text-xs font-extrabold rounded-2xl transition cursor-pointer"
                    >
                      🗑️ ล้างที่เลือก
                    </button>
                    <span className="text-xs font-bold text-indigo-700">
                      {selectedChoices.length > 0 ? `เลือกแล้ว: ${selectedChoices.map(circled).join(' ')}` : 'แตะที่ตัวเลือกเพื่อเลือก / ยกเลิก'}
                    </span>
                  </div>
                </div>
              ) : (
              <>
              <div className="flex gap-2">
                <input
                  ref={inputRef}
                  type="text"
                  inputMode={useNativeKeyboard ? 'text' : 'none'}
                  autoComplete="off"
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  placeholder="พิมพ์คำตอบที่นี่..."
                  value={currentAnswer}
                  onChange={(e) => setAnswer(e.target.value)}
                  onPaste={() => tracker.notePaste()}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      handleCheckAnswer()
                    }
                  }}
                  className={`flex-1 min-w-0 px-4 py-3 rounded-2xl border focus:ring-2 focus:ring-indigo-500 outline-none font-semibold text-gray-800 text-base font-mono transition ${inputTone}`}
                />
                <button
                  onClick={handleCheckAnswer}
                  disabled={advancing || !!wrongPopup || !currentAnswer.trim()}
                  className="px-6 py-3 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-40 disabled:cursor-not-allowed text-white font-extrabold rounded-2xl shadow-md transition cursor-pointer"
                >
                  ส่งคำตอบ
                </button>
              </div>

              {/* 👁️ พรีวิวคำตอบเป็นสมการคณิตศาสตร์จริง (เศษส่วนซ้อน ยกกำลัง รากที่สอง จำนวนคละ) */}
              <div className="min-h-[4.5rem] bg-gradient-to-r from-indigo-50/70 to-purple-50/70 border border-indigo-100 rounded-2xl px-4 py-3 flex items-center justify-center overflow-x-auto text-xl">
                {answerTex === '' ? (
                  <span className="text-xs text-gray-400 font-bold">👁️ พิมพ์คำตอบแล้วจะแสดงเป็นสมการตรงนี้</span>
                ) : answerTex === null ? (
                  <span className="font-mono text-base text-gray-700">{currentAnswer}</span>
                ) : (
                  <InlineMath
                    math={`\\displaystyle ${answerTex}`}
                    renderError={() => <span className="font-mono text-base text-gray-700">{currentAnswer}</span>}
                  />
                )}
              </div>
              </>
              )}
            </div>

            {/* ผลการตรวจคำตอบ */}
            {results[currentProb.id]?.checked && (
              <div
                className={`p-4 rounded-2xl text-sm font-bold flex justify-between items-center ${
                  results[currentProb.id].isCorrect
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-rose-50 text-rose-800 border border-rose-200'
                }`}
              >
                <span>
                  {results[currentProb.id].isCorrect
                    ? advancing
                      ? allCorrect
                        ? '🎉 ถูกครบทุกข้อแล้ว! กำลังสรุปผลภารกิจ...'
                        : '🎉 ถูกต้อง! ไปข้อต่อไปกันเลย...'
                      : allCorrect
                      ? '🎉 ถูกครบทุกข้อแล้ว! กดจบภารกิจได้เลย'
                      : '🎉 ถูกต้อง! เก่งมากครับ'
                    : '❌ ยังไม่ถูกต้อง ลองคิดดูใหม่อีกนิด!'}
                </span>
                {currentProb.solution_text && (
                  <button
                    onClick={handleToggleSolution}
                    className="text-xs underline cursor-pointer"
                  >
                    {results[currentProb.id].showSolution ? 'ซ่อนวิธีทำ' : 'ดูวิธีทำละเอียด'}
                  </button>
                )}
              </div>
            )}

            {currentResult?.hint && (
              <div className="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs font-bold">
                💬 {currentResult.hint}
              </div>
            )}

            {/* กล่องเฉลยวิธีทำละเอียด */}
            {results[currentProb.id]?.showSolution && currentProb.solution_text && (
              <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-sm space-y-2">
                <span className="font-extrabold block mb-1">💡 วิธีทำละเอียด:</span>
                <RenderMathText text={currentProb.solution_text} className="space-y-1" />
              </div>
            )}

            {/* ⌨️ แป้นพิมพ์คณิตศาสตร์ (กดแล้วแทรกตรงตำแหน่งเคอร์เซอร์) — ซ่อนในข้อแบบตัวเลือก */}
            {!isMulti && (
            <div className="bg-indigo-50/70 border border-indigo-100 p-3.5 rounded-2xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-extrabold text-indigo-900">⌨️ แป้นพิมพ์คณิตศาสตร์ (กดเพื่อพิมพ์):</span>
                <button
                  type="button"
                  onClick={() => setUseNativeKeyboard((v) => !v)}
                  className="px-2.5 py-1 bg-white hover:bg-indigo-100 text-indigo-700 text-[11px] font-bold rounded-lg border border-indigo-200 transition cursor-pointer"
                >
                  {useNativeKeyboard ? '📱 ซ่อนคีย์บอร์ดเครื่อง (ใช้แป้นนี้)' : '⌨️ เปิดคีย์บอร์ดเครื่อง'}
                </button>
              </div>

              {/* แถวรูปแบบพิเศษ: เศษส่วน จำนวนคละ ยกกำลัง ราก */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { key: 'frac', tex: '\\frac{\\square}{\\square}', text: '()/()', caret: 1, tip: 'เศษส่วน' },
                  { key: 'mixed', tex: '\\square\\frac{\\square}{\\square}', text: '_()/()', caret: 2, tip: 'จำนวนคละ (พิมพ์จำนวนเต็มก่อนแล้วกดปุ่มนี้)' },
                  { key: 'sq', tex: 'x^{2}', text: '^2', caret: 2, tip: 'ยกกำลังสอง' },
                  { key: 'pow', tex: 'x^{\\square}', text: '^()', caret: 2, tip: 'ยกกำลัง n' },
                  { key: 'sqrt', tex: '\\sqrt{\\square}', text: 'sqrt()', caret: 5, tip: 'รากที่สอง' },
                  { key: 'cbrt', tex: '\\sqrt[3]{\\square}', text: 'cbrt()', caret: 5, tip: 'รากที่สาม' },
                  { key: 'pi', tex: '\\pi', text: 'pi', caret: 2, tip: 'พาย' },
                ].map((b) => (
                  <button
                    key={b.key}
                    type="button"
                    title={b.tip}
                    onClick={() => insertAtCursor(b.text, b.caret)}
                    className="px-3.5 h-11 bg-amber-50 hover:bg-amber-100 text-amber-900 rounded-xl border border-amber-200 transition cursor-pointer flex items-center justify-center"
                  >
                    <InlineMath math={b.tex} />
                  </button>
                ))}
              </div>

              {/* แถวตัวแปร */}
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[11px] font-bold text-indigo-700 self-center mr-1">ตัวแปร:</span>
                {['x', 'y', 'z', 'a', 'b', 'c', 'n'].map((char) => (
                  <button
                    key={char}
                    type="button"
                    onClick={() => insertAtCursor(char)}
                    className="w-9 h-9 bg-emerald-50 hover:bg-emerald-100 text-emerald-800 font-extrabold text-xs rounded-xl border border-emerald-200 transition cursor-pointer flex items-center justify-center font-mono"
                  >
                    {char}
                  </button>
                ))}
              </div>

              {/* แถวตัวเลข */}
              <div className="flex flex-wrap gap-1.5">
                <span className="text-[11px] font-bold text-indigo-700 self-center mr-1">ตัวเลข:</span>
                {['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '.'].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => insertAtCursor(num)}
                    className="w-9 h-9 bg-white hover:bg-indigo-100 text-indigo-800 font-extrabold text-xs rounded-xl border border-indigo-200 transition cursor-pointer flex items-center justify-center"
                  >
                    {num}
                  </button>
                ))}
              </div>

              {/* แถวเครื่องหมาย */}
              <div className="flex flex-wrap gap-1.5">
                {[
                  { label: '+', val: '+' },
                  { label: '-', val: '-' },
                  { label: '×', val: '*' },
                  { label: '÷', val: '/' },
                  { label: ':', val: ':' },
                  { label: ',', val: ',' },
                  { label: '=', val: '=' },
                  { label: '≠', val: '!=' },
                  { label: '>', val: '>' },
                  { label: '<', val: '<' },
                  { label: '≥', val: '>=' },
                  { label: '≤', val: '<=' },
                  { label: '(', val: '(' },
                  { label: ')', val: ')' },
                ].map((item) => (
                  <button
                    key={item.label}
                    type="button"
                    title={item.label === ':' ? 'อัตราส่วน (เช่น 1:2 หรือ 1:2:3)' : undefined}
                    onClick={() => insertAtCursor(item.val)}
                    className="px-3 h-9 bg-purple-50 hover:bg-purple-100 text-purple-800 font-extrabold text-xs rounded-xl border border-purple-200 transition cursor-pointer flex items-center justify-center"
                  >
                    {item.label}
                  </button>
                ))}
              </div>

              {/* แถวควบคุมเคอร์เซอร์ / ลบ */}
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => moveCaret(-1)}
                  className="px-4 h-9 bg-white hover:bg-gray-100 text-gray-700 font-extrabold text-xs rounded-xl border border-gray-200 transition cursor-pointer"
                  title="เลื่อนเคอร์เซอร์ไปซ้าย"
                >
                  ◀
                </button>
                <button
                  type="button"
                  onClick={() => moveCaret(1)}
                  className="px-4 h-9 bg-white hover:bg-gray-100 text-gray-700 font-extrabold text-xs rounded-xl border border-gray-200 transition cursor-pointer"
                  title="เลื่อนเคอร์เซอร์ไปขวา"
                >
                  ▶
                </button>
                <button
                  type="button"
                  onClick={backspaceAtCursor}
                  className="px-3.5 h-9 bg-rose-50 hover:bg-rose-100 text-rose-700 font-extrabold text-xs rounded-xl border border-rose-200 transition cursor-pointer ml-auto"
                >
                  ⌫ ลบ
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAnswer('')
                    placeCaret(0)
                  }}
                  className="px-3.5 h-9 bg-gray-100 hover:bg-gray-200 text-gray-600 font-extrabold text-xs rounded-xl border border-gray-200 transition cursor-pointer"
                >
                  🗑️ ล้าง
                </button>
              </div>

              <p className="text-[11px] text-indigo-700/80 font-semibold leading-relaxed">
                💡 พิมพ์ <span className="font-mono">1/2</span> จะกลายเป็นเศษส่วนในกล่องตัวอย่างทันที · กด ▫/▫ แล้วกรอกบน/ล่างโดยใช้ ◀ ▶ ·
                จำนวนคละ: พิมพ์จำนวนเต็มก่อน (เช่น 3) แล้วกดปุ่มจำนวนคละ · กด Enter เพื่อส่งคำตอบ
              </p>
            </div>
            )}

            {/* ปุ่มเปลี่ยนข้อซ้าย-ขวา & ปุ่มส่งงาน */}
            <div className="flex justify-between items-center pt-4 border-t border-gray-100">
              <button
                disabled={currentIndex === 0}
                onClick={() => goToIndex(currentIndex - 1)}
                className="px-4 py-2 bg-gray-100 hover:bg-gray-200 disabled:opacity-40 text-gray-700 text-xs font-bold rounded-xl transition cursor-pointer"
              >
                ← ข้อก่อนหน้า
              </button>

              {currentIndex < problems.length - 1 && !allCorrect ? (
                <button
                  onClick={() => goToIndex(currentIndex + 1)}
                  className="px-5 py-2 bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold rounded-xl shadow transition cursor-pointer"
                >
                  ข้อถัดไป →
                </button>
              ) : (
                <button
                  onClick={() => (isReview ? finishReview() : handleFinishMission())}
                  disabled={savingSummary}
                  className={`px-6 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold rounded-xl shadow-lg transition cursor-pointer ${allCorrect ? 'animate-pulse' : ''}`}
                >
                  {savingSummary ? 'กำลังบันทึก...' : isReview ? '🏁 จบการทบทวน & ดูสรุปผล!' : '🏁 จบภารกิจ & ดูสรุปผล!'}
                </button>
              )}
            </div>
          </div>
        )}

        {/* Modal พิมพ์ข้อความ SOS */}
        {isSosModalOpen && (
          <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
            <div className="bg-white rounded-3xl p-6 md:p-8 max-w-md w-full shadow-2xl border border-rose-100 space-y-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">🙋‍♂️</span>
                <div>
                  <h3 className="font-black text-gray-800 text-base">ขอความช่วยเหลือจากคุณครู</h3>
                  <p className="text-xs text-gray-500">บอกให้คุณครูรู้หน่อยครับว่าติดปัญหาตรงไหน?</p>
                </div>
              </div>

              <div className="p-3 bg-indigo-50/60 rounded-2xl border border-indigo-100 text-xs text-indigo-900 font-bold">
                📌 โจทย์ข้อนี้: {String(currentProb.question_text).replace(/\\n/g, ' ').replace(/\s+/g, ' ').slice(0, 200)}
              </div>

              <textarea
                rows={3}
                value={sosMessage}
                onChange={(e) => setSosMessage(e.target.value)}
                placeholder="พิมพ์อธิบายปัญหา เช่น 'หนูกดลบเศษส่วนตรงวิธีทำไม่ถูกค่ะ' หรือ 'งงการแปลงตัวส่วน'..."
                className="w-full p-4 rounded-2xl border border-gray-200 text-xs font-semibold outline-none focus:ring-2 focus:ring-rose-500 bg-gray-50"
              />

              <div
                className={`px-4 py-2.5 rounded-2xl text-xs font-bold border ${
                  !presenceReady
                    ? 'bg-gray-50 border-gray-200 text-gray-500'
                    : teacherStatus === 'online'
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                      : teacherStatus === 'busy'
                        ? 'bg-amber-50 border-amber-200 text-amber-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                }`}
              >
                {!presenceReady
                  ? 'กำลังเช็คว่าครูอยู่ไหม...'
                  : teacherStatus === 'online'
                    ? '🟢 ครูออนไลน์อยู่ ส่งแล้วรอแป๊บเดียวนะ'
                    : teacherStatus === 'busy'
                      ? '🟡 ครูกำลังตรวจงาน อาจตอบช้านิดนึง ทำข้อต่อไปก่อนได้เลย'
                      : '⚪ ครูไม่อยู่ตอนนี้ ครูจะตอบเมื่อกลับมา แล้วหนูจะเห็นเลขแจ้งเตือนที่ปุ่ม 💬'}
              </div>
              {sosError && (
                <div className="px-4 py-2 rounded-2xl bg-rose-50 border border-rose-200 text-xs font-bold text-rose-700">{sosError}</div>
              )}

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSosModalOpen(false)}
                  className="flex-1 py-3 bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-extrabold rounded-2xl transition cursor-pointer"
                >
                  ยกเลิก
                </button>
                <button
                  type="button"
                  onClick={handleSendSOSWithNote}
                  disabled={sosSending}
                  className="flex-1 py-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs font-extrabold rounded-2xl shadow-md transition cursor-pointer"
                >
                  {sosSending ? 'กำลังส่ง...' : '🚨 ส่งให้ครู'}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
      <SosChatDrawer ref={sosChatRef} me={student} teacherStatus={teacherStatus} teacherReady={presenceReady} />
    </div>
  )
}

export default function PracticePage({ params }: { params: Promise<{ setId: string }> }) {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-indigo-600">กำลังโหลด...</div>}>
      <PracticeContent params={params} />
    </Suspense>
  )
}