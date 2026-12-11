'use client';
// Admin "Security" page (A-03d): the signed-in admin's own sign-in security.
//   - status: authenticator enrolled, recovery codes left, password age
//   - regenerate recovery codes   (T3: needs a FRESH authenticator code)
//   - change password             (T3: needs a FRESH authenticator code; ends every session)
//
// A T3 action is two calls: POST /step-up (code + the exact request about to be sent) returns a
// five-minute, single-use token, then the action carries it in X-Step-Up. The token is bound to
// that request's method, path and body, so it cannot be reused for anything else.

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { adminAuthPost, endAdminSession, fetchAdminSecurity, requestStepUp } from '../adminSession';

const PW_PATH = '/api/admin/auth/password';
const RC_PATH = '/api/admin/auth/recovery-codes';

export default function SecurityPage() {
  const [data, setData] = useState(null);
  const [review, setReview] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [codes, setCodes] = useState(null);

  const load = () => fetchAdminSecurity().then(setData).catch((e) => setError(e.message));

  useEffect(() => {
    setReview(new URLSearchParams(window.location.search).get('review') === '1');
    load();
  }, []);

  const mustReview = review || (data && data.recoveryReviewPending);

  const regenerate = async (event) => {
    event.preventDefault();
    setError(null);
    setNotice(null);
    try {
      setBusy(true);
      const token = await requestStepUp({ code, scope: 'admin.recovery_codes.regenerate', method: 'POST', path: RC_PATH, body: {} });
      const result = await adminAuthPost(RC_PATH, {}, token);
      setCodes(result.recoveryCodes);
      setCode('');
      setReview(false);
      await load();
    } catch (err) {
      setCode('');
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event) => {
    event.preventDefault();
    setError(null);
    if (newPassword !== confirm) return setError('The two passwords do not match.');
    try {
      setBusy(true);
      const body = { newPassword };
      const token = await requestStepUp({ code, scope: 'admin.password.change', method: 'POST', path: PW_PATH, body });
      await adminAuthPost(PW_PATH, body, token);
      // Every session ended, this one too: go to sign in with the new password.
      await endAdminSession('manual');
    } catch (err) {
      setCode('');
      setError(err.message);
      setBusy(false);
    }
  };

  const copy = () => navigator.clipboard && navigator.clipboard.writeText(codes.join('\n'));

  return (
    <div className="max-w-2xl mx-auto space-y-6 p-4">
      <h1 className="text-2xl font-bold text-primary">Security</h1>

      {mustReview && (
        <div className="bg-amber-50 border-l-4 border-amber-500 p-4 rounded-xl" role="alert">
          <p className="text-amber-800 font-medium">You signed in with a recovery code. Generate a new set of recovery codes now. Nothing else is available until you do.</p>
        </div>
      )}
      {error && <div className="bg-red-50 border-l-4 border-red-500 p-4 rounded-xl text-red-600" role="alert">{error}</div>}
      {notice && <div className="bg-green-50 border-l-4 border-green-500 p-4 rounded-xl text-green-700">{notice}</div>}

      <Card>
        <CardHeader><CardTitle>Your sign-in</CardTitle></CardHeader>
        <CardContent className="space-y-1 text-gray-700">
          {!data ? 'Loading…' : (
            <>
              <p>Authenticator app: <strong>{data.mfa.enrolled ? 'set up' : 'not set up'}</strong></p>
              <p>Recovery codes left: <strong>{data.mfa.recoveryCodesRemaining}</strong></p>
              <p>Password last changed: <strong>{data.passwordChangedAt ? new Date(data.passwordChangedAt).toLocaleDateString() : 'not recorded'}</strong></p>
            </>
          )}
        </CardContent>
      </Card>

      {codes && (
        <Card>
          <CardHeader><CardTitle>Your new recovery codes</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            <p className="text-gray-700">Shown only once. The old codes no longer work. Each new code works one time.</p>
            <ul className="grid grid-cols-2 gap-2 font-mono text-center bg-gray-50 rounded-xl p-4 select-all">{codes.map((c) => <li key={c}>{c}</li>)}</ul>
            <Button type="button" variant="outline" onClick={copy}>Copy</Button>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader><CardTitle>Regenerate recovery codes</CardTitle></CardHeader>
        <CardContent>
          <form onSubmit={regenerate} className="space-y-3" autoComplete="off">
            <p className="text-gray-700">Confirm with a current authenticator code (or one unused recovery code).</p>
            <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="123456" aria-label="Authenticator or recovery code" className="h-11 rounded-xl" />
            <Button type="submit" disabled={busy || !code.trim()}>{busy ? 'Working…' : 'Generate new codes'}</Button>
          </form>
        </CardContent>
      </Card>

      {!mustReview && (
        <Card>
          <CardHeader><CardTitle>Change password</CardTitle></CardHeader>
          <CardContent>
            <form onSubmit={changePassword} className="space-y-3" autoComplete="off">
              <p className="text-gray-700">You will be signed out everywhere and asked to sign in again with the new password.</p>
              <Input type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} placeholder="New password" aria-label="New password" className="h-11 rounded-xl" />
              <Input type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} placeholder="Repeat the new password" aria-label="Repeat the new password" className="h-11 rounded-xl" />
              <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="Authenticator code" aria-label="Authenticator code" className="h-11 rounded-xl" />
              <Button type="submit" disabled={busy || !newPassword || !code.trim()}>{busy ? 'Working…' : 'Change password'}</Button>
            </form>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
