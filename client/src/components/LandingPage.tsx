import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight, Lock, PlusCircle, Users } from 'lucide-react';
import { createRoomApi, joinRoomApi } from '../api/roomsApi';
import { ApiError } from '../api/http';
import { useAuthStore } from '../store/useAuthStore';
import { ThemeToggle } from './ThemeToggle';

type Mode = 'join' | 'create';

export function LandingPage() {
  const navigate = useNavigate();
  const { deviceToken, setSession } = useAuthStore();

  const [mode, setMode] = useState<Mode>('join');
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);

    if (!name.trim()) {
      setError('Please enter your name.');
      return;
    }
    if (mode === 'join' && !code.trim()) {
      setError('Please enter a room code.');
      return;
    }

    setLoading(true);
    try {
      const session =
        mode === 'create'
          ? await createRoomApi({
              name: name.trim(),
              password: password.trim() || undefined,
              deviceToken,
            })
          : await joinRoomApi({
              name: name.trim(),
              code: code.trim().toUpperCase(),
              password: password.trim() || undefined,
              deviceToken,
            });

      setSession(session);
      navigate(`/room/${session.room.code}`);
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError('Could not connect to server. Please try again.');
      }
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="flex items-center justify-between px-6 py-4 max-w-5xl w-full mx-auto">
        <div className="flex items-center gap-2 font-bold text-lg tracking-tight">
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white text-sm">
            SG
          </span>
          <span>Smart Group Planner</span>
        </div>
        <ThemeToggle />
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-6 sm:p-8 shadow-sm">
          <div className="text-center mb-6">
            <h1 className="text-2xl font-bold tracking-tight">
              Plan &amp; build together
            </h1>
            <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
              No signup required. Join with your name and a room code.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Room mode"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 p-1 mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'join'}
              onClick={() => {
                setMode('join');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors cursor-pointer ${
                mode === 'join'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Users className="h-4 w-4" />
              Join Room
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'create'}
              onClick={() => {
                setMode('create');
                setError(null);
              }}
              className={`flex items-center justify-center gap-1.5 rounded-lg py-2 text-sm font-medium transition-colors cursor-pointer ${
                mode === 'create'
                  ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <PlusCircle className="h-4 w-4" />
              Create Room
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label
                htmlFor="member-name"
                className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                Your Name
              </label>
              <input
                id="member-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aman"
                maxLength={40}
                required
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {mode === 'join' && (
              <div>
                <label
                  htmlFor="room-code"
                  className="block text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
                >
                  Room Code
                </label>
                <input
                  id="room-code"
                  type="text"
                  value={code}
                  onChange={(e) => setCode(e.target.value.toUpperCase())}
                  placeholder="e.g. X7K9P2"
                  maxLength={12}
                  required
                  className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm uppercase tracking-widest font-mono focus:outline-none focus:ring-2 focus:ring-indigo-500"
                />
              </div>
            )}

            <div>
              <label
                htmlFor="room-password"
                className="flex items-center gap-1.5 text-sm font-medium text-slate-700 dark:text-slate-300 mb-1"
              >
                <Lock className="h-3.5 w-3.5 text-slate-400" />
                {mode === 'create'
                  ? 'Room Password (optional)'
                  : 'Room Password (if required)'}
              </label>
              <input
                id="room-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'create' ? 'Leave blank for open room' : 'Optional'}
                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-sm text-rose-700 dark:text-rose-300"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white font-medium py-2.5 px-4 text-sm transition-colors cursor-pointer"
            >
              {loading
                ? mode === 'create'
                  ? 'Creating room...'
                  : 'Joining room...'
                : mode === 'create'
                  ? 'Create & Enter Room'
                  : 'Join Room'}
              <ArrowRight className="h-4 w-4" />
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
