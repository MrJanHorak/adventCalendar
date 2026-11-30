'use client';
import Link from 'next/link';
import { useState } from 'react';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch('/api/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const result = await response.json();
      if (!response.ok) setError(result.error || 'Please try again later.'); else setMessage(result.message);
    } catch { setError('Could not send the request. Please try again.'); } finally { setBusy(false); }
  }
  return <main className='min-h-screen flex items-center justify-center bg-gradient-to-br from-red-100 via-white to-green-100 p-4'>
    <div className='w-full max-w-md rounded-2xl border-4 border-red-200 bg-white p-6 sm:p-8 shadow-xl'>
      <h1 className='text-3xl font-bold text-red-700'>Reset your password</h1>
      <p className='my-4 text-gray-700'>Enter the email address you use for Doorly Advent.</p>
      {message && <p role='status' className='mb-4 rounded-lg bg-green-50 p-3 text-green-900'>{message}</p>}
      {error && <p role='alert' className='mb-4 rounded-lg bg-red-50 p-3 text-red-800'>{error}</p>}
      <form onSubmit={submit} className='space-y-4'>
        <label htmlFor='email' className='block font-medium text-gray-800'>Email address</label>
        <input id='email' type='email' autoComplete='email' required maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} className='w-full rounded-lg border-2 border-gray-400 px-4 py-3 text-gray-900 focus:outline-2 focus:outline-red-600' />
        <button disabled={busy} className='w-full rounded-lg bg-red-700 px-4 py-3 font-semibold text-white disabled:opacity-50'>{busy ? 'Sending…' : 'Send reset link'}</button>
      </form>
      <Link href='/auth/signin' className='mt-6 inline-block font-medium text-red-700 underline'>Back to sign in</Link>
    </div>
  </main>;
}
