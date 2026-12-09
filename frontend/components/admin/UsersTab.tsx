'use client'

import React, { useEffect, useState } from 'react'
import { apiClient } from '@/lib/api'

interface Row { name: string | null; email: string; new: boolean; created_at: string | null; last_login_at: string | null }
interface Daily { day: string; new_users: number; signed_in: number }
interface Resp { date: string; daily: Daily[]; users: Row[] }

const time = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' }) : '—'

/** Admin-only: which real users signed up / signed in on a day (India time). */
export function UsersTab() {
  const [date, setDate] = useState<string>('')
  const [data, setData] = useState<Resp | null>(null)
  const [err, setErr] = useState('')

  useEffect(() => {
    let live = true
    apiClient
      .get('/api/v1/admin/users', { params: date ? { date } : {} })
      .then((r) => { if (live) { setData(r.data); setErr('') } })
      .catch(() => live && setErr('Could not load users (superuser access required).'))
    return () => { live = false }
  }, [date])

  if (err) return <p className="text-sm text-red-600">{err}</p>
  if (!data) return <p className="text-sm text-gray-500">Loading…</p>

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {data.daily.map((d) => (
          <button
            key={d.day}
            onClick={() => setDate(d.day)}
            className={`rounded-lg border px-3 py-2 text-left text-xs ${d.day === data.date ? 'border-blue-600 bg-blue-50' : 'border-gray-200'}`}
          >
            <div className="font-semibold">{d.day}</div>
            <div>{d.signed_in} signed in · {d.new_users} new</div>
          </button>
        ))}
      </div>
      <table className="w-full text-left text-sm">
        <thead><tr className="border-b text-xs uppercase text-gray-500"><th className="py-2">Name</th><th>Email</th><th>Last seen</th><th /></tr></thead>
        <tbody>
          {data.users.map((u) => (
            <tr key={u.email} className="border-b">
              <td className="py-2">{u.name || '—'}</td>
              <td>{u.email}</td>
              <td>{time(u.last_login_at ?? u.created_at)}</td>
              <td>{u.new && <span className="rounded bg-green-100 px-2 py-0.5 text-xs text-green-700">New</span>}</td>
            </tr>
          ))}
          {data.users.length === 0 && <tr><td colSpan={4} className="py-4 text-gray-500">No users on {data.date}.</td></tr>}
        </tbody>
      </table>
    </div>
  )
}
