'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';

interface Profile {
  id: string;
  email: string;
  role: string;
  is_blocked?: boolean | null;
  created_at: string;
}


export default function UsersPage() {
  const [statusMessage, setStatusMessage] = useState<{
  type: 'success' | 'error';
  text: string;
} | null>(null);
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('staff');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  // States para sa Add / Edit User modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState('staff');
  const [formIsBlocked, setFormIsBlocked] = useState(false);

  const supabase = createClient();

  const canManageUsers = currentUserRole === 'super_admin' || currentUserRole === 'admin';

  const assignableRoles =
    currentUserRole === 'super_admin'
      ? ['staff', 'tester', 'developer', 'admin']
      : ['staff'];

  const canManageTargetRow = (target: Profile) => {
    if (target.role === 'super_admin') return false;
    if (target.id === currentUserId) return false;
    if (currentUserRole === 'super_admin') return true;
    if (currentUserRole === 'admin') {
      return target.role === 'staff' || target.role === 'user';
    }
    return false;
  };

  const fetchProfilesAndRole = useCallback(async () => {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    let activeRole = 'staff';

    if (user) {
      setCurrentUserId(user.id);
      const { data: userProfile } = await supabase
        .from('profiles')
        .select('role')
        .eq('id', user.id)
        .single();

      if (userProfile?.role) {
        activeRole = userProfile.role;
        setCurrentUserRole(userProfile.role);
      }
    }

    const { data, error } = await supabase
      .from('profiles')
      .select('id, email, role, is_blocked, created_at')
      .neq('role', 'super_admin')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching profiles:', error);
      setProfiles([]);
    } else {
      const withoutSuperAdmin = (data || []).filter((p) => p.role !== 'super_admin');
      const scopedRows =
        activeRole === 'admin'
          ? withoutSuperAdmin.filter((p) => p.role === 'staff' || p.role === 'user')
          : withoutSuperAdmin;

      setProfiles(scopedRows);
    }

    setLoading(false);
  }, [supabase]);

  useEffect(() => {
    let active = true;

    const load = async () => {
      if (!active) return;
      await fetchProfilesAndRole();
    };

    void load();

    return () => {
      active = false;
    };
  }, [fetchProfilesAndRole]);

  useEffect(() => {
    if (!statusMessage) return;
    const timer = setTimeout(() => {
      setStatusMessage(null);
    }, 3500);
    return () => clearTimeout(timer);
  }, [statusMessage]);

  const openAddModal = () => {
    if (!canManageUsers) {
      alert('You do not have permission to add a user.');
      return;
    }
    setEditingUser(null);
    setFormEmail('');
    setFormRole(assignableRoles[0] || 'staff');
    setFormIsBlocked(false);
    setIsModalOpen(true);
  };

  const openEditModal = (userRow: Profile) => {
    if (!canManageTargetRow(userRow)) {
      alert('You do not have permission to edit this user.');
      return;
    }
    setEditingUser(userRow);
    setFormEmail(userRow.email);
    setFormRole(
      assignableRoles.includes(userRow.role) ? userRow.role : assignableRoles[0] || 'staff'
    );
    setFormIsBlocked(Boolean(userRow.is_blocked));
    setIsModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canManageUsers) {
      alert('You do not have permission for this action.');
      return;
    }

    const cleanEmail = formEmail.trim().toLowerCase();
    if (!cleanEmail) {
      alert('Please enter the user\'s email.');
      return;
    }

    if (formRole === 'super_admin' || !assignableRoles.includes(formRole)) {
      alert('The selected role is not allowed.');

      return;
    }

    setSubmitting(true);

    if (editingUser) {
      const { error } = await supabase
        .from('profiles')
        .update({
          email: cleanEmail,
          role: formRole,
          is_blocked: formIsBlocked,
        })
        .eq('id', editingUser.id)
        .neq('role', 'super_admin');

      if (error) {
        alert('Error updating user: ' + error.message);
      } else {
        setStatusMessage({ type: 'success', text: 'User updated successfully!' });
        setIsModalOpen(false);
        setEditingUser(null);
        await fetchProfilesAndRole();
      }
    } else {
      const newId = crypto.randomUUID();
      const { error } = await supabase.from('profiles').insert({
        id: newId,
        email: cleanEmail,
        role: formRole,
        is_blocked: formIsBlocked,
      });

      if (error) {
        alert('Error adding user: ' + error.message);
      } else {
        setStatusMessage({ type: 'success', text: 'User added successfully!' });
        setIsModalOpen(false);
        await fetchProfilesAndRole();
      }
    }

    setSubmitting(false);
  };

  const handleToggleBlock = async (userRow: Profile) => {
    if (!canManageTargetRow(userRow)) {
      alert('You do not have permission to block or unblock this user.');
      return;
    }

    const nextBlockedState = !Boolean(userRow.is_blocked);

    const { error } = await supabase
      .from('profiles')
      .update({ is_blocked: nextBlockedState })
      .eq('id', userRow.id)
      .neq('role', 'super_admin');

    if (error) {
  setStatusMessage({ type: 'error', text: 'Error updating block status: ' + error.message });
} else {
  setStatusMessage({
    type: 'success',
    text: nextBlockedState ? 'User blocked successfully.' : 'User unblocked successfully.',
  });
  await fetchProfilesAndRole();
}
  };

  const getRoleBadgeColor = (role: string) => {
    switch (role) {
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
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-400 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="text-3xl font-bold mt-2">Team &amp; System User Management</h1>
            <p className="text-sm text-slate-400 mt-1">
              Your Current System Access:{' '}
              <span className="text-purple-400 font-bold uppercase">{currentUserRole}</span>
            </p>
          </div>

          {canManageUsers && (
            <button
              onClick={openAddModal}
              className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
            >
              + Add User
            </button>
          )}
        </div>

        {statusMessage && (
        <div
          role="status"
          className={`fixed top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 z-50 flex items-center gap-3 max-w-md w-max px-4 py-3 rounded-xl border shadow-2xl backdrop-blur-md text-sm font-medium transition-all ${
            statusMessage.type === 'success'
              ? 'bg-slate-900/95 border-emerald-500/50 text-emerald-200'
              : 'bg-slate-900/95 border-red-500/50 text-red-200'
          }`}
        >
          <span
            className={`h-2 w-2 rounded-full shrink-0 ${
              statusMessage.type === 'success' ? 'bg-emerald-400' : 'bg-red-400'
            }`}
          />
          <span className="leading-snug">{statusMessage.text}</span>
          <button
            type="button"
            onClick={() => setStatusMessage(null)}
            aria-label="Close notification"
            className="text-xs text-slate-400 hover:text-white transition ml-1"
          >
            ✕
          </button>
        </div>
      )}

        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
              <tr>
                <th className="p-4">User Email</th>
                <th className="p-4">Assigned System Role</th>
                <th className="p-4">Status</th>
                <th className="p-4">Date Registered</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500">
                    Loading system users...
                  </td>
                </tr>
              ) : profiles.length === 0 ? (
                <tr>
                  <td colSpan={5} className="p-4 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                profiles.map((p) => {
                  const isBlocked = Boolean(p.is_blocked);
                  const allowed = canManageTargetRow(p);

                  return (
                    <tr key={p.id} className="hover:bg-slate-800/40">
                      <td className="p-4 font-medium text-white">{p.email}</td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-1 rounded text-xs font-bold uppercase border ${getRoleBadgeColor(
                            p.role
                          )}`}
                        >
                          {p.role}
                        </span>
                      </td>
                      <td className="p-4">
                        {isBlocked ? (
                          <span className="px-2 py-1 rounded text-xs font-semibold bg-red-900/60 text-red-300 border border-red-700">
                            Blocked
                          </span>
                        ) : (
                          <span className="px-2 py-1 rounded text-xs font-semibold bg-emerald-900/60 text-emerald-300 border border-emerald-700">
                            Active
                          </span>
                        )}
                      </td>
                      <td className="p-4 text-slate-400">
                        {new Date(p.created_at).toLocaleDateString()}
                      </td>
                      <td className="p-4 text-right space-x-2">
                        {allowed ? (
                          <>
                            <button
                              onClick={() => openEditModal(p)}
                              className="px-3 py-1 rounded text-xs bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => handleToggleBlock(p)}
                              className={`px-3 py-1 rounded text-xs font-medium border transition ${
                                isBlocked
                                  ? 'bg-emerald-900/50 hover:bg-emerald-800 text-emerald-200 border-emerald-700'
                                  : 'bg-red-900/50 hover:bg-red-800 text-red-200 border-red-700'
                              }`}
                            >
                              {isBlocked ? 'Unblock' : 'Block'}
                            </button>
                          </>
                        ) : (
                          <span className="text-xs text-slate-500 italic">Restricted</span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-white">
              {editingUser ? 'Edit User' : 'Add User'}
            </h2>

            <form onSubmit={handleSaveUser} className="space-y-4">
              <div>
                <label className="block text-xs uppercase text-slate-400 mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={formEmail}
                  onChange={(e) => setFormEmail(e.target.value)}
                  placeholder="user@example.com"
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                />
              </div>

              <div>
                <label className="block text-xs uppercase text-slate-400 mb-1">Role</label>
                <select
                  value={formRole}
                  onChange={(e) => setFormRole(e.target.value)}
                  className="w-full bg-slate-950 border border-slate-700 rounded-lg px-3 py-2 text-sm text-white focus:outline-none focus:border-blue-500"
                >
                  {assignableRoles.map((roleOption) => (
                    <option key={roleOption} value={roleOption}>
                      {roleOption}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex items-center gap-2">
                <input
                  id="isBlockedCheckbox"
                  type="checkbox"
                  checked={formIsBlocked}
                  onChange={(e) => setFormIsBlocked(e.target.checked)}
                  className="rounded border-slate-700 bg-slate-950"
                />
                <label htmlFor="isBlockedCheckbox" className="text-sm text-slate-300">
                  Block user account
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setIsModalOpen(false);
                    setEditingUser(null);
                  }}
                  className="px-4 py-2 text-sm rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 text-sm rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium disabled:opacity-50"
                >
                  {submitting ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}