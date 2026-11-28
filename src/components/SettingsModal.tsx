'use client';
import { useState, useEffect, useRef } from 'react';
import { signOut } from 'next-auth/react';

type Props = {
  initialName?: string | null;
};

export default function SettingsModal({ initialName }: Props) {
  const [open, setOpen] = useState(false);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [confirmationText, setConfirmationText] = useState('');
  const dialogRef = useRef<HTMLDivElement>(null);
  const [name, setName] = useState(initialName ?? '');
  const [loading, setLoading] = useState(false);
  const loadingRef = useRef(false);
  useEffect(() => { loadingRef.current = loading; }, [loading]);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const previous = document.activeElement as HTMLElement | null;
    const focusable = () => Array.from(dialogRef.current?.querySelectorAll<HTMLElement>('button:not([disabled]), input:not([disabled]), a[href]') ?? []);
    focusable()[0]?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !loadingRef.current) { setOpen(false); setConfirmingDelete(false); setConfirmationText(''); }
      if (event.key !== 'Tab') return;
      const controls = focusable();
      if (!controls.length) { event.preventDefault(); return; }
      if (event.shiftKey && document.activeElement === controls[0]) { event.preventDefault(); controls[controls.length - 1].focus(); }
      else if (!event.shiftKey && document.activeElement === controls[controls.length - 1]) { event.preventDefault(); controls[0].focus(); }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); previous?.focus(); };
  }, [open]);

  async function handleUpdate() {
    setLoading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/user/update', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Update failed');
      setMessage('Profile updated');
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : '') || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  async function handleDelete() {
    if (confirmationText !== 'DELETE') return;

    setLoading(true);
    setMessage(null);
    setError(null);
    try {
      const res = await fetch('/api/user/delete', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ confirm: true }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Delete failed');
      // Clear the JWT cookie after deleting the account.
      try { await signOut({ redirect: false }); } finally { window.location.assign('/'); }
    } catch (e: unknown) {
      setError((e instanceof Error ? e.message : '') || 'Something went wrong');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <button
        aria-label='Account settings'
        onClick={() => setOpen(true)}
        className='flex items-center gap-2 text-gray-700 hover:text-gray-900 font-medium transition'
      >
        <span className='text-xl'>⚙️</span>
        <span className='hidden sm:inline'>Settings</span>
      </button>

      {open && (
        <div className='fixed inset-0 z-[60] grid place-items-center bg-black/40'>
          <div ref={dialogRef} role='dialog' aria-modal='true' aria-labelledby='settings-title' className='bg-white rounded-2xl shadow-xl w-full max-w-md p-6'>
            <div className='flex justify-between items-center mb-4'>
              <h2 id='settings-title' className='text-xl font-bold'>Account Settings</h2>
              <button
                onClick={() => { setOpen(false); setConfirmingDelete(false); setConfirmationText(''); }}
                aria-label='Close account settings'
                disabled={loading}
                className='text-gray-500 hover:text-gray-700'
              >
                ✖
              </button>
            </div>

            {message && (
              <div className='mb-3 text-green-700 bg-green-50 border border-green-200 rounded px-3 py-2'>
                {message}
              </div>
            )}
            {error && (
              <div className='mb-3 text-red-700 bg-red-50 border border-red-200 rounded px-3 py-2'>
                {error}
              </div>
            )}

            <label htmlFor='settings-name' className='block text-sm font-medium text-gray-700 mb-1'>
              Display Name
            </label>
            <input
              id='settings-name'
              type='text'
              value={name}
              onChange={(e) => setName(e.target.value)}
              className='w-full border border-gray-300 rounded-lg px-3 py-2 mb-4 focus:outline-none focus:ring-2 focus:ring-red-300 text-gray-900'
              placeholder='Your name'
            />
            <button
              onClick={handleUpdate}
              disabled={loading}
              className='w-full bg-blue-600 hover:bg-blue-700 text-white rounded-lg px-4 py-2 font-semibold disabled:opacity-50'
            >
              {loading ? 'Saving…' : 'Save Changes'}
            </button>

            <hr className='my-6' />

            <div className='bg-red-50 border border-red-200 rounded-lg p-4'>
              <p className='text-sm text-red-700 mb-3'>
                Danger Zone: Deleting your account is irreversible. All
                calendars and entries will be removed.
              </p>
              {!confirmingDelete ? (
                <button type='button' onClick={() => setConfirmingDelete(true)} disabled={loading} className='w-full bg-red-600 hover:bg-red-700 text-white rounded-lg px-4 py-2 font-semibold disabled:opacity-50'>Delete Account</button>
              ) : (
                <div>
                  <label htmlFor='delete-confirmation' className='block text-sm font-medium text-red-900'>Type DELETE to confirm</label>
                  <input id='delete-confirmation' value={confirmationText} onChange={(event) => setConfirmationText(event.target.value)} autoComplete='off' className='mt-2 w-full rounded-lg border border-red-300 bg-white px-3 py-2 text-gray-900' />
                  <div className='mt-3 flex gap-2'>
                    <button type='button' onClick={() => { setConfirmingDelete(false); setConfirmationText(''); }} disabled={loading} className='flex-1 rounded-lg border border-gray-400 bg-white px-3 py-2'>Cancel</button>
                    <button type='button' onClick={handleDelete} disabled={loading || confirmationText !== 'DELETE'} className='flex-1 rounded-lg bg-red-700 px-3 py-2 font-semibold text-white disabled:opacity-50'>{loading ? 'Deleting…' : 'Delete permanently'}</button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
