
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

  const heading = isLogin
    ? 'Welcome back'
    : isSignup
      ? 'Create your account'
      : isForgotPassword
        ? 'Forgot your password?'
        : 'Set a new password'

  const description = isLogin
    ? 'Sign in to continue your Yumingo experience.'
    : isSignup
      ? 'Join Yumingo and discover great food around you.'
      : isForgotPassword
        ? 'Enter your email address and we will send you a secure password-reset link.'
        : 'Choose a strong new password for your Yumingo account.'

  const submitLabel = authLoading
    ? isLogin
      ? 'Signing in...'
      : isSignup
        ? 'Creating account...'
        : isForgotPassword
          ? 'Sending link...'
          : 'Updating password...'
    : isLogin
      ? 'Sign in'
      : isSignup
        ? 'Create account'
        : isForgotPassword
          ? 'Send reset link'
          : 'Update password'

  return (
    <div className="app-container auth-page">
      <main className="auth-layout">
        <section className="auth-visual-panel">
          <div className="auth-visual-content">
            <div className="auth-brand">
              <span className="auth-brand-icon">Y</span>
              <span>Yumingo</span>
            </div>

            <div className="auth-visual-message">
              <span className="auth-visual-eyebrow">
                GOOD FOOD. GOOD MOOD.
              </span>

              <h2>
                Your next
                <br />
                favourite meal
                <br />
                is just a click away.
              </h2>

              <p>
                Discover delicious food, explore local restaurants,
                and enjoy a better way to order.
              </p>
            </div>

            <div className="auth-visual-footer">
              <span className="auth-visual-dot" />
              Made for food lovers
            </div>
          </div>

          <div className="auth-decoration auth-decoration-one" />
          <div className="auth-decoration auth-decoration-two" />
        </section>

        <section className="auth-form-panel">
          <div className="auth-form-wrapper">
            <div className="auth-mobile-brand">
              <span className="auth-brand-icon">Y</span>
              <span>Yumingo</span>
            </div>

            {confirmationSent ? (
              <div className="auth-success-state" role="status">
                <div className="auth-success-icon">
                  <span>✓</span>
                </div>

                <span className="auth-form-eyebrow">ONE LAST STEP</span>
                <h1>You're almost there!</h1>

                <p>
                  Your account has been created successfully. Please check
                  your email inbox and click the confirmation link before
                  signing in.
                </p>

                <div className="auth-info-panel">
                  <span className="auth-info-icon">✉</span>
                  <div>
                    <strong>Check your inbox</strong>
                    <span>
                      Redirecting you to the login page in a few seconds...
                    </span>
                  </div>
                </div>
              </div>
            ) : (
              <>
                <div className="auth-heading">
                  <span className="auth-form-eyebrow">
                    {isLogin
                      ? 'WELCOME TO YUMINGO'
                      : isSignup
                        ? 'GET STARTED'
                        : 'ACCOUNT RECOVERY'}
                  </span>

                  <h1>{heading}</h1>
                  <p>{description}</p>
                </div>

                <form className="auth-form" onSubmit={onSubmit}>
                  <div className="auth-field">
                    <label htmlFor="email">Email address</label>
                    <input
                      id="email"
                      type="email"
                      value={email}
                      onChange={(event) => onEmailChange(event.target.value)}
                      placeholder="you@example.com"
                      autoComplete="email"
                      required
                      disabled={isResetPassword}
                    />
                  </div>

                  {!isForgotPassword && (
                    <div className="auth-field">
                      <label htmlFor="password">
                        {isResetPassword ? 'New password' : 'Password'}
                      </label>

                      <input
                        id="password"
                        type="password"
                        value={password}
                        onChange={(event) =>
                          onPasswordChange(event.target.value)
                        }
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

                      {(isSignup || isResetPassword) && (
                        <span className="auth-field-hint">
                          Use at least 6 characters.
                        </span>
                      )}
                    </div>
                  )}

                  {isResetPassword && (
                    <div className="auth-field">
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

                  {isLogin && (
                    <div className="auth-forgot-row">
                      <button
                        type="button"
                        className="auth-text-button"
                        onClick={onForgotPassword}
                        disabled={authLoading}
                      >
                        Forgot password?
                      </button>
                    </div>
                  )}

                  {accessError && (
                    <div className="auth-message auth-error" role="alert">
                      <span>!</span>
                      {accessError}
                    </div>
                  )}

                  {passwordResetSent && (
                    <div className="auth-message auth-success" role="status">
                      <span>✓</span>
                      If an account exists for this email, a password-reset
                      link has been sent. Check your inbox.
                    </div>
                  )}

                  {passwordResetComplete && (
                    <div className="auth-message auth-success" role="status">
                      <span>✓</span>
                      Your password has been updated successfully. Please
                      sign in with your new password.
                    </div>
                  )}

                  <button
                    type="submit"
                    className="auth-submit-button"
                    disabled={authLoading}
                  >
                    {submitLabel}
                    {!authLoading && <span aria-hidden="true">→</span>}
                  </button>
                </form>

                {!isForgotPassword && !isResetPassword ? (
                  <div className="auth-switch-row">
                    <span>
                      {isLogin
                        ? "Don't have an account?"
                        : 'Already have an account?'}
                    </span>

                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={onToggleAuthMode}
                      disabled={authLoading}
                    >
                      {isLogin ? 'Create account' : 'Sign in'}
                    </button>
                  </div>
                ) : (
                  <div className="auth-switch-row">
                    <button
                      type="button"
                      className="auth-text-button"
                      onClick={onBackToLogin}
                      disabled={authLoading}
                    >
                      ← Back to sign in
                    </button>
                  </div>
                )}
              </>
            )}

            <div className="auth-bottom-note">
              © {new Date().getFullYear()} Yumingo. All rights reserved.
            </div>
          </div>
        </section>
      </main>
    </div>
  )
}

export default AuthScreen
