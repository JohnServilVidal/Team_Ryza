'use client'

import { useEffect } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { createClient } from '@/utils/supabase/client'

type Rule = { adminOnly?: boolean; superOnly?: boolean; module?: string }

// Dapat tugma ang module sa "module" column ng rights table
const rules: Record<string, Rule> = {
  '/users':      { adminOnly: true },
  '/audit-logs': { superOnly: true },
  '/reports':    { adminOnly: true },
  '/employees':  { adminOnly: true },
  '/inventory':  { module: 'Product' },
  '/sales':      { module: 'Sales' },
  '/pos':        { module: 'Sales' },
  '/payments':   { module: 'Sales' },
  '/customers': { module: 'Customer' },
  '/jobs':       { module: 'Human Resource' },
  '/departments': { module: 'Human Resource' },
}

export default function RouteGuard() {
  const pathname = usePathname()
  const router = useRouter()

  useEffect(() => {
    const key = Object.keys(rules).find(
      (p) => pathname === p || pathname.startsWith(p + '/')
    )
    if (!key) return
    const rule = rules[key]

    const supabase = createClient()
    async function check() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) {
        router.replace('/login')
        return
      }

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      const role = profile?.role ?? 'staff'
      const isAdmin = role === 'admin' || role === 'super_admin'

      let ok = false
      if (rule.superOnly) ok = role === 'super_admin'
      else if (rule.adminOnly) ok = isAdmin
      else if (isAdmin) ok = true
      else if (rule.module) {
        const { data: rows } = await supabase
          .from('user_rights')
          .select('rights(module)')
          .eq('user_id', user.id)

        ok = (rows ?? []).some((r) => {
          const rel = (r as unknown as {
            rights: { module: string } | { module: string }[] | null
          }).rights
          const m = Array.isArray(rel) ? rel[0]?.module : rel?.module
          return m === rule.module
        })
      }

      if (!ok) {
        toast.error('You do not have access to that page.')
        router.replace('/dashboard')
      }
    }
    check()
  }, [pathname, router])

  return null
}