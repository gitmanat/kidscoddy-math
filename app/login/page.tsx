'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase'

export default function LoginPage() {
  const router = useRouter()
  const [username, setUsername] = useState('')
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault()
    setError('')
    setLoading(true)

    try {
      // ใช้ .maybeSingleแทน .single() เพื่อป้องกันแอปล่มเวลาเจอข้อมูลหรือหาไม่เจอ
      const { data, error: dbError } = await supabase
        .from('users')
        .select('*')
        .eq('username', username.trim().toLowerCase())
        .eq('pin_code', pin.trim())
        .maybeSingle()

      if (dbError) {
        setError(`เกิดข้อผิดพลาดจากระบบฐานข้อมูล: ${dbError.message}`)
        setLoading(false)
        return
      }

      if (!data) {
        setError('เข้าสู่ระบบไม่สำเร็จ: ไม่พบชื่อผู้ใช้หรือรหัส PIN นี้ในระบบ')
        setLoading(false)
        return
      }

      // ไม่เก็บ PIN ลงในเครื่อง (ไฟล์อื่นๆ ไม่ได้ใช้ pin_code)
      const safeUser: any = { ...data }
      delete safeUser.pin_code
      localStorage.setItem('kidscoddy_user', JSON.stringify(safeUser))

      // เริ่มรอบการล็อกอินใหม่: ล้างรายการ "ประกาศที่เห็นแล้วในรอบนี้" เพื่อให้ประกาศแบบ "ทุกครั้งที่เข้าสู่ระบบ" แสดงอีกครั้ง
      try {
        sessionStorage.removeItem('kidscoddy_ann_session')
      } catch {
        /* ไม่เป็นไร */
      }

      // 🍪 เพิ่มบันทึก Role ลงใน Cookie เพื่อให้ Middleware ตรวจสอบได้ (อายุ 1 วัน)
      document.cookie = `kidscoddy_role=${data.role}; path=/; max-age=86400; SameSite=Lax`

      if (data.role === 'admin') {
        router.push('/admin/exercises')
      } else {
        router.push('/dashboard')
      }
    } catch (err: any) {
      console.error("Catch Error:", err)
      setError('เกิดข้อผิดพลาดในการเชื่อมต่อ: ' + err.message)
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
      <div className="bg-white p-8 rounded-2xl shadow-xl w-full max-w-md border border-indigo-50">
        {/* ส่วนหัวโลโก้สถาบัน */}
        <div className="text-center mb-8">
          <div className="inline-flex items-center justify-center w-16 h-16 rounded-full bg-indigo-600 text-white text-2xl font-bold mb-4 shadow-md">
            KC
          </div>
          <h1 className="text-2xl font-bold text-gray-800">KidsCoddy Math</h1>
          <p className="text-gray-500 text-sm mt-1">ระบบฝึกทำโจทย์คณิตศาสตร์และตรรกะออนไลน์</p>
        </div>

        {/* แจ้งเตือนเมื่อกรอกผิด */}
        {error && (
          <div className="mb-4 p-3 bg-red-50 border border-red-200 text-red-600 text-sm rounded-lg text-center font-medium">
            {error}
          </div>
        )}

        {/* ฟอร์มเข้าสู่ระบบ */}
        <form onSubmit={handleLogin} className="space-y-5">
          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              รหัสนักเรียน (Username)
            </label>
            <input
              type="text"
              required
              placeholder="เช่น kc001"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-gray-800 text-lg transition"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold text-gray-700 mb-1">
              รหัส PIN 4 หลัก
            </label>
            <input
              type="password"
              inputMode="numeric"
              maxLength={4}
              required
              placeholder="••••"
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              className="w-full px-4 py-3 rounded-xl border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 outline-none text-gray-800 text-center text-2xl tracking-[0.5em] font-bold transition"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-bold py-3.5 rounded-xl shadow-md hover:shadow-lg transition duration-200 disabled:opacity-50 text-lg cursor-pointer"
          >
            {loading ? 'กำลังตรวจสอบ...' : 'เข้าสู่ระบบ'}
          </button>
        </form>

        {/* คำแนะนำสำหรับทดสอบ */}
        <div className="mt-6 pt-4 border-t border-gray-100 text-center text-xs text-gray-400">
          บัญชีทดสอบ: นักเรียน <span className="font-mono text-gray-600">kc001</span> (PIN: <span className="font-mono text-gray-600">1234</span>)
        </div>
      </div>
    </div>
  )
}