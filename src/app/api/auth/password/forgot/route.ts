import { prisma } from '@/lib/prisma'
import { generateResetToken, hashResetToken } from '@/lib/password-reset'
import { sendPasswordResetEmail } from '@/lib/email'
import { ok, err, parseBody, withErrors, isUniqueConstraintError } from '@/lib/server-utils'
import { normalizeEmail } from '@/lib/validation'
import { NextRequest } from 'next/server'

const TOKEN_ATTEMPTS = 3

export const POST = withErrors(async (request: NextRequest) => {
  const { body, response } = await parseBody(request)
  if (!body) return response

  const email = normalizeEmail(body.email)
  if (!email) return err('Email is required', 422)

  const user = await prisma.user.findUnique({ where: { email }, select: { id: true } })
  if (!user) return err('Email not found', 404)

  const expiresAt = new Date(Date.now() + 3600000)

  let token: string | null = null
  for (let attempt = 0; attempt < TOKEN_ATTEMPTS && token === null; attempt++) {
    const candidate = generateResetToken()
    try {
      await prisma.passwordResetToken.create({
        data: { userId: user.id, tokenHash: hashResetToken(candidate), expiresAt },
      })
      token = candidate
    } catch (error) {
      // Only a token hash collision is worth retrying; anything else is a real failure.
      if (!isUniqueConstraintError(error)) throw error
    }
  }

  if (token === null) return err('Could not create a reset link. Please try again.', 500)

  const resetUrl = `${request.nextUrl.origin}/reset-password?token=${encodeURIComponent(token)}`

  try {
    await sendPasswordResetEmail(email, resetUrl)
  } catch (error) {
    console.error('Failed to send password reset email:', error)
    if (process.env.NODE_ENV === 'production') {
      return err('Could not send the reset email. Please try again later.', 502)
    }
    return ok({ ok: true, resetUrl })
  }

  return ok({ ok: true })
})
