import type { AuthSessionResponse, MemberDTO, RoomDTO } from '@task-manager/shared';
import { apiFetch } from './http';

export function createRoomApi(payload: {
  name: string;
  password?: string;
  deviceToken?: string;
}): Promise<AuthSessionResponse> {
  return apiFetch<AuthSessionResponse>('/api/rooms/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function joinRoomApi(payload: {
  name: string;
  code: string;
  password?: string;
  deviceToken?: string;
}): Promise<AuthSessionResponse> {
  return apiFetch<AuthSessionResponse>('/api/rooms/join', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function getRoomMeApi(): Promise<{
  room: RoomDTO;
  member: MemberDTO;
  members: MemberDTO[];
}> {
  return apiFetch('/api/rooms/me');
}

export function removeMemberApi(memberId: string): Promise<{ removedMemberId: string }> {
  return apiFetch(`/api/rooms/members/${memberId}`, {
    method: 'DELETE',
  });
}

export function resetRoomApi(): Promise<{ reset: boolean }> {
  return apiFetch('/api/rooms/reset', {
    method: 'POST',
  });
}
