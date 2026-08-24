import type { NextAuthOptions } from 'next-auth'
import type { JWT } from 'next-auth/jwt'
import Credentials from 'next-auth/providers/credentials'
import { prisma } from '@/lib/prisma'
import { verifyPassword } from '@/lib/password'
import { normalizeEmail } from '@/lib/validation'

const INVALID_CREDENTIALS = 'Incorrect email or password'

export const authOptions: NextAuthOptions = {
  secret: process.env.NEXTAUTH_SECRET,

  providers: [
    Credentials({
      credentials: {
        email: { label: 'Email', type: 'email' },
        password: { label: 'Password', type: 'password' },
      },
      authorize: async (credentials) => {
        const email = credentials?.email
        const password = credentials?.password
        if (typeof email !== 'string' || typeof password !== 'string')
          throw new Error('Email and password are required')

        const normalizedEmail = normalizeEmail(email)
        if (!normalizedEmail) throw new Error('Email is required')

        let user
        try {
          user = await prisma.user.findUnique({
            where: { email: normalizedEmail },
            select: { id: true, email: true, name: true, passwordHash: true },
          })
        } catch (e) {
          // Never surface infrastructure details to the sign-in form.
          console.error('Credentials lookup failed:', e)
          throw new Error('Login failed. Please try again.')
        }

        if (!user) throw new Error(INVALID_CREDENTIALS)
        if (!verifyPassword(password, user.passwordHash)) throw new Error(INVALID_CREDENTIALS)

        return { id: user.id, email: user.email, name: user.name ?? undefined }
      },
    }),
  ],

  session: { strategy: 'jwt' },

  callbacks: {
    // Persist user id into the token on sign-in
    jwt: ({ token, user }): JWT => {
      if (user) token.id = user.id
      return token
    },

    // Expose user id (and name) to the session object
    session: ({ session, token }) => {
      if (token.id) session.user.id = token.id as string
      if (token.name) session.user.name = token.name
      return session
    },
  },

  pages: {
    signIn: '/',
  },
}
