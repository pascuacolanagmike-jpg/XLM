import { useState, FormEvent } from 'react';
import { Users, Loader2, AlertCircle, Mail, Lock, User as UserIcon, AtSign } from 'lucide-react';
import { supabase } from '@/lib/supabase';
import { Button } from '@/components/ui/Button';

type Mode = 'login' | 'signup';

export function AuthScreen() {
  const [mode, setMode] = useState<Mode>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      if (mode === 'signup') {
        const cleanUsername = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (cleanUsername.length < 3) {
          throw new Error('Username must be at least 3 characters (letters, numbers, underscores).');
        }
        if (password.length < 6) {
          throw new Error('Password must be at least 6 characters.');
        }

        // Check username availability before signing up.
        // This may fail silently for anonymous users (profiles SELECT is
        // authenticated-only) — that's fine, the DB unique constraint is the
        // real guard and will reject duplicates with a clear error.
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
          if (checkErr instanceof Error && checkErr.message.includes('already taken')) {
            throw checkErr;
          }
          // Ignore other errors from the pre-check — the DB constraint is authoritative.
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

        // If signUp returned a session, the account was created and we're
        // logged in — onAuthStateChange will handle the redirect. If no
        // session (email confirmation required), show a message.
        if (!signUpData.session && signUpData.user) {
          setError('Account created! Check your email for a confirmation link, then sign in.');
          setMode('login');
        }
      } else {
        const { error: signInError } = await supabase.auth.signInWithPassword({
          email,
          password,
        });
        if (signInError) throw signInError;
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      // Map common Supabase auth errors to friendlier copy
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
            Where people<br />connect, share<br />and belong.
          </h2>
          <p className="text-lg text-blue-100 max-w-md">
            Share posts, follow friends, join conversations, and message people
            in real time — all in one place.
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
              {mode === 'login' ? 'Welcome back' : 'Create your account'}
            </h2>
            <p className="text-slate-500 mt-2">
              {mode === 'login'
                ? 'Sign in to see what your friends are up to.'
                : 'Join Friendlist and start connecting today.'}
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
                  onChange={(v) => setUsername(v)}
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
            <Field
              icon={<Lock className="w-5 h-5" />}
              label="Password"
              type="password"
              value={password}
              onChange={setPassword}
              placeholder={mode === 'signup' ? 'At least 6 characters' : '••••••••'}
              required
            />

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
              ) : (
                'Create account'
              )}
            </Button>
          </form>

          <p className="text-center text-slate-500 mt-6 text-sm">
            {mode === 'login' ? (
              <>
                Don't have an account?{' '}
                <button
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
        <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400">{icon}</span>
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
