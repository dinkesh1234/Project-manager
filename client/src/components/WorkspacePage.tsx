import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type {
  ActivityDTO,
  ChatMessageDTO,
  MemberDTO,
  ProjectDTO,
  StepDTO,
  TypingPayload,
} from '@task-manager/shared';
import {
  Bot,
  Check,
  Compass,
  Copy,
  Home,
  ListTodo,
  LogOut,
  MessageSquare,
  RotateCcw,
  Shield,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { getRoomMeApi, removeMemberApi, resetRoomApi } from '../api/roomsApi';
import { ApiError } from '../api/http';
import { useAuthStore } from '../store/useAuthStore';
import { useChatStore } from '../store/useChatStore';
import { useProjectStore } from '../store/useProjectStore';
import { connectSocket, disconnectSocket } from '../utils/socket';
import { AiPromptModal } from './AiPromptModal';
import { Avatar } from './Avatar';
import { ChatPanel } from './ChatPanel';
import { FlowPage } from './FlowPage';
import { HomeScreen } from './HomeScreen';
import { ProgressReportModal } from './ProgressReportModal';
import { ProjectBoard } from './ProjectBoard';
import { ThemeToggle } from './ThemeToggle';
import type { PromptGoal } from '../utils/promptGenerator';

type WorkspaceTab = 'home' | 'tasks' | 'flow';

export function WorkspacePage() {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const { token, room, member, members, setRoomContext, setMembers, logout } =
    useAuthStore();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copiedCode, setCopiedCode] = useState(false);
  const [showMembersPanel, setShowMembersPanel] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [socketConnected, setSocketConnected] = useState(false);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<WorkspaceTab>('home');
  const [showReportModal, setShowReportModal] = useState(false);
  const [aiPromptTarget, setAiPromptTarget] = useState<{
    open: boolean;
    step?: StepDTO;
    goal?: PromptGoal;
    errorText?: string;
  }>({ open: false });

  const {
    project,
    activities,
    loading: projectLoading,
    applyStepUpdate,
    removeStepFromState,
    setProject,
    setSelectedFeature,
    prependActivity,
    fetchProject,
  } = useProjectStore();
  const { appendMessage, setTyping, fetchMessages, clearChat } = useChatStore();

  useEffect(() => {
    if (!token || !room || room.code.toUpperCase() !== (code ?? '').toUpperCase()) {
      navigate('/', { replace: true });
      return;
    }

    let cancelled = false;
    async function loadContext() {
      setLoading(true);
      setError(null);
      try {
        const ctx = await getRoomMeApi();
        if (!cancelled) {
          setRoomContext(ctx);
        }
      } catch (err) {
        if (cancelled) return;
        if (err instanceof ApiError && (err.status === 401 || err.status === 403)) {
          logout();
          navigate('/', { replace: true });
          return;
        }
        setError(err instanceof Error ? err.message : 'Failed to load room.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadContext();
    void fetchProject();
    return () => {
      cancelled = true;
    };
  }, [token, room?.code, code, navigate, setRoomContext, logout, fetchProject]);

  // Socket.IO live sync & automatic reconnect resync
  useEffect(() => {
    if (!token || !room) return;
    const sock = connectSocket(token);
    let wasDisconnected = false;

    sock.on('connect', () => {
      setSocketConnected(true);
      if (wasDisconnected) {
        wasDisconnected = false;
        void getRoomMeApi().then(setRoomContext).catch(() => {});
        void fetchProject();
      }
    });

    sock.on('disconnect', () => {
      setSocketConnected(false);
      wasDisconnected = true;
    });

    sock.on('member:joined', ({ member: joined }: { member: MemberDTO }) => {
      const current = useAuthStore.getState().members;
      const exists = current.some((m) => m.id === joined.id);
      setMembers(
        exists
          ? current.map((m) => (m.id === joined.id ? joined : m))
          : [...current, joined],
      );
    });

    sock.on('member:left', ({ memberId }: { memberId: string }) => {
      const current = useAuthStore.getState().members;
      setMembers(
        current.map((m) => (m.id === memberId ? { ...m, isOnline: false } : m)),
      );
    });

    sock.on('member:removed', ({ removedMemberId }: { removedMemberId: string }) => {
      const me = useAuthStore.getState().member;
      if (me?.id === removedMemberId) {
        logout();
        navigate('/', { replace: true });
        return;
      }
      const current = useAuthStore.getState().members;
      setMembers(current.filter((m) => m.id !== removedMemberId));
    });

    sock.on('step:updated', (step: StepDTO) => {
      applyStepUpdate(step);
    });

    sock.on('substep:toggled', ({ step }: { step: StepDTO }) => {
      applyStepUpdate(step);
    });

    sock.on('step:deleted', ({ trackId, stepId }: { trackId: string; stepId: string }) => {
      removeStepFromState(trackId, stepId);
    });

    sock.on('project:updated', ({ project }: { project: ProjectDTO }) => {
      setProject(project);
    });

    sock.on('room:reset', () => {
      setProject(null);
      clearChat();
      void fetchProject();
      void fetchMessages();
    });

    sock.on('activity:new', (activity: ActivityDTO) => {
      prependActivity(activity);
    });

    sock.on('chat:message', (message: ChatMessageDTO) => {
      appendMessage(message);
    });

    sock.on('typing', (payload: TypingPayload) => {
      setTyping(payload);
    });

    return () => {
      disconnectSocket();
      setSocketConnected(false);
    };
  }, [
    token,
    room?.id,
    setMembers,
    setRoomContext,
    logout,
    navigate,
    applyStepUpdate,
    removeStepFromState,
    setProject,
    prependActivity,
    fetchProject,
  ]);

  async function handleCopyCode() {
    if (!room) return;
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  }

  async function handleRemoveMember(targetId: string) {
    try {
      await removeMemberApi(targetId);
      setMembers(members.filter((m) => m.id !== targetId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to remove member.');
    }
  }

  async function handleResetRoom() {
    setResetting(true);
    try {
      await resetRoomApi();
      setConfirmReset(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset room.');
    } finally {
      setResetting(false);
    }
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center text-sm text-slate-500">
        Loading workspace...
      </div>
    );
  }

  if (!room || !member) {
    return null;
  }

  const onlineCount = members.filter((m) => m.isOnline).length;

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-slate-950">
      <header className="sticky top-0 z-20 border-b border-slate-200 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur px-4 sm:px-6 py-3">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white text-xs font-bold">
              SG
            </span>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm sm:text-base">Room</span>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="inline-flex items-center gap-1.5 rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 font-mono text-xs font-semibold hover:bg-slate-200 dark:hover:bg-slate-700 cursor-pointer"
                  title="Copy room code"
                >
                  {room.code}
                  {copiedCode ? (
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                  ) : (
                    <Copy className="h-3.5 w-3.5 text-slate-500" />
                  )}
                </button>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2">
                <span>
                  Signed in as <span className="font-medium">{member.name}</span>
                  {member.role === 'OWNER' && ' (Owner)'}
                </span>
                <span
                  className={`inline-flex items-center gap-1 text-[11px] ${
                    socketConnected
                      ? 'text-emerald-600 dark:text-emerald-400'
                      : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {socketConnected ? (
                    <Wifi className="h-3 w-3" />
                  ) : (
                    <WifiOff className="h-3 w-3" />
                  )}
                  {socketConnected ? 'Live' : 'Reconnecting'}
                </span>
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3">
            <button
              type="button"
              onClick={() => setShowMembersPanel((prev) => !prev)}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <div className="flex -space-x-1.5">
                {members.slice(0, 4).map((m) => (
                  <Avatar
                    key={m.id}
                    name={m.name}
                    isOnline={m.isOnline}
                    isOwner={m.role === 'OWNER'}
                    size="sm"
                  />
                ))}
              </div>
              <Users className="h-3.5 w-3.5 text-slate-500" />
              <span>
                {onlineCount}/{members.length}
              </span>
            </button>

            {member.role === 'OWNER' && (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 dark:border-rose-900/60 px-2.5 py-1.5 text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Reset Room</span>
              </button>
            )}

            <ThemeToggle />

            <button
              type="button"
              onClick={() => {
                logout();
                navigate('/');
              }}
              aria-label="Leave room"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Leave</span>
            </button>
          </div>
        </div>
      </header>

      {error && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div
            role="alert"
            className="rounded-lg border border-rose-200 dark:border-rose-900/60 bg-rose-50 dark:bg-rose-950/40 px-4 py-2.5 text-sm text-rose-700 dark:text-rose-300"
          >
            {error}
          </div>
        </div>
      )}

      {showMembersPanel && (
        <div className="max-w-7xl w-full mx-auto px-4 sm:px-6 pt-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4">
            <h2 className="text-sm font-semibold mb-3">Room Members ({members.length})</h2>
            <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
              {members.map((m) => (
                <div
                  key={m.id}
                  className="flex items-center justify-between rounded-lg border border-slate-100 dark:border-slate-800 px-3 py-2"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Avatar
                      name={m.name}
                      isOnline={m.isOnline}
                      isOwner={m.role === 'OWNER'}
                      size="sm"
                    />
                    <div className="truncate">
                      <p className="text-sm font-medium truncate">{m.name}</p>
                      <p className="text-xs text-slate-500 flex items-center gap-1">
                        {m.role === 'OWNER' && <Shield className="h-3 w-3 text-indigo-500" />}
                        {m.role === 'OWNER' ? 'Owner' : 'Member'}
                      </p>
                    </div>
                  </div>
                  {member.role === 'OWNER' && m.role !== 'OWNER' && (
                    <button
                      type="button"
                      onClick={() => handleRemoveMember(m.id)}
                      aria-label={`Remove ${m.name}`}
                      className="p-1.5 text-slate-400 hover:text-rose-600 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Desktop Top Navigation Bar */}
      <nav
        aria-label="Workspace navigation"
        className="hidden lg:block border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
      >
        <div className="max-w-7xl mx-auto px-6 flex items-center justify-between h-12">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'home', label: 'Home', icon: Home },
                { id: 'tasks', label: 'Tasks', icon: ListTodo },
                { id: 'flow', label: 'Flow', icon: Compass },
              ] as const
            ).map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300'
                      : 'text-slate-600 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {item.label}
                </button>
              );
            })}
          </div>

          {project && (
            <button
              type="button"
              onClick={() => setAiPromptTarget({ open: true })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 text-xs font-medium cursor-pointer"
            >
              <Bot className="h-3.5 w-3.5" />
              Prompt Maker
            </button>
          )}
        </div>
      </nav>

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 pb-24 lg:pb-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <section className="lg:col-span-8">
          {activeTab === 'home' && (
            <HomeScreen
              project={project}
              members={members}
              activities={activities}
              loading={projectLoading}
              onGoToTasks={(feature) => {
                setSelectedFeature(feature ?? null);
                setActiveTab('tasks');
              }}
              onGoToFlow={() => setActiveTab('flow')}
              onOpenPromptMaker={(step) => setAiPromptTarget({ open: true, step })}
            />
          )}

          {activeTab === 'tasks' && (
            <ProjectBoard
              onOpenAiPrompt={(step) =>
                setAiPromptTarget({
                  open: true,
                  step,
                  ...(step?.isStuck
                    ? { goal: 'Fix an error', errorText: step.stuckNote ?? '' }
                    : {}),
                })
              }
            />
          )}

          {activeTab === 'flow' && (
            <FlowPage
              project={project}
              onGoToTasks={() => setActiveTab('tasks')}
            />
          )}
        </section>

        <aside className="hidden lg:block lg:col-span-4">
          <ChatPanel />
        </aside>
      </main>

      {/* Mobile Slide-Over Chat Drawer */}
      {mobileChatOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Team Chat"
          className="lg:hidden fixed inset-0 z-40 bg-black/50 flex justify-end"
        >
          <div className="w-full max-w-md bg-white dark:bg-slate-900 h-full p-3 flex flex-col">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileChatOpen(false)}
                aria-label="Close chat"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="flex-1 min-h-0">
              <ChatPanel />
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 border-t border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-slate-900/95 backdrop-blur px-2 py-1.5 grid grid-cols-5 gap-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('home')}
          className={`flex flex-col items-center py-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'home'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500'
          }`}
        >
          <Home className="h-4 w-4 mb-0.5" />
          Home
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('tasks')}
          className={`flex flex-col items-center py-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'tasks'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500'
          }`}
        >
          <ListTodo className="h-4 w-4 mb-0.5" />
          Tasks
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('flow')}
          className={`flex flex-col items-center py-1 text-[11px] font-medium cursor-pointer ${
            activeTab === 'flow'
              ? 'text-indigo-600 dark:text-indigo-400'
              : 'text-slate-500'
          }`}
        >
          <Compass className="h-4 w-4 mb-0.5" />
          Flow
        </button>
        <button
          type="button"
          disabled={!project}
          onClick={() => setAiPromptTarget({ open: true })}
          className="flex flex-col items-center py-1 text-[11px] font-medium text-slate-500 disabled:opacity-40 cursor-pointer"
        >
          <Bot className="h-4 w-4 mb-0.5" />
          Prompt
        </button>
        <button
          type="button"
          onClick={() => setMobileChatOpen(true)}
          className="flex flex-col items-center py-1 text-[11px] font-medium text-slate-500 cursor-pointer"
        >
          <MessageSquare className="h-4 w-4 mb-0.5" />
          Chat
        </button>
      </nav>

      {aiPromptTarget.open && project && (
        <AiPromptModal
          project={project}
          initialStep={aiPromptTarget.step}
          initialGoal={aiPromptTarget.goal}
          initialErrorText={aiPromptTarget.errorText}
          onClose={() => setAiPromptTarget({ open: false })}
        />
      )}

      {showReportModal && project && (
        <ProgressReportModal
          project={project}
          activities={activities}
          onClose={() => setShowReportModal(false)}
        />
      )}

      {confirmReset && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="reset-dialog-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div className="max-w-sm w-full rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-xl">
            <h3 id="reset-dialog-title" className="text-lg font-semibold">
              Reset Room?
            </h3>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              This permanently deletes the project plan, all tasks, and chat messages in room{' '}
              <span className="font-mono font-semibold">{room.code}</span>. Members will remain
              in the room.
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={resetting}
                onClick={handleResetRoom}
                className="rounded-lg bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white px-3.5 py-2 text-sm font-medium cursor-pointer"
              >
                {resetting ? 'Resetting...' : 'Yes, Reset Room'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
