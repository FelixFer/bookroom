import { prisma } from '@/lib/prisma'
import { hashPassword } from '@/lib/password'
import { ok, err, parseBody, withErrors, isUniqueConstraintError } from '@/lib/server-utils'
import { normalizeEmail, isValidPassword, PASSWORD_TOO_SHORT, normalizeName, isValidName, NAME_INVALID } from '@/lib/validation'

export const POST = withErrors(async (request: Request) => {
  const { body, response } = await parseBody(request)
  if (!body) return response

  const email = normalizeEmail(body.email)
  const password = typeof body.password === 'string' ? body.password : ''
  const name = normalizeName(body.name)

  if (!email) return err('Email is required', 422)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err('Invalid email format', 422)
  if (!isValidPassword(password)) return err(PASSWORD_TOO_SHORT, 422)
  if (name && !isValidName(name)) return err(NAME_INVALID, 422)

  const existing = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (existing) return err('Email already exists', 409)

  try {
    await prisma.user.create({
      data: { email, name: name || null, passwordHash: hashPassword(password) },
    })
  } catch (error) {
    // Concurrent signup with the same email won the race.
    if (isUniqueConstraintError(error)) return err('Email already exists', 409)
    throw error
  }

  return ok({ message: 'Account created' }, 201)
})
