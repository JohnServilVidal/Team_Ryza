'use client';

import { useState, useEffect, useCallback } from 'react';
import { createClient } from '@/utils/supabase/client';
import Link from 'next/link';
import RightsDialog from './_components/RightsDialog';

interface Profile {
  id: string;
  email: string;
  role: string;
  is_blocked?: boolean | null;
  is_approved?: boolean | null;
  created_at: string;
}

type StatusToast = {
  type: 'success' | 'error';
  text: string;
} | null;

export default function UsersPage() {
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentUserRole, setCurrentUserRole] = useState<string>('staff');
  const [loading, setLoading] = useState(true);

  const [statusToast, setStatusToast] = useState<StatusToast>(null);
  const [submitting, setSubmitting] = useState(false);

  // States para sa Add / Edit User modal
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [rightsUser, setRightsUser] = useState<Profile | null>(null);
  const [editingUser, setEditingUser] = useState<Profile | null>(null);
  const [formEmail, setFormEmail] = useState('');
  const [formRole, setFormRole] = useState('staff');
  const [formIsBlocked, setFormIsBlocked] = useState(false);

  const supabase = createClient();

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

  const canManageUsers =
    currentUserRole === 'super_admin' || currentUserRole === 'admin';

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

  // Ang rights ay para sa mga hindi admin/super_admin na kayang i-manage ng naka-login
  const canAssignRights = (target: Profile) =>
    canManageTargetRow(target) && target.role !== 'admin';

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
      .select('id, email, role, is_blocked, is_approved, created_at')
      .order('created_at', { ascending: false });

    if (error) {
      console.error('Error fetching profiles:', error);
      setProfiles([]);
      showToast('error', `Nabigong kunin ang mga user: ${error.message}`);
    } else {
      const rows = data || [];
      const scopedRows =
        activeRole === 'admin'
          ? rows.filter(
              (p) =>
                p.role !== 'super_admin' &&
                (p.role === 'staff' || p.role === 'user')
            )
          : rows;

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

  const getActiveSuperAdminsCount = () =>
    profiles.filter((p) => p.role === 'super_admin' && !(p.is_blocked ?? false))
      .length;

  const openAddModal = () => {
    if (!canManageUsers) {
      showToast('error', 'You do not have permission to add a user.');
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
      showToast('error', 'You do not have permission to edit this user.');
      return;
    }
    setEditingUser(userRow);
    setFormEmail(userRow.email);
    setFormRole(
      assignableRoles.includes(userRow.role)
        ? userRow.role
        : assignableRoles[0] || 'staff'
    );
    setFormIsBlocked(Boolean(userRow.is_blocked));
    setIsModalOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!canManageUsers) {
      showToast('error', 'You do not have permission for this action.');
      return;
    }

    const cleanEmail = formEmail.trim().toLowerCase();
    if (!cleanEmail) {
      showToast('error', "Please enter the user's email.");
      return;
    }

    if (formRole === 'super_admin' || !assignableRoles.includes(formRole)) {
      showToast('error', 'The selected role is not allowed.');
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
        showToast('error', `Error updating user: ${error.message}`);
      } else {
        showToast('success', 'User updated successfully!');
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
        is_approved: true,
      });

      if (error) {
        showToast('error', `Error adding user: ${error.message}`);
      } else {
        showToast('success', 'User added successfully!');
        setIsModalOpen(false);
        await fetchProfilesAndRole();
      }
    }

    setSubmitting(false);
  };

  const handleApproveUser = async (userId: string) => {
    if (currentUserRole !== 'super_admin') {
      showToast(
        'error',
        'Only the Super Admin has the permission to approve users..'
      );
      return;
    }

    const { error } = await supabase
      .from('profiles')
      .update({ is_approved: true })
      .eq('id', userId);

    if (error) {
      showToast('error', `Nabigong i-approve ang user: ${error.message}`);
      return;
    }

    showToast('success', 'Matagumpay na na-approve ang user.');
    await fetchProfilesAndRole();
  };

  const handleToggleBlockUser = async (targetUser: Profile) => {
    if (currentUserRole !== 'super_admin') {
      showToast(
        'error',
        'Only the Super Admin has the permission to block or disable users.'
      );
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
        `Nabigong ${nextBlockedState ? 'i-block' : 'i-unblock'} ang user: ${error.message}`
      );
      return;
    }

    showToast(
      'success',
      nextBlockedState
        ? 'Na-block / na-disable ang user.'
        : 'Na-enable ulit ang user.'
    );
    await fetchProfilesAndRole();
  };

  const handleRoleChange = async (userId: string, newRole: string) => {
    if (currentUserRole !== 'super_admin') {
      showToast(
        'error',
        'Only the Super Admin has the permission to change user roles..'
      );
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
      showToast('error', `Nabigong baguhin ang role: ${error.message}`);
      return;
    }

    showToast('success', 'Matagumpay na nabago ang role.');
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
        <div className="flex flex-wrap justify-between items-center gap-4">
          <div>
            <Link href="/" className="text-sm text-blue-400 hover:underline">
              ← Back to Dashboard
            </Link>
            <h1 className="text-3xl font-bold mt-2">
              Team &amp; System User Management
            </h1>
            <p className="text-sm text-slate-400 mt-1">
              Your Current System Access:{' '}
              <span className="text-purple-400 font-bold uppercase">
                {currentUserRole}
              </span>
            </p>
          </div>

          {canManageUsers && (
            <button
              type="button"
              onClick={openAddModal}
              className="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-2 rounded-lg transition"
            >
              + Add User
            </button>
          )}
        </div>

        <div className="bg-slate-900 border border-slate-800 rounded-xl overflow-hidden shadow-xl">
          <table className="w-full text-left text-sm text-slate-300">
            <thead className="bg-slate-800/50 text-slate-400 uppercase text-xs">
              <tr>
                <th className="p-4">User Email</th>
                <th className="p-4">Assigned System Role</th>
                <th className="p-4">Date Registered</th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-800">
              {loading ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500">
                    Loading system users...
                  </td>
                </tr>
              ) : profiles.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-4 text-center text-slate-500">
                    No users found.
                  </td>
                </tr>
              ) : (
                profiles.map((p) => {
                  const allowed = canManageTargetRow(p);

                  return (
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
                        <span
                          className={`px-2.5 py-1 rounded text-xs font-bold uppercase border ${getRoleBadgeColor(
                            p.role
                          )}`}
                        >
                          {p.role}
                        </span>
                      </td>

                      <td className="p-4 text-slate-400">
                        {new Date(p.created_at).toLocaleDateString()}
                      </td>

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
                              onChange={(e) =>
                                handleRoleChange(p.id, e.target.value)
                              }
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

                            {canAssignRights(p) && (
                              <button
                                type="button"
                                onClick={() => setRightsUser(p)}
                                className="px-2.5 py-1.5 rounded text-xs bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-200 border border-emerald-700/60 transition cursor-pointer"
                              >
                                Rights
                              </button>
                            )}

                            {allowed && (
                              <button
                                type="button"
                                onClick={() => openEditModal(p)}
                                className="px-2.5 py-1.5 rounded text-xs bg-slate-800 hover:bg-slate-700 text-white border border-slate-700 transition cursor-pointer"
                              >
                                Edit
                              </button>
                            )}
                          </div>
                        ) : currentUserRole === 'admin' && canAssignRights(p) ? (
                          <div className="flex items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setRightsUser(p)}
                              className="px-2.5 py-1.5 rounded text-xs bg-emerald-950/70 hover:bg-emerald-900/80 text-emerald-200 border border-emerald-700/60 transition cursor-pointer"
                            >
                              Rights
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-500 italic">
                            Super Admin Only
                          </span>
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
                  statusToast.type === 'success'
                    ? 'bg-emerald-400'
                    : 'bg-rose-400'
                }`}
              />
              <span>{statusToast.text}</span>
            </div>
            <span className="text-xs opacity-70">✕</span>
          </div>
        </div>
      )}

      {rightsUser && (
        <RightsDialog
          user={rightsUser}
          onClose={() => setRightsUser(null)}
          onToast={showToast}
        />
      )}

      {/* Add / Edit User Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 bg-black/70 flex items-center justify-center p-4 z-50">
          <div className="bg-slate-900 border border-slate-800 rounded-xl w-full max-w-md p-6 space-y-4">
            <h2 className="text-xl font-bold text-white">
              {editingUser ? 'Edit User' : 'Add User'}
            </h2>

            <form onSubmit={handleSaveUser} className="space-y-4">
              <div>
                <label className="block text-xs uppercase text-slate-400 mb-1">
                  Email
                </label>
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
                <label className="block text-xs uppercase text-slate-400 mb-1">
                  Role
                </label>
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
                <label
                  htmlFor="isBlockedCheckbox"
                  className="text-sm text-slate-300"
                >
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