import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma, verifyPassword } = vi.hoisted(() => ({
  prisma: { user: { findUnique: vi.fn() } },
  verifyPassword: vi.fn(),
}))
vi.mock('@/lib/prisma', () => ({ prisma }))
vi.mock('@/lib/password', () => ({ verifyPassword }))

import { authOptions } from '@/auth'

const authorize = authOptions.providers[0].options?.authorize as (credentials?: Record<string, unknown>) => Promise<unknown>

describe('auth options', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('rejects missing or invalid credential values', async () => {
    await expect(authorize({ email: 'user@example.com' })).rejects.toThrow('Email and password are required')
    await expect(authorize({ email: 42, password: 'password' })).rejects.toThrow('Email and password are required')
    await expect(authorize({ email: '   ', password: 'password' })).rejects.toThrow('Email is required')
  })

  it('rejects unknown users and incorrect passwords', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null)
    await expect(authorize({ email: 'user@example.com', password: 'password' }))
      .rejects.toThrow('Incorrect email or password')

    prisma.user.findUnique.mockResolvedValueOnce({
      id: 'user-1',
      email: 'user@example.com',
      name: 'Alice',
      passwordHash: 'hash',
    })
    verifyPassword.mockReturnValue(false)
    await expect(authorize({ email: 'user@example.com', password: 'password' }))
      .rejects.toThrow('Incorrect email or password')
  })

  it('normalizes email before lookup and returns the user on success', async () => {
    const user = {
      id: 'user-1',
      email: 'user@example.com',
      name: null,
      passwordHash: 'hash',
    }
    prisma.user.findUnique.mockResolvedValue(user)
    verifyPassword.mockReturnValue(true)

    await expect(authorize({ email: ' User@Example.COM ', password: 'password' }))
      .resolves.toEqual({ id: 'user-1', email: 'user@example.com', name: undefined })
    expect(prisma.user.findUnique).toHaveBeenCalledWith(expect.objectContaining({
      where: { email: 'user@example.com' },
    }))
  })

  it('persists user ids in JWTs and exposes token data on sessions', async () => {
    const callbacks = authOptions.callbacks!
    const token = { sub: 'subject' }
    expect(callbacks.jwt!({ token, user: { id: 'user-1' } } as never)).toEqual({
      sub: 'subject',
      id: 'user-1',
    })
    expect(callbacks.jwt!({ token, user: undefined } as never)).toBe(token)

    const session = { user: {} }
    expect(callbacks.session!({
      session,
      token: { id: 'user-1', name: 'Alice' },
    } as never)).toEqual({ user: { id: 'user-1', name: 'Alice' } })
    const unchanged = { user: {} }
    expect(callbacks.session!({ session: unchanged, token: {} } as never)).toBe(unchanged)
  })
})
