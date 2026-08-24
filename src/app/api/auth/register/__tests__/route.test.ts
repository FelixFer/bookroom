import { beforeEach, describe, expect, it, vi } from 'vitest'

const { prisma } = vi.hoisted(() => ({
  prisma: {
    user: {
      findUnique: vi.fn(),
      create: vi.fn(),
    },
  },
}))
vi.mock('@/lib/prisma', () => ({ prisma }))

import { verifyPassword } from '@/lib/password'
import { POST } from '@/app/api/auth/register/route'

const request = (body: unknown) => new Request('http://localhost/api/auth/register', {
  method: 'POST',
  body: typeof body === 'string' ? body : JSON.stringify(body),
})

describe('register route', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    prisma.user.findUnique.mockResolvedValue(null)
  })

  it.each([
    ['invalid payload', 'not json', 400],
    ['missing email', { password: 'password' }, 422],
    ['bad email', { email: 'not-an-email', password: 'password' }, 422],
    ['short password', { email: 'user@example.com', password: 'short' }, 422],
    ['invalid name', { email: 'user@example.com', password: 'password', name: 'bad name' }, 422],
  ])('rejects %s', async (_label, body, status) => {
    const response = await POST(request(body))
    expect(response.status).toBe(status)
  })

  it('returns conflict for a duplicate email', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing' })

    const response = await POST(request({
      email: ' User@Example.COM ',
      password: 'password',
    }))

    expect(response.status).toBe(409)
    expect(await response.json()).toEqual({ error: 'Email already exists' })
    expect(prisma.user.create).not.toHaveBeenCalled()
  })

  it('creates a normalized user with a password hash and nullable empty name', async () => {
    prisma.user.create.mockResolvedValue({ id: 'new-user' })

    const response = await POST(request({
      email: ' User@Example.COM ',
      password: 'password',
      name: '   ',
    }))

    expect(response.status).toBe(201)
    expect(await response.json()).toEqual({ message: 'Account created' })
    const data = prisma.user.create.mock.calls[0][0].data
    expect(data).toMatchObject({ email: 'user@example.com', name: null })
    expect(data.passwordHash).toMatch(/^scrypt:[\da-f]+:[\da-f]+$/)
    expect(verifyPassword('password', data.passwordHash)).toBe(true)
  })
})
