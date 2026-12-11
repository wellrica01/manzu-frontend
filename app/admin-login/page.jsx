'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import * as z from 'zod';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Lock } from 'lucide-react';
import { signInAdmin, completeAdminMfa, takeAdminAuthMessage, dashboardPath, securityPath } from '@/app/admin/adminSession';

const loginSchema = z.object({
  email: z.string().email('Invalid email'),
  password: z.string().min(1, 'Password required'),
});

export default function AdminLogin() {
  const [error, setError] = useState(null);
  const [challenge, setChallenge] = useState(null); // set after a correct password when MFA is on
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  // Show why the person was sent back here (idle timeout, expired session).
  useEffect(() => {
    const message = takeAdminAuthMessage();
    if (message) setError(message);
  }, []);

  const onSubmit = async (values) => {
    try {
      setError(null);
      const result = await signInAdmin(values); // token stays in memory; the refresh cookie is HttpOnly
      if (result.mfaRequired) {
        setChallenge(result.challengeToken);
        return;
      }
      goAfterSignIn(result);
    } catch (err) {
      setError(err.message);
    }
  };

  // Full navigation (not router.push) so the host-based rewrite resolves the destination cleanly.
  // After a recovery code the person must review their recovery codes before anything else.
  const goAfterSignIn = (result) =>
    window.location.assign(result.recoveryReviewRequired ? `${securityPath()}?review=1` : dashboardPath());

  const onSubmitCode = async (event) => {
    event.preventDefault();
    if (!code.trim()) return;
    try {
      setBusy(true);
      setError(null);
      goAfterSignIn(await completeAdminMfa({ challengeToken: challenge, code }));
    } catch (err) {
      if (err.code === 'MFA_CHALLENGE_INVALID' || err.code === 'ACCOUNT_LOCKED') {
        // The five minutes ran out, or the account is locked: start again from the password.
        setChallenge(null);
        form.reset({ email: form.getValues('email'), password: '' });
      }
      setCode('');
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="shadow-3xl border border-gray-100/20 rounded-3xl overflow-hidden bg-gradient-to-br from-white/95 to-gray-50/95 backdrop-blur-lg transition-all duration-700 hover:-translate-y-2 hover:shadow-[0_15px_40px_rgba(59,130,246,0.3)] animate-in fade-in-20">
      <div className="absolute top-0 left-0 w-16 h-16 bg-primary/25 rounded-br-full opacity-70" />
      <CardHeader className="p-6 sm:p-8 bg-gradient-to-r from-primary/10 to-transparent">
        <CardTitle className="text-2xl sm:text-3xl font-extrabold text-primary tracking-tight flex items-center">
          <Lock className="h-8 w-8 mr-3 text-primary/90 transition-transform duration-500 group-hover:scale-125" aria-hidden="true" />
          Admin Sign In
        </CardTitle>
      </CardHeader>
      <CardContent className="p-6 sm:p-8">
        {error && (
          <div className="bg-red-50/90 border-l-4 border-red-500 p-4 rounded-xl mb-6 animate-in fade-in-20 duration-300" role="alert">
            <p className="text-red-600 text-base font-medium">{error}</p>
          </div>
        )}
        {challenge ? (
          <form onSubmit={onSubmitCode} className="space-y-6" autoComplete="off">
            <p className="text-gray-700 text-base">
              Enter the 6-digit code from your authenticator app. If you lost your phone, enter one of your recovery codes instead.
            </p>
            <Input
              autoFocus
              inputMode="text"
              autoComplete="one-time-code"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="123456"
              aria-label="Authenticator or recovery code"
              className="h-12 rounded-2xl text-center text-xl tracking-widest"
            />
            <Button type="submit" disabled={busy || !code.trim()} className="w-full h-12 rounded-full bg-primary text-white">
              {busy ? 'Checking…' : 'Verify'}
            </Button>
            <button type="button" className="w-full text-sm text-gray-500 underline" onClick={() => { setChallenge(null); setCode(''); setError(null); }}>
              Back to sign in
            </button>
          </form>
        ) : (
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-primary font-semibold text-sm uppercase tracking-wider">Email</FormLabel>
                  <FormControl>
                    <Input
                      className="h-12 mt-2 rounded-2xl bg-white/95 border-gray-200/30 text-gray-900 focus:ring-0 focus:border-primary/50 focus:shadow-[0_0_15px_rgba(59,130,246,0.3)] transition-all duration-300 text-base"
                      {...field}
                      aria-required="true"
                    />
                  </FormControl>
                  <FormMessage className="text-red-600 text-sm mt-1" />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="password"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-primary font-semibold text-sm uppercase tracking-wider">Password</FormLabel>
                  <FormControl>
                    <Input
                      type="password"
                      className="h-12 mt-2 rounded-2xl bg-white/95 border-gray-200/30 text-gray-900 focus:ring-0 focus:border-primary/50 focus:shadow-[0_0_15px_rgba(59,130,246,0.3)] transition-all duration-300 text-base"
                      {...field}
                      aria-required="true"
                    />
                  </FormControl>
                  <FormMessage className="text-red-600 text-sm mt-1" />
                </FormItem>
              )}
            />
            <Button
              type="submit"
              className="w-full h-12 px-6 text-sm font-semibold rounded-full bg-primary text-white hover:bg-primary/90 hover:shadow-[0_0_15px_rgba(59,130,246,0.5)] transition-all duration-300 animate-pulse"
              aria-label="Login"
            >
              Login
            </Button>
          </form>
        </Form>
        )}
      </CardContent>
    </Card>
  );
}
