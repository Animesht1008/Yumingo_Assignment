
import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import type { Session } from '@supabase/supabase-js'

import { supabase } from '../lib/supabase'

export type AuthMode =
  | 'login'
  | 'signup'
  | 'forgot-password'
  | 'reset-password'

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)

  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [authMode, setAuthMode] = useState<AuthMode>('login')
  const [authLoading, setAuthLoading] = useState(false)
  const [confirmationSent, setConfirmationSent] = useState(false)
  const [passwordResetSent, setPasswordResetSent] = useState(false)
  const [passwordResetComplete, setPasswordResetComplete] = useState(false)
  const [passwordConfirmation, setPasswordConfirmation] = useState('')
  const [accessError, setAccessError] = useState('')

  // Automatically redirect to login after successful signup.
  useEffect(() => {
    if (!confirmationSent) return

    const timeoutId = window.setTimeout(() => {
      setAuthMode('login')
      setConfirmationSent(false)
      setAccessError('')
    }, 6000)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [confirmationSent])

  // Listen for Supabase authentication changes.
  useEffect(() => {
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, currentSession) => {
      if (event === 'PASSWORD_RECOVERY') {
        setEmail(currentSession?.user.email ?? '')
        setAuthMode('reset-password')
        setPasswordResetSent(false)
        setPasswordResetComplete(false)
      }

      setSession(currentSession)
    })

    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
    })

    return () => {
      subscription.unsubscribe()
    }
  }, [])

  // Authenticate an existing user.
  async function handleLogin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setConfirmationSent(false)

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      })

      if (error) {
        setAccessError(error.message)
      }
    } catch {
      setAccessError('Unable to sign in. Please try again.')
    } finally {
      setAuthLoading(false)
    }
  }

  // Send a password-reset email to the user.
  async function handleForgotPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setPasswordResetSent(false)

    try {
      const { error } = await supabase.auth.resetPasswordForEmail(
        email.trim(),
        { redirectTo: window.location.origin },
      )

      if (error) throw error

      setPasswordResetSent(true)
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to send the password-reset email. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Save the new password after the user opens the recovery link.
  async function handlePasswordUpdate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (password.length < 6) {
      setAccessError('Your new password must contain at least 6 characters.')
      return
    }

    if (password !== passwordConfirmation) {
      setAccessError('The password fields do not match.')
      return
    }

    setAuthLoading(true)
    setAccessError('')

    try {
      const { error } = await supabase.auth.updateUser({ password })
      if (error) throw error

      const { error: signOutError } = await supabase.auth.signOut()
      if (signOutError) throw signOutError

      setEmail('')
      setPassword('')
      setPasswordConfirmation('')
      setAuthMode('login')
      setPasswordResetComplete(true)
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to update your password. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Register a new customer account.
  async function handleSignup(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    setAuthLoading(true)
    setAccessError('')
    setConfirmationSent(false)

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
        },
      })

      if (error) {
        throw error
      }

      if (data.user && !data.session) {
        // Clear credentials and show the confirmation message.
        setEmail('')
        setPassword('')
        setPasswordConfirmation('')
        setConfirmationSent(true)
      } else if (data.session) {
        // Handle projects where email confirmation is disabled.
        setEmail('')
        setPassword('')
        setPasswordConfirmation('')
        setAuthMode('login')
        setConfirmationSent(false)
      } else {
        throw new Error(
          'Account registration could not be completed. Please try again.',
        )
      }
    } catch (error) {
      setAccessError(
        error instanceof Error
          ? error.message
          : 'Unable to create your account. Please try again.',
      )
    } finally {
      setAuthLoading(false)
    }
  }

  // Sign out the current user and clear authentication state.
  async function handleLogout(): Promise<boolean> {
    const { error } = await supabase.auth.signOut()

    if (error) {
      setAccessError(`Unable to sign out: ${error.message}`)
      return false
    }

    setEmail('')
    setPassword('')
    setAuthMode('login')
    setConfirmationSent(false)
    setPasswordResetSent(false)
    setPasswordResetComplete(false)
    setPasswordConfirmation('')
    setAccessError('')

    return true
  }

  return {
    session,
    email,
    setEmail,
    password,
    setPassword,
    authMode,
    setAuthMode,
    authLoading,
    confirmationSent,
    setConfirmationSent,
    passwordResetSent,
    setPasswordResetSent,
    passwordResetComplete,
    setPasswordResetComplete,
    passwordConfirmation,
    setPasswordConfirmation,
    accessError,
    setAccessError,
    handleLogin,
    handleSignup,
    handleForgotPassword,
    handlePasswordUpdate,
    handleLogout,
  }
}
