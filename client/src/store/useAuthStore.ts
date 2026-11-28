import { create } from 'zustand';
import type { AuthSessionResponse, MemberDTO, RoomDTO } from '@task-manager/shared';

interface AuthState {
  token: string | null;
  deviceToken: string;
  room: RoomDTO | null;
  member: MemberDTO | null;
  members: MemberDTO[];
  setSession: (session: AuthSessionResponse) => void;
  setRoomContext: (payload: { room: RoomDTO; member: MemberDTO; members: MemberDTO[] }) => void;
  setMembers: (members: MemberDTO[]) => void;
  logout: () => void;
}

const STORAGE_KEY = 'tm_session';
const DEVICE_TOKEN_KEY = 'tm_device_token';

function getOrCreateDeviceToken(): string {
  const existing = localStorage.getItem(DEVICE_TOKEN_KEY);
  if (existing) return existing;
  const created = crypto.randomUUID();
  localStorage.setItem(DEVICE_TOKEN_KEY, created);
  return created;
}

function loadSavedSession(): Pick<AuthState, 'token' | 'room' | 'member'> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { token: null, room: null, member: null };
    const parsed = JSON.parse(raw) as {
      token?: string;
      room?: RoomDTO;
      member?: MemberDTO;
    };
    return {
      token: parsed.token ?? null,
      room: parsed.room ?? null,
      member: parsed.member ?? null,
    };
  } catch {
    return { token: null, room: null, member: null };
  }
}

const initial = loadSavedSession();

export const useAuthStore = create<AuthState>((set) => ({
  token: initial.token,
  deviceToken: getOrCreateDeviceToken(),
  room: initial.room,
  member: initial.member,
  members: [],
  setSession: (session) => {
    localStorage.setItem(DEVICE_TOKEN_KEY, session.deviceToken);
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        token: session.token,
        room: session.room,
        member: session.member,
      }),
    );
    set({
      token: session.token,
      deviceToken: session.deviceToken,
      room: session.room,
      member: session.member,
    });
  },
  setRoomContext: ({ room, member, members }) => {
    set((state) => {
      if (state.token) {
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ token: state.token, room, member }),
        );
      }
      return { room, member, members };
    });
  },
  setMembers: (members) => set({ members }),
  logout: () => {
    localStorage.removeItem(STORAGE_KEY);
    set({ token: null, room: null, member: null, members: [] });
  },
}));
