
import type { FormEvent } from 'react'

type AuthMode = 'login' | 'signup' | 'forgot-password' | 'reset-password'

interface AuthScreenProps {
  authMode: AuthMode
  email: string
  password: string
  passwordConfirmation: string
  authLoading: boolean
  accessError: string
  confirmationSent: boolean
  passwordResetSent: boolean
  passwordResetComplete: boolean
  onEmailChange: (value: string) => void
  onPasswordChange: (value: string) => void
  onPasswordConfirmationChange: (value: string) => void
  onSubmit: (event: FormEvent<HTMLFormElement>) => void
  onForgotPassword: () => void
  onToggleAuthMode: () => void
  onBackToLogin: () => void
}

function AuthScreen({
  authMode,
  email,
  password,
  passwordConfirmation,
  authLoading,
  accessError,
  confirmationSent,
  passwordResetSent,
  passwordResetComplete,
  onEmailChange,
  onPasswordChange,
  onPasswordConfirmationChange,
  onSubmit,
  onForgotPassword,
  onToggleAuthMode,
  onBackToLogin,
}: AuthScreenProps) {
  const isLogin = authMode === 'login'
  const isSignup = authMode === 'signup'
  const isForgotPassword = authMode === 'forgot-password'
  const isResetPassword = authMode === 'reset-password'

  return (
    <div className="app-container">
      <main className="login-container">
        <div className="login-card">
          <h1>Yumingo</h1>

          <p>
            {isLogin
              ? 'Sign in to access your dashboard.'
              : isSignup
                ? 'Create your Yumingo customer account.'
                : isForgotPassword
                  ? 'Enter your email address and we will send you a password-reset link.'
                  : 'Choose a new password for your Yumingo account.'}
          </p>

          {confirmationSent ? (
            <div role="status">
              <p>
                Account created successfully! Please check your email inbox
                and click the confirmation link before signing in.
              </p>
              <p>
                Redirecting you to the login page in a few seconds...
              </p>
            </div>
          ) : (
            <form onSubmit={onSubmit}>
              <div className="form-group">
                <label htmlFor="email">Email address</label>
                <input
                  id="email"
                  type="email"
                  value={email}
                  onChange={(event) => onEmailChange(event.target.value)}
                  placeholder="Enter your email"
                  autoComplete="email"
                  required
                  disabled={isResetPassword}
                />
              </div>

              {!isForgotPassword && (
                <div className="form-group">
                  <label htmlFor="password">
                    {isResetPassword ? 'New password' : 'Password'}
                  </label>

                  <input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(event) => onPasswordChange(event.target.value)}
                    placeholder={
                      isResetPassword
                        ? 'Enter your new password'
                        : 'Enter your password'
                    }
                    autoComplete={
                      isLogin ? 'current-password' : 'new-password'
                    }
                    minLength={6}
                    required
                  />
                </div>
              )}

              {isResetPassword && (
                <div className="form-group">
                  <label htmlFor="passwordConfirmation">
                    Confirm new password
                  </label>

                  <input
                    id="passwordConfirmation"
                    type="password"
                    value={passwordConfirmation}
                    onChange={(event) =>
                      onPasswordConfirmationChange(event.target.value)
                    }
                    placeholder="Re-enter your new password"
                    autoComplete="new-password"
                    minLength={6}
                    required
                  />
                </div>
              )}

              {accessError && (
                <p className="error-message" role="alert">
                  {accessError}
                </p>
              )}

              {passwordResetSent && (
                <p role="status">
                  If an account exists for this email, a password-reset link
                  has been sent. Check your inbox.
                </p>
              )}

              {passwordResetComplete && (
                <p role="status">
                  Your password has been updated successfully. Please sign in
                  with your new password.
                </p>
              )}

              <button type="submit" disabled={authLoading}>
                {authLoading
                  ? isLogin
                    ? 'Signing in...'
                    : isSignup
                      ? 'Creating account...'
                      : isForgotPassword
                        ? 'Sending link...'
                        : 'Updating password...'
                  : isLogin
                    ? 'Sign In'
                    : isSignup
                      ? 'Create Account'
                      : isForgotPassword
                        ? 'Send Reset Link'
                        : 'Update Password'}
              </button>
            </form>
          )}

          {!confirmationSent && isLogin && (
            <button
              type="button"
              onClick={onForgotPassword}
              disabled={authLoading}
            >
              Forgot password?
            </button>
          )}

          {!confirmationSent && !isForgotPassword && !isResetPassword && (
            <button
              type="button"
              onClick={onToggleAuthMode}
              disabled={authLoading}
            >
              {isLogin
                ? 'Create a new account'
                : 'Already have an account? Sign in'}
            </button>
          )}

          {!confirmationSent && (isForgotPassword || isResetPassword) && (
            <button
              type="button"
              onClick={onBackToLogin}
              disabled={authLoading}
            >
              Back to sign in
            </button>
          )}
        </div>
      </main>
    </div>
  )
}

export default AuthScreen
