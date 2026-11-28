import { describe, expect, it, vi, beforeEach } from 'vitest';
import type { NextFunction, Request, Response } from 'express';

process.env.JWT_SECRET = 'test-secret-key-12345';

const mockFindFirst = vi.fn();
vi.mock('../prisma/client.js', () => ({
  prisma: {
    member: {
      findFirst: mockFindFirst,
    },
  },
}));

const { requireAuth, requireOwner } = await import('../middleware/auth.js');
const { signGuestToken } = await import('../utils/jwt.js');

describe('Auth Middleware', () => {
  beforeEach(() => {
    mockFindFirst.mockReset();
  });

  it('rejects requests without Bearer token (401)', async () => {
    const req = { headers: {} } as Request;
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, {} as Response, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      statusCode: number;
    };
    expect(err.statusCode).toBe(401);
  });

  it('rejects valid JWT if member no longer belongs to that room (403)', async () => {
    const token = signGuestToken({ memberId: 'm1', roomId: 'r1' });
    mockFindFirst.mockResolvedValueOnce(null);

    const req = { headers: { authorization: `Bearer ${token}` } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, {} as Response, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      statusCode: number;
    };
    expect(err.statusCode).toBe(403);
  });

  it('attaches req.auth when member belongs to the room', async () => {
    const token = signGuestToken({ memberId: 'm1', roomId: 'r1' });
    mockFindFirst.mockResolvedValueOnce({
      id: 'm1',
      roomId: 'r1',
      name: 'Aman',
      role: 'OWNER',
    });

    const req = { headers: { authorization: `Bearer ${token}` } } as Request;
    const next = vi.fn() as unknown as NextFunction;

    await requireAuth(req, {} as Response, next);
    expect(req.auth).toEqual({
      memberId: 'm1',
      roomId: 'r1',
      role: 'OWNER',
      memberName: 'Aman',
    });
    expect((next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]).toEqual([]);
  });

  it('requireOwner blocks non-OWNER members (403)', () => {
    const req = {
      auth: { memberId: 'm2', roomId: 'r1', role: 'MEMBER', memberName: 'Sam' },
    } as Request;
    const next = vi.fn() as unknown as NextFunction;

    requireOwner(req, {} as Response, next);
    const err = (next as unknown as ReturnType<typeof vi.fn>).mock.calls[0]![0] as {
      statusCode: number;
    };
    expect(err.statusCode).toBe(403);
  });
});
