'use client';

import { useState, useEffect } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';
import { toast } from 'sonner';

interface Profile {
  id: string;
  email: string;
  role: string;
  created_at: string;
  is_blocked?: boolean;
  is_approved?: boolean;
}

export default function UsersPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentUserRole, setCurrentUserRole] = useState<string>('staff');
  const [loading, setLoading] = useState(true);
  type StatusToast = {
  type: 'success' | 'error';
  text: string;
} | null;

const [statusToast, setStatusToast] = useState<StatusToast>(null);

const showToast = (type: 'success' | 'error', text: string) => {
  setStatusToast({ type, text });
};

useEffect(() => {
  if (!statusToast) return;
  const timer = setTimeout(() => {
    setStatusToast(null);
  }, 3500);
  return () => clearTimeout(timer);
}, [statusToast]);

  const supabase = createClient();

  const fetchProfilesAndRole = async () => {
    setLoading(true);
    const { data: { user } } = await supabase.auth.getUser();
    
    if (user) {
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();
        
      if (userProfile) {
        setCurrentUserRole(userProfile.role);
      }
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) console.error('Error fetching profiles:', error);
    else setProfiles(data || []);
    setLoading(false);
  };

 useEffect(() => {
  let active = true;
  const loadData = async () => {
    await fetchProfilesAndRole();
  };
  if (active) {
    void loadData();
  }
  return () => {
    active = false;
  };
}, []);

const getActiveSuperAdminsCount = () =>
  profiles.filter((p) => p.role === 'super_admin' && !(p.is_blocked ?? false)).length;

const handleApproveUser = async (userId: string) => {
  if (currentUserRole !== 'super_admin') {
    showToast('error', 'Only the Super Admin has the permission to approve users..');
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .update({ is_approved: true })
    .eq('id', userId);

  if (error) {
    showToast('error', `Failed to approve the user: ${error.message}`);
    return;
  }

  showToast('success', 'Successfully approved the user.');
  await fetchProfilesAndRole();
};

const handleToggleBlockUser = async (targetUser: Profile) => {
  if (currentUserRole !== 'super_admin') {
    showToast('error', 'Only the Super Admin has the permission to block or disable users.');
    return;
  }

  const nextBlockedState = !(targetUser.is_blocked ?? false);
  const activeSuperAdmins = getActiveSuperAdminsCount();

  if (
    targetUser.role === 'super_admin' &&
    nextBlockedState === true &&
    activeSuperAdmins <= 1
  ) {
    showToast(
      'error',
      'Hindi maaaring i-disable o i-block ang huling natitirang Super Admin.'
    );
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .update({ is_blocked: nextBlockedState })
    .eq('id', targetUser.id);

  if (error) {
    showToast(
      'error',
      `Failed to ${nextBlockedState ? 'block' : 'unblock'} the user: ${error.message}`
    );
    return;
  }

  showToast(
    'success',
    nextBlockedState ? 'Successfully blocked the user.' : 'Successfully unblocked the user.'
  );
  await fetchProfilesAndRole();
};

const handleRoleChange = async (userId: string, newRole: string) => {
  if (currentUserRole !== 'super_admin') {
    showToast('error', 'Only the Super Admin has the permission to change user roles.');
    return;
  }

  const targetUser = profiles.find((p) => p.id === userId);
  const activeSuperAdmins = getActiveSuperAdminsCount();

  if (
    targetUser?.role === 'super_admin' &&
    newRole !== 'super_admin' &&
    activeSuperAdmins <= 1
  ) {
    showToast(
      'error',
      'Hindi maaaring tanggalin o ibaba ang role ng huling natitirang Super Admin.'
    );
    return;
  }

  const { error } = await supabase
    .from('profiles')
    .update({ role: newRole })
    .eq('id', userId);

  if (error) {
    showToast('error', `Failed to change the user's role: ${error.message}`);
    return;
  }

  showToast('success', 'Successfully changed the user\'s role.');
  await fetchProfilesAndRole();
};

const getRoleBadgeColor = (role: string) => {
  switch (role) {
    case 'super_admin':
      return 'bg-purple-900/60 text-purple-300 border-purple-700';
    case 'admin':
      return 'bg-blue-900/60 text-blue-300 border-blue-700';
    case 'developer':
      return 'bg-emerald-900/60 text-emerald-300 border-emerald-700';
    case 'tester':
      return 'bg-amber-900/60 text-amber-300 border-amber-700';
    default:
      return 'bg-slate-800 text-slate-300 border-slate-700';
  }
};

  return (
    <div className="min-h-screen bg-slate-950 text-white p-8">
      <div className="max-w-6xl mx-auto space-y-6">
        <div className="flex justify-between items-center">
          <div>
            <Link href="/" className="text-sm text-blue-400 hover:underline">← Back to Dashboard</Link>
            <h1 className="text-3xl font-bold mt-2">Team & System User Management</h1>
            <p className="text-sm text-slate-400 mt-1">
              Your Current System Access: <span className="text-purple-400 font-bold uppercase">{currentUserRole}</span>
            </p>
          </div>
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
              <tr>
                <th className="p-4">User Email</th>
                <th className="p-4">Assigned System Role</th>
                <th className="p-4">Date Registered</th>
                <th className="p-4 text-right">Role Management</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500">Loading system users...</td>
                </tr>
              ) : profiles.map((p) => (
                <tr key={p.id} className="hover:bg-slate-800/40">
                  <td className="p-4 font-medium text-white">
  <div className="flex flex-wrap items-center gap-2">
    <span>{p.email}</span>
    {p.is_approved === false ? (
      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-amber-950/80 text-amber-300 border border-amber-700/60">
        Pending
      </span>
    ) : (
      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-emerald-950/70 text-emerald-300 border border-emerald-700/50">
        Approved
      </span>
    )}
    {p.is_blocked && (
      <span className="px-2 py-0.5 rounded text-[11px] font-semibold bg-rose-950/80 text-rose-300 border border-rose-700/60">
        Blocked
      </span>
    )}
  </div>
</td>
                  <td className="p-4">
                    <span className={`px-2.5 py-1 rounded text-xs font-bold uppercase border ${getRoleBadgeColor(p.role)}`}>
                      {p.role}
                    </span>
                  </td>
                  <td className="p-4 text-slate-400">{new Date(p.created_at).toLocaleDateString()}</td>
                  <td className="p-4 text-right">
                    {currentUserRole === 'super_admin' ? (
          <div className="flex items-center justify-end gap-2">
            {p.is_approved === false && (
              <button
                type="button"
                onClick={() => handleApproveUser(p.id)}
                className="px-2.5 py-1.5 rounded text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white transition-colors cursor-pointer"
              >
                Approve
              </button>
            )}
            <select
              value={p.role}
              onChange={(e) => handleRoleChange(p.id, e.target.value)}
              className="bg-slate-950 border border-slate-700 text-white text-xs rounded p-1.5 focus:outline-none focus:border-purple-500"
            >
              <option value="staff">Staff</option>
              <option value="tester">QA / Tester</option>
              <option value="developer">Developer</option>
              <option value="admin">Admin</option>
              <option value="super_admin">Super Admin</option>
            </select>
            <button
              type="button"
              onClick={() => handleToggleBlockUser(p)}
              className={`px-2.5 py-1.5 rounded text-xs font-semibold border transition-colors cursor-pointer ${
                p.is_blocked
                  ? 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-600'
                  : 'bg-rose-950/70 hover:bg-rose-900/80 text-rose-200 border-rose-700/60'
              }`}
            >
              {p.is_blocked ? 'Enable' : 'Block'}
            </button>
          </div>
        ) : (
          <span className="text-xs text-slate-500 italic">Super Admin Only</span>
        )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
     </div>

      {statusToast && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none px-4">
          <div
            role="alert"
            onClick={() => setStatusToast(null)}
            className={`pointer-events-auto max-w-md w-full rounded-xl border px-5 py-4 shadow-2xl backdrop-blur-md transition-all flex items-center justify-between gap-4 cursor-pointer ${
              statusToast.type === 'success'
                ? 'bg-slate-900/95 border-emerald-500/60 text-emerald-200'
                : 'bg-slate-900/95 border-rose-500/60 text-rose-200'
            }`}
          >
            <div className="flex items-center gap-3 text-sm font-medium">
              <span
                className={`h-2.5 w-2.5 rounded-full shrink-0 ${
                  statusToast.type === 'success' ? 'bg-emerald-400' : 'bg-rose-400'
                }`}
              />
              <span>{statusToast.text}</span>
            </div>
            <span className="text-xs opacity-70">✕</span>
          </div>
        </div>
      )}
    </div>
  );
}