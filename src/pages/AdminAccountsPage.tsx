import React, { useEffect, useState } from 'react';
import { Trash2, UserPlus, ShieldCheck, UserCheck, KeyRound } from 'lucide-react';
import { apiRequest, formatDateTime } from '../api';
import { useAuth } from '../context/AuthContext';
import type { User, UserRole } from '../types';

export function AdminAccountsPage() {
  const { user: currentUser } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState<UserRole>('seller');
  const [submitting, setSubmitting] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [changingPassword, setChangingPassword] = useState(false);

  async function loadUsers() {
    try {
      const res = await apiRequest<{ users: User[] }>('/api/admin/users');
      setUsers(res.users);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load accounts');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadUsers();
  }, []);

  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setSubmitting(true);
    try {
      const res = await apiRequest<{ user: User }>('/api/admin/users', {
        method: 'POST',
        body: JSON.stringify({
          username,
          full_name: fullName,
          password,
          role,
        }),
      });
      setUsers((prev) => [...prev, res.user]);
      setUsername('');
      setFullName('');
      setPassword('');
      setRole('seller');
      setSuccess(`Account "${res.user.username}" (${res.user.role}) created successfully.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create account');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDeleteUser(target: User) {
    setError('');
    setSuccess('');
    try {
      await apiRequest(`/api/admin/users/${target.id}`, { method: 'DELETE' });
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      setSuccess(`Deleted account "${target.username}".`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete account');
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSuccess('');
    setChangingPassword(true);
    try {
      await apiRequest('/api/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
        }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setSuccess('Your admin password has been updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update password');
    } finally {
      setChangingPassword(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#dc2626]">
        <h2 className="text-2xl font-black text-red-700">Admin Account Management</h2>
        <p className="mt-1 text-sm font-semibold text-zinc-950">
          Seller / Admin အကောင့်အသစ်များ Register လုပ်ပေးနိုင်ပြီး မလိုအပ်တော့သော အကောင့်များကိုလည်း ဖျက်ပစ်နိုင်ပါသည်။
        </p>
      </div>

      {error && (
        <div className="rounded-xl border-2 border-zinc-950 bg-red-600 px-4 py-3 text-sm font-bold text-yellow-50">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-xl border-2 border-zinc-950 bg-yellow-100 px-4 py-3 text-sm font-bold text-zinc-950">
          {success}
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-5">
        {/* Register Form (Admin Only) */}
        <form
          onSubmit={handleCreateUser}
          className="lg:col-span-2 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4 self-start"
        >
          <div className="flex items-center gap-2 border-b-2 border-red-600 pb-3">
            <UserPlus className="h-5 w-5 text-red-700" />
            <h3 className="text-lg font-black text-red-700">Register New Account</h3>
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Full Name
            </label>
            <input
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="e.g. Mg Mg (Seller)"
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Username
            </label>
            <input
              type="text"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="e.g. seller1"
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Password (min 6 chars)
            </label>
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter password"
              minLength={6}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Role
            </label>
            <select
              value={role}
              onChange={(e) => setRole(e.target.value as UserRole)}
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold text-zinc-950 focus:border-red-600 focus:outline-none"
            >
              <option value="seller">Seller</option>
              <option value="admin">Admin</option>
            </select>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-2.5 text-sm font-black uppercase text-yellow-50 shadow-[3px_3px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Creating...' : 'Create Account'}
          </button>
        </form>

        {/* Accounts List */}
        <div className="lg:col-span-3 rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b]">
          <h3 className="mb-4 border-b-2 border-red-600 pb-3 text-lg font-black text-red-700">
            Registered Accounts ({users.length})
          </h3>

          {loading ? (
            <p className="text-sm font-bold text-zinc-800">Loading accounts...</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-zinc-950 text-xs font-black uppercase text-red-700">
                    <th className="py-2 pr-3">Account</th>
                    <th className="py-2 pr-3">Role</th>
                    <th className="py-2 pr-3">Created</th>
                    <th className="py-2 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-950/20">
                  {users.map((u) => {
                    const isSelf = u.id === currentUser?.id;
                    return (
                      <tr key={u.id} className="font-semibold">
                        <td className="py-3 pr-3">
                          <div className="font-black text-zinc-950">{u.full_name}</div>
                          <div className="text-xs font-bold text-red-700">@{u.username}</div>
                        </td>
                        <td className="py-3 pr-3">
                          <span
                            className={`inline-flex items-center gap-1 rounded-full border border-zinc-950 px-2.5 py-0.5 text-xs font-extrabold uppercase ${
                              u.role === 'admin'
                                ? 'bg-red-600 text-yellow-50'
                                : 'bg-yellow-200 text-zinc-950'
                            }`}
                          >
                            {u.role === 'admin' ? (
                              <ShieldCheck className="h-3 w-3" />
                            ) : (
                              <UserCheck className="h-3 w-3" />
                            )}
                            {u.role}
                          </span>
                        </td>
                        <td className="py-3 pr-3 text-xs text-zinc-900">
                          <div>{u.created_at ? formatDateTime(u.created_at) : '-'}</div>
                          {u.created_by_username && (
                            <div className="text-red-700">by @{u.created_by_username}</div>
                          )}
                        </td>
                        <td className="py-3 text-right">
                          {isSelf ? (
                            <span className="text-xs font-bold text-zinc-700">Current</span>
                          ) : (
                            <button
                              onClick={() => handleDeleteUser(u)}
                              className="inline-flex items-center gap-1 rounded-lg border-2 border-zinc-950 bg-red-600 px-2.5 py-1.5 text-xs font-extrabold text-yellow-50 hover:bg-red-700 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Delete
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Change Admin Password */}
      <form
        onSubmit={handleChangePassword}
        className="rounded-2xl border-2 border-zinc-950 bg-yellow-50 p-5 shadow-[4px_4px_0px_0px_#09090b] space-y-4"
      >
        <div className="flex items-center gap-2 border-b-2 border-red-600 pb-3">
          <KeyRound className="h-5 w-5 text-red-700" />
          <h3 className="text-lg font-black text-red-700">Change My Password</h3>
        </div>

        <div className="grid gap-4 sm:grid-cols-3 sm:items-end">
          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              Current Password *
            </label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-extrabold uppercase text-zinc-950">
              New Password (min 6 chars) *
            </label>
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              minLength={6}
              required
              className="w-full rounded-lg border-2 border-zinc-950 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>
          <button
            type="submit"
            disabled={changingPassword}
            className="rounded-xl border-2 border-zinc-950 bg-red-600 px-5 py-2.5 text-sm font-black uppercase text-yellow-50 shadow-[3px_3px_0px_0px_#09090b] hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {changingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
}
