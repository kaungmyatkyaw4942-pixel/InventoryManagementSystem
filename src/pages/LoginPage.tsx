import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Boxes, Lock, User as UserIcon } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await login(username, password);
      navigate('/inventory');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-yellow-100 px-4 py-8 text-zinc-950">
      <div className="w-full max-w-md rounded-2xl border-4 border-zinc-950 bg-yellow-50 p-6 sm:p-8 shadow-[8px_8px_0px_0px_#dc2626]">
        <div className="mb-6 flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border-2 border-zinc-950 bg-red-600 text-yellow-50">
            <Boxes className="h-7 w-7" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-red-700">Inventory System</h1>
            <p className="text-xs font-bold text-zinc-950">
              Admin-Managed Accounts · Sign In Only
            </p>
          </div>
        </div>

        <div className="mb-5 rounded-xl border-2 border-red-600 bg-yellow-100 p-3 text-xs font-semibold text-zinc-950">
          <p className="font-black text-red-700">အကောင့်စနစ် (Account Notice):</p>
          <p className="mt-1">
            Public Register မရှိပါ။ Admin က ဖန်တီးပေးထားသော Account ဖြင့်သာ Login ဝင်ရပါမည်။
          </p>
          <p className="mt-1.5 font-bold text-red-700">
            Default Admin → Username: <span className="underline text-zinc-950">admin</span> / Password:{' '}
            <span className="underline text-zinc-950">admin123</span>
          </p>
        </div>

        {error && (
          <div className="mb-4 rounded-lg border-2 border-zinc-950 bg-red-600 px-4 py-2.5 text-sm font-bold text-yellow-50">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-extrabold text-zinc-950">
              Username
            </label>
            <div className="relative">
              <UserIcon className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-700" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                placeholder="Enter username"
                required
                className="w-full rounded-xl border-2 border-zinc-950 bg-white py-2.5 pl-10 pr-3 text-sm font-bold text-zinc-950 placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-extrabold text-zinc-950">
              Password
            </label>
            <div className="relative">
              <Lock className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-red-700" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter password"
                required
                className="w-full rounded-xl border-2 border-zinc-950 bg-white py-2.5 pl-10 pr-3 text-sm font-bold text-zinc-950 placeholder:text-zinc-500 focus:border-red-600 focus:outline-none"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl border-2 border-zinc-950 bg-red-600 py-3 text-sm font-black uppercase tracking-wider text-yellow-50 shadow-[4px_4px_0px_0px_#09090b] transition hover:bg-red-700 disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Signing In...' : 'Login'}
          </button>
        </form>
      </div>
    </div>
  );
}
