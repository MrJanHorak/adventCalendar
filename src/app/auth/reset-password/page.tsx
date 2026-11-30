'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';

export default function ResetPassword() {
  const token = useRef('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    token.current = new URLSearchParams(window.location.search).get('token') || '';
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setError('');
    if (password !== confirm) { setError('Passwords do not match.'); return; }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token.current, password }) });
      const result = await response.json();
      if (!response.ok) setError(result.error || 'Please try again.'); else { setDone(true); token.current = ''; setPassword(''); setConfirm(''); }
    } catch { setError('Could not reset the password. Please try again.'); } finally { setBusy(false); }
  }
  return <main className='min-h-screen flex items-center justify-center bg-gradient-to-br from-red-100 via-white to-green-100 p-4'>
    <div className='w-full max-w-md rounded-2xl border-4 border-red-200 bg-white p-6 sm:p-8 shadow-xl'>
      <h1 className='text-3xl font-bold text-red-700'>Choose a new password</h1>
      {done ? <p role='status' className='my-4 rounded-lg bg-green-50 p-3 text-green-900'>Password updated. You can now sign in.</p> : <>
        <p id='password-help' className='my-4 text-gray-700'>Use at least 8 characters and no more than 72 UTF-8 bytes.</p>
        {error && <p role='alert' className='mb-4 rounded-lg bg-red-50 p-3 text-red-800'>{error}</p>}
        <form onSubmit={submit} className='space-y-4'>
          <label htmlFor='password' className='block font-medium text-gray-800'>New password</label>
          <input id='password' type='password' autoComplete='new-password' required minLength={8} aria-describedby='password-help' value={password} onChange={(e) => setPassword(e.target.value)} className='w-full rounded-lg border-2 border-gray-400 px-4 py-3 text-gray-900 focus:outline-2 focus:outline-red-600' />
          <label htmlFor='confirm' className='block font-medium text-gray-800'>Confirm password</label>
          <input id='confirm' type='password' autoComplete='new-password' required minLength={8} value={confirm} onChange={(e) => setConfirm(e.target.value)} className='w-full rounded-lg border-2 border-gray-400 px-4 py-3 text-gray-900 focus:outline-2 focus:outline-red-600' />
          <button disabled={busy} className='w-full rounded-lg bg-red-700 px-4 py-3 font-semibold text-white disabled:opacity-50'>{busy ? 'Saving…' : 'Update password'}</button>
        </form>
      </>}
      <Link href='/auth/signin' className='mt-6 inline-block font-medium text-red-700 underline'>Back to sign in</Link>
    </div>
  </main>;
}
