import { useState, useEffect, useRef, FormEvent } from 'react';
import {
  Users,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Mail,
  Lock,
  User as UserIcon,
  AtSign,
  ArrowLeft,
  ShieldQuestion,
  RefreshCw,
} from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';

type Mode = 'login' | 'signup' | 'reset';

const CAPTCHA_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function randomCaptchaCode(length = 6): string {
  let out = '';
  const array = new Uint32Array(length);
  crypto.getRandomValues(array);
  for (let i = 0; i < length; i++) {
    out += CAPTCHA_CHARS[array[i] % CAPTCHA_CHARS.length];
  }
  return out;
}

/* ───────────────────── Canvas CAPTCHA Component ───────────────────── */

interface CanvasCaptchaProps {
  code: string;
  onRefresh: () => void;
}

function CanvasCaptcha({ code, onRefresh }: CanvasCaptchaProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = canvas.width;
    const H = canvas.height;

    // 1. Background
    const bg = ctx.createLinearGradient(0, 0, W, H);
    bg.addColorStop(0, '#f1f5f9');
    bg.addColorStop(1, '#e2e8f0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    // 2. Spiderweb / grid lines (like SpiderWeb / SpiderWeb2 captcha)
    ctx.save();
    ctx.strokeStyle = 'rgba(100, 116, 139, 0.35)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 9; i++) {
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 15 + i * 14, 0, Math.PI * 2);
      ctx.stroke();
    }
    for (let i = 0; i < 12; i++) {
      const angle = (i / 12) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(W / 2, H / 2);
      ctx.lineTo(W / 2 + Math.cos(angle) * W, H / 2 + Math.sin(angle) * H);
      ctx.stroke();
    }
    ctx.restore();

    // 3. Distorted characters
    const fonts = ['Impact', 'Arial Black', 'Courier New', 'Georgia', 'Verdana'];
    const colors = ['#0f172a', '#1d4ed8', '#7c3aed', '#b91c1c', '#047857', '#c2410c'];
    const charSlot = W / (code.length + 0.8);

    for (let i = 0; i < code.length; i++) {
      const ch = code[i];
      const x = 18 + i * charSlot + (Math.random() * 8 - 4);
      const waveY = Math.sin(i * 1.3) * 10 + (Math.random() * 8 - 4);
      const y = H / 2 + waveY;

      ctx.save();
      ctx.translate(x + charSlot * 0.35, y);
      ctx.rotate((Math.random() - 0.5) * 0.85); // -24° to +24°
      ctx.scale(1, 0.75 + Math.random() * 0.5);

      const size = 34 + Math.floor(Math.random() * 12);
      const font = fonts[Math.floor(Math.random() * fonts.length)];
      ctx.font = `bold ${size}px "${font}", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const fill = colors[Math.floor(Math.random() * colors.length)];
      ctx.fillStyle = fill;
      ctx.strokeStyle = 'rgba(255,255,255,0.85)';
      ctx.lineWidth = 2.5;

      ctx.fillText(ch, 0, 0);
      ctx.strokeText(ch, 0, 0);
      ctx.restore();
    }

    // 4. Cut / CrossShadow / Distortion slash lines over the text
    ctx.save();
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      const y1 = Math.random() * H;
      const y2 = Math.random() * H;
      ctx.moveTo(0, y1);
      ctx.lineTo(W, y2);
      ctx.strokeStyle =
        i % 2 === 0 ? 'rgba(255,255,255,0.9)' : 'rgba(15,23,42,0.55)';
      ctx.lineWidth = i === 0 ? 3 : 1.5;
      ctx.stroke();
    }
    ctx.restore();

    // 5. Darts / noise dots
    for (let i = 0; i < 60; i++) {
      ctx.beginPath();
      ctx.arc(Math.random() * W, Math.random() * H, Math.random() * 1.8, 0, Math.PI * 2);
      ctx.fillStyle =
        Math.random() > 0.5
          ? 'rgba(15,23,42,0.45)'
          : 'rgba(255,255,255,0.8)';
      ctx.fill();
    }
  }, [code]);

  return (
    <div className="flex items-center gap-3">
      <canvas
        ref={canvasRef}
        width={260}
        height={78}
        onClick={onRefresh}
        className="rounded-xl border border-slate-300 cursor-pointer select-none shadow-inner"
        title="Click to refresh"
      />
      <button
        type="button"
        onClick={onRefresh}
        className="p-2.5 rounded-xl border border-slate-300 text-slate-600 hover:bg-slate-100 transition-colors"
        title="New captcha"
      >
        <RefreshCw className="w-5 h-5" />
      </button>
    </div>
  );
}

/* ───────────────────────────── AuthScreen ─────────────────────────── */

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [captchaCode, setCaptchaCode] = useState(() => randomCaptchaCode(6));
  const [captchaInput, setCaptchaInput] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  function refreshCaptcha() {
    setCaptchaCode(randomCaptchaCode(6));
    setCaptchaInput('');
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      // ── Forgot password (prototype) ──────────────────────────────────
      if (mode === 'reset') {
        if (
          captchaInput.trim().toUpperCase() !== captchaCode.trim().toUpperCase()
        ) {
          throw new Error('Incorrect captcha code. Try again.');
        }
        if (newPassword.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }

        const cleanEmail = email.trim().toLowerCase();

        const { data: profile, error: lookupErr } = await supabase
          .from('profiles')
          .select('prototype_password')
          .eq('email', cleanEmail)
          .maybeSingle();

        if (lookupErr) throw lookupErr;
        if (!profile?.prototype_password) {
          throw new Error('No account found with that email.');
        }

        const { error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password: profile.prototype_password,
        });
        if (signInErr) {
          throw new Error('Could not verify account. Try again.');
        }

        try {
          const { error: updateErr } = await supabase.auth.updateUser({
            password: newPassword,
          });
          if (updateErr) throw updateErr;

          const { error: storeErr } = await supabase
            .from('profiles')
            .update({ prototype_password: newPassword })
            .eq('email', cleanEmail);
          if (storeErr) throw storeErr;
        } finally {
          await supabase.auth.signOut();
        }

        setNotice('Password reset! You can now sign in with your new password.');
        setMode('login');
        setNewPassword('');
        refreshCaptcha();
        return;
      }

      // ── Signup ───────────────────────────────────────────────────────
      if (mode === 'signup') {
        const cleanUsername = username
          .trim()
          .toLowerCase()
          .replace(/[^a-z0-9_]/g, '');
        if (cleanUsername.length < 3) {
          throw new Error(
            'Username must be at least 3 characters (letters, numbers, underscores).'
          );
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }

        try {
          const { data: existing } = await supabase
            .from('profiles')
            .select('id')
            .eq('username', cleanUsername)
            .maybeSingle();
          if (existing) {
            throw new Error('That username is already taken. Try another one.');
          }
        } catch (checkErr) {
          if (
            checkErr instanceof Error &&
            checkErr.message.includes('already taken')
          ) {
            throw checkErr;
          }
        }

        const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: {
              full_name: fullName.trim(),
              username: cleanUsername,
            },
          },
        });
        if (signUpError) throw signUpError;

        // Save email + plaintext password for prototype reset
        if (signUpData.session && signUpData.user) {
          await supabase.from('profiles').upsert(
            {
              id: signUpData.user.id,
              username: cleanUsername,
              full_name: fullName.trim(),
              email: email.trim().toLowerCase(),
              prototype_password: password,
            },
            { onConflict: 'id' }
          );
        } else {
          setNotice(
            'Account created! Check your email for a confirmation link, then sign in.'
          );
          setMode('login');
        }
        return;
      }

      // ── Login ────────────────────────────────────────────────────────
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (signInError) throw signInError;
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      if (msg.includes('Invalid login credentials')) {
        setError('Wrong email or password. Double-check and try again.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  function switchMode(newMode: Mode) {
    setMode(newMode);
    setError(null);
    setNotice(null);
    setNewPassword('');
    refreshCaptcha();
  }

  return (
    <div className="min-h-screen flex flex-col lg:flex-row">
      {/* Left brand panel */}
      <div className="lg:w-1/2 bg-gradient-to-br from-primary-600 via-primary-700 to-blue-900 text-white p-8 lg:p-16 flex flex-col justify-between relative overflow-hidden">
        <div className="absolute inset-0 opacity-10">
          <div className="absolute top-20 left-20 w-72 h-72 rounded-full bg-white blur-3xl" />
          <div className="absolute bottom-20 right-10 w-96 h-96 rounded-full bg-sky-300 blur-3xl" />
        </div>
        <div className="relative">
          <div className="flex items-center gap-3 mb-2">
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur flex items-center justify-center ring-1 ring-white/20">
              <Users className="w-7 h-7" />
            </div>
            <h1 className="text-3xl font-extrabold tracking-tight">Friendlist</h1>
          </div>
        </div>
        <div className="relative space-y-6">
          <h2 className="text-4xl lg:text-5xl font-extrabold leading-tight">
            Where people
            <br />
            connect, share
            <br />
            and belong.
          </h2>
          <p className="text-lg text-blue-100 max-w-md">
            Share posts, follow friends, join conversations, and message people in real time —
            all in one place.
          </p>
          <div className="flex gap-8 pt-4">
            <div>
              <div className="text-3xl font-bold">Posts</div>
              <div className="text-blue-200 text-sm">Share your thoughts</div>
            </div>
            <div>
              <div className="text-3xl font-bold">Chat</div>
              <div className="text-blue-200 text-sm">Message anyone</div>
            </div>
            <div>
              <div className="text-3xl font-bold">Search</div>
              <div className="text-blue-200 text-sm">Find people</div>
            </div>
          </div>
        </div>
        <div className="relative text-sm text-blue-200">
          &copy; {new Date().getFullYear()} Friendlist
        </div>
      </div>

      {/* Right form panel */}
      <div className="lg:w-1/2 flex items-center justify-center p-6 lg:p-16 bg-white">
        <div className="w-full max-w-md animate-fade-in">
          <div className="mb-8">
            <h2 className="text-3xl font-extrabold text-slate-900">
              {mode === 'login'
                ? 'Welcome back'
                : mode === 'signup'
                  ? 'Create your account'
                  : 'Reset your password'}
            </h2>
            <p className="text-slate-500 mt-2">
              {mode === 'login'
                ? 'Sign in to see what your friends are up to.'
                : mode === 'signup'
                  ? 'Join Friendlist and start connecting today.'
                  : 'Enter your email, a new password, and solve the captcha.'}
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'signup' && (
              <div className="space-y-4 animate-fade-in">
                <Field
                  icon={<UserIcon className="w-5 h-5" />}
                  label="Full name"
                  type="text"
                  value={fullName}
                  onChange={setFullName}
                  placeholder="Jane Doe"
                  required
                />
                <Field
                  icon={<AtSign className="w-5 h-5" />}
                  label="Username"
                  type="text"
                  value={username}
                  onChange={setUsername}
                  placeholder="janedoe"
                  required
                />
              </div>
            )}

            <Field
              icon={<Mail className="w-5 h-5" />}
              label="Email"
              type="email"
              value={email}
              onChange={setEmail}
              placeholder="you@example.com"
              required
            />

            {(mode === 'login' || mode === 'signup') && (
              <Field
                icon={<Lock className="w-5 h-5" />}
                label="Password"
                type="password"
                value={password}
                onChange={setPassword}
                placeholder={mode === 'signup' ? 'At least 6 characters' : '••••••••'}
                required
              />
            )}

            {mode === 'reset' && (
              <>
                <Field
                  icon={<Lock className="w-5 h-5" />}
                  label="New password"
                  type="password"
                  value={newPassword}
                  onChange={setNewPassword}
                  placeholder="At least 6 characters"
                  required
                />

                <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
                  <div className="flex items-start gap-2">
                    <ShieldQuestion className="w-5 h-5 text-slate-500 flex-shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-medium text-slate-700">
                        Human verification
                      </div>
                      <div className="text-xs text-slate-500">
                        Type the 6 distorted characters shown below
                      </div>
                    </div>
                  </div>

                  <CanvasCaptcha code={captchaCode} onRefresh={refreshCaptcha} />

                  <input
                    type="text"
                    value={captchaInput}
                    onChange={(e) => setCaptchaInput(e.target.value)}
                    placeholder="Enter captcha code"
                    required
                    autoComplete="off"
                    className="w-full px-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 transition-all uppercase tracking-widest font-mono"
                  />
                </div>
              </>
            )}

            {mode === 'login' && (
              <div className="text-right -mt-1">
                <button
                  type="button"
                  onClick={() => switchMode('reset')}
                  className="text-sm text-primary-600 font-medium hover:text-primary-700 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            {notice && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50 text-emerald-700 text-sm animate-scale-in">
                <CheckCircle2 className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <span>{notice}</span>
              </div>
            )}

            {error && (
              <div className="flex items-start gap-2 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm animate-scale-in">
                <AlertCircle className="w-5 h-5 flex-shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <Button type="submit" fullWidth size="lg" disabled={loading}>
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : mode === 'login' ? (
                'Sign in'
              ) : mode === 'signup' ? (
                'Create account'
              ) : (
                'Reset password'
              )}
            </Button>
          </form>

          <p className="text-center text-slate-500 mt-6 text-sm">
            {mode === 'reset' ? (
              <button
                type="button"
                onClick={() => switchMode('login')}
                className="inline-flex items-center gap-1 text-primary-600 font-semibold hover:text-primary-700 hover:underline"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to sign in
              </button>
            ) : mode === 'login' ? (
              <>
                Don&apos;t have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('signup')}
                  className="text-primary-600 font-semibold hover:text-primary-700 hover:underline"
                >
                  Sign up
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="text-primary-600 font-semibold hover:text-primary-700 hover:underline"
                >
                  Sign in
                </button>
              </>
            )}
          </p>
        </div>
      </div>
    </div>
  );
}

/* ────────────────────────────── Field ─────────────────────────────── */

interface FieldProps {
  icon: React.ReactNode;
  label: string;
  type: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  required?: boolean;
}

function Field({ icon, label, type, value, onChange, placeholder, required }: FieldProps) {
  return (
    <label className="block">
      <span className="text-sm font-medium text-slate-700 mb-1.5 block">{label}</span>
      <div className="relative">
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">
          {icon}
        </span>
        <input
          type={type}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          className="w-full pl-11 pr-4 py-2.5 rounded-xl border border-slate-300 bg-white text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-primary-500/40 focus:border-primary-500 transition-all"
        />
      </div>
    </label>
  );
}
