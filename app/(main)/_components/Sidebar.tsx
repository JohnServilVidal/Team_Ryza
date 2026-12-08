'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { LayoutDashboard, Package, Users, BarChart3, ShieldAlert, ShoppingCart, Receipt, Briefcase } from 'lucide-react'
import { createClient } from '@/utils/supabase/client'

type NavLink = {
  href: string
  label: string
  icon: React.ComponentType<{ size?: number }>
  module?: string
  adminOnly?: boolean
  superOnly?: boolean
}

type RightRow = {
  right_code: string
  rights: { module: string } | { module: string }[] | null
}

// module = pangalan ng module sa "rights" table mo
// walang module = lahat pwede (Overview)
const links: NavLink[] = [
  { href: '/dashboard',  label: 'Overview',             icon: LayoutDashboard },
  { href: '/inventory',  label: 'Inventory Management', icon: Package,      module: 'Product' },
  { href: '/sales',      label: 'Sales & POS',          icon: Receipt,      module: 'Sales' },
  { href: '/pos',        label: 'POS / Checkout',       icon: ShoppingCart, module: 'Sales' },
  { href: '/payments',   label: 'Record Payment',       icon: ShoppingCart, module: 'Sales' },
  { href: '/employees',  label: 'Employees',            icon: Briefcase,    module: 'Human Resource' },
  { href: '/jobs', label: 'Jobs', icon: Briefcase, module: 'Human Resource' },
  { href: '/departments', label: 'Departments', icon: Briefcase, module: 'Human Resource' },
  { href: '/reports',    label: 'Reports & Analytics',  icon: BarChart3,    module: 'Reports' },
  { href: '/users',      label: 'User Management',      icon: Users,        adminOnly: true },
  { href: '/audit-logs', label: 'Audit Logs',           icon: ShieldAlert,  superOnly: true },
  { href: '/customers', label: 'Customers', icon: Users, module: 'Customer' },
]

export default function Sidebar() {
  const pathname = usePathname()
  const [role, setRole] = useState<string | null>(null)
  const [modules, setModules] = useState<string[]>([])

  useEffect(() => {
    const supabase = createClient()

    async function loadAccess() {
      const { data: { user } } = await supabase.auth.getUser()
      if (!user) return

      const { data: profile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single()

      const r = profile?.role ?? 'staff'

      const { data: rows } = await supabase
        .from('user_rights')
        .select('right_code, rights(module)')
        .eq('user_id', user.id)

      const mods = ((rows ?? []) as unknown as RightRow[])
        .map((x) =>
          Array.isArray(x.rights) ? x.rights[0]?.module : x.rights?.module
        )
        .filter((m): m is string => Boolean(m))

      setModules(mods)
      setRole(r)
    }

    loadAccess()
  }, [])

  const isAdmin = role === 'admin' || role === 'super_admin'

  const visible = links.filter((l) => {
    if (!role) return false
    if (l.superOnly) return role === 'super_admin'
    if (l.adminOnly) return isAdmin
    if (!l.module) return true // Overview
    return isAdmin || modules.includes(l.module)
  })

  return (

    <aside className="w-64 shrink-0 border-r border-white/10 bg-slate-950 p-4 flex flex-col">
      <h1 className="px-3 py-4 text-xl font-extrabold tracking-tight text-white">HOPE ERP</h1>

      <nav className="mt-4 flex flex-col gap-1">
        {visible.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(href + '/')
          return (
            <Link
              key={href}
              href={href}
              className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                active
                  ? 'bg-emerald-500/15 text-emerald-400'
                  : 'text-slate-400 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon size={18} />
              {label}
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}