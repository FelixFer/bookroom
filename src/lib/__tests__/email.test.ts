import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({
  send: vi.fn(),
  Resend: vi.fn(),
}))

vi.mock('resend', () => ({ Resend: mocks.Resend }))

const loadEmail = async () => {
  vi.resetModules()
  return import('@/lib/email')
}

describe('password reset email', () => {
  beforeEach(() => {
    delete process.env.RESEND_API_KEY
    delete process.env.EMAIL_FROM
    mocks.send.mockReset()
    mocks.Resend.mockReset()
    mocks.Resend.mockImplementation(() => ({ emails: { send: mocks.send } }))
  })

  it('returns false when the API key is unset', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sendPasswordResetEmail } = await loadEmail()
    await expect(sendPasswordResetEmail('user@example.com', 'https://example.com/reset')).resolves.toBe(false)
    expect(mocks.Resend).not.toHaveBeenCalled()
    expect(error).toHaveBeenCalled()
    error.mockRestore()
  })

  it('sends a reset email with the fallback sender and URL', async () => {
    process.env.RESEND_API_KEY = 'test-key'
    mocks.send.mockResolvedValue({ id: 'email-1' })
    const { sendPasswordResetEmail } = await loadEmail()

    await expect(sendPasswordResetEmail('user@example.com', 'https://example.com/reset?token=abc')).resolves.toBe(true)
    expect(mocks.Resend).toHaveBeenCalledWith('test-key')
    expect(mocks.send).toHaveBeenCalledWith(expect.objectContaining({
      from: 'onboarding@resend.dev',
      to: 'user@example.com',
      html: expect.stringContaining('https://example.com/reset?token=abc'),
    }))
  })

  it('uses EMAIL_FROM, returns false on send failure, and constructs once', async () => {
    process.env.RESEND_API_KEY = 'test-key'
    process.env.EMAIL_FROM = 'books@example.com'
    mocks.send.mockRejectedValue(new Error('send failed'))
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { sendPasswordResetEmail } = await loadEmail()

    await expect(sendPasswordResetEmail('one@example.com', 'https://example.com/one')).resolves.toBe(false)
    await expect(sendPasswordResetEmail('two@example.com', 'https://example.com/two')).resolves.toBe(false)
    expect(mocks.Resend).toHaveBeenCalledTimes(1)
    expect(mocks.send).toHaveBeenNthCalledWith(1, expect.objectContaining({ from: 'books@example.com' }))
    expect(error).toHaveBeenCalledTimes(2)
    error.mockRestore()
  })
})
