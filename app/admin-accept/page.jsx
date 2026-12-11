'use client';
// Admin invitation / first-enrolment page (A-03c). Reached from the single-use link the owner or a
// SUPER_ADMIN gives you:  https://admin.manzu.ng/accept#token=...
//
// The token is in the URL FRAGMENT, which browsers never send to a server or write to access logs.
// It is read once, removed from the address bar, and kept only in memory; every call sends it in a
// request BODY. Steps: 1 password  ->  2 authenticator (scan, confirm one code)  ->  3 recovery codes
// (shown once)  ->  sign in.

import { useEffect, useRef, useState } from 'react';
import { QRCode } from 'react-qrcode-logo';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { invitationApi } from '@/app/admin/adminSession';

const LOGIN_PATH = () => (window.location.hostname === (process.env.NEXT_PUBLIC_ADMIN_HOST || 'admin.manzu.ng') ? '/login' : '/admin-login');

function Notice({ children }) {
  return (
    <div className="bg-red-50/90 border-l-4 border-red-500 p-4 rounded-xl mb-6" role="alert">
      <p className="text-red-600 text-base font-medium">{children}</p>
    </div>
  );
}

export default function AcceptInvitation() {
  const tokenRef = useRef(null);
  const [phase, setPhase] = useState('loading'); // loading | invalid | password | mfa | codes
  const [info, setInfo] = useState(null);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [mfa, setMfa] = useState(null); // { secret, otpauthUri }
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    const match = /(?:^#|&)token=([A-Za-z0-9_-]{43})/.exec(window.location.hash);
    // Take the token out of the address bar and history straight away.
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    if (!match) {
      setPhase('invalid');
      return;
    }
    tokenRef.current = match[1];
    invitationApi
      .inspect(tokenRef.current)
      .then((data) => {
        setInfo(data);
        setPhase(data.step === 'MFA' ? 'mfa' : 'password');
        if (data.step === 'MFA') startMfa();
      })
      .catch(() => setPhase('invalid'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startMfa = async () => {
    try {
      setMfa(await invitationApi.beginMfa(tokenRef.current));
      setPhase('mfa');
    } catch (err) {
      if (err.code === 'INVITATION_INVALID') setPhase('invalid');
      else setError(err.message);
    }
  };

  const submitPassword = async (event) => {
    event.preventDefault();
    setError(null);
    setSuggestions([]);
    if (password !== confirm) return setError('The two passwords do not match.');
    try {
      setBusy(true);
      await invitationApi.setPassword(tokenRef.current, password);
      setPassword('');
      setConfirm('');
      await startMfa();
    } catch (err) {
      if (err.code === 'INVITATION_INVALID') return setPhase('invalid');
      setError(err.message);
      if (err.details && Array.isArray(err.details.suggestions)) setSuggestions(err.details.suggestions);
    } finally {
      setBusy(false);
    }
  };

  const submitCode = async (event) => {
    event.preventDefault();
    setError(null);
    try {
      setBusy(true);
      const result = await invitationApi.complete(tokenRef.current, code);
      setRecoveryCodes(result.recoveryCodes);
      tokenRef.current = null; // the link is spent
      setMfa(null);
      setPhase('codes');
    } catch (err) {
      if (err.code === 'INVITATION_INVALID') return setPhase('invalid');
      setCode('');
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const downloadCodes = () => {
    const text = `Manzu admin recovery codes for ${info ? info.email : ''}\nEach code works once.\n\n${recoveryCodes.join('\n')}\n`;
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'manzu-admin-recovery-codes.txt';
    a.click();
    URL.revokeObjectURL(url);
  };

  if (phase === 'loading') return <p className="text-center text-gray-600">Checking your link…</p>;

  if (phase === 'invalid') {
    return (
      <div className="space-y-4 text-center">
        <h1 className="text-2xl font-bold text-primary">This link cannot be used</h1>
        <p className="text-gray-700">
          It may have expired, already been used, or been replaced by a newer one. Ask a SUPER_ADMIN for a new link.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-primary">{info && info.purpose === 'ENROL' ? 'Secure your admin account' : 'Welcome to Manzu Admin'}</h1>
        {info && <p className="text-gray-600 mt-1">{info.name} · {info.email}</p>}
      </div>
      {error && <Notice>{error}</Notice>}

      {phase === 'password' && (
        <form onSubmit={submitPassword} className="space-y-4" autoComplete="off">
          <p className="text-gray-700">Step 1 of 3. Choose a new password. Use a long passphrase; it must not contain your name or email, and must not appear in known data breaches.</p>
          <Input type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="New password" aria-label="New password" className="h-12 rounded-2xl" />
          <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat the password" aria-label="Repeat the password" className="h-12 rounded-2xl" />
          {suggestions.length > 0 && (
            <ul className="text-sm text-gray-600 list-disc pl-5">{suggestions.map((s) => <li key={s}>{s}</li>)}</ul>
          )}
          <Button type="submit" disabled={busy || !password} className="w-full h-12 rounded-full bg-primary text-white">{busy ? 'Saving…' : 'Continue'}</Button>
        </form>
      )}

      {phase === 'mfa' && mfa && (
        <form onSubmit={submitCode} className="space-y-4" autoComplete="off">
          <p className="text-gray-700">Step 2 of 3. In an authenticator app (Google Authenticator, Microsoft Authenticator, Authy, 1Password), scan this code, then enter the 6-digit number it shows.</p>
          <div className="flex justify-center"><QRCode value={mfa.otpauthUri} size={180} quietZone={8} /></div>
          <details className="text-sm text-gray-600">
            <summary className="cursor-pointer">Cannot scan? Enter the key by hand</summary>
            <p className="mt-2 font-mono break-all select-all">{mfa.secret}</p>
          </details>
          <Input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" aria-label="6-digit code" className="h-12 rounded-2xl text-center text-xl tracking-widest" />
          <Button type="submit" disabled={busy || code.trim().length < 6} className="w-full h-12 rounded-full bg-primary text-white">{busy ? 'Checking…' : 'Verify and finish'}</Button>
        </form>
      )}

      {phase === 'codes' && (
        <div className="space-y-4">
          <p className="text-gray-700">Step 3 of 3. Save your recovery codes now. <strong>They are shown only once.</strong> Each works one time if you lose your phone. Keep them somewhere safe and separate from your password.</p>
          <ul className="grid grid-cols-2 gap-2 font-mono text-center bg-gray-50 rounded-xl p-4 select-all">
            {recoveryCodes.map((c) => <li key={c}>{c}</li>)}
          </ul>
          <div className="flex gap-2">
            <Button type="button" variant="outline" className="flex-1" onClick={() => navigator.clipboard && navigator.clipboard.writeText(recoveryCodes.join('\n'))}>Copy</Button>
            <Button type="button" variant="outline" className="flex-1" onClick={downloadCodes}>Download</Button>
          </div>
          <label className="flex items-center gap-2 text-gray-700">
            <input type="checkbox" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            I have saved these codes
          </label>
          <Button type="button" disabled={!saved} className="w-full h-12 rounded-full bg-primary text-white" onClick={() => window.location.assign(LOGIN_PATH())}>Go to sign in</Button>
        </div>
      )}
    </div>
  );
}
