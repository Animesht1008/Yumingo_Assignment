
interface AppStatusScreenProps {
  status: 'loading' | 'error' | 'denied'
  message: string
  onLogout?: () => void
}

function AppStatusScreen({
  status,
  message,
  onLogout,
}: AppStatusScreenProps) {
  if (status === 'loading') {
    return (
      <div className="app-container">
        <main className="dashboard-content">
          <p>{message}</p>
        </main>
      </div>
    )
  }

  return (
    <div className="app-container">
      <main className="dashboard-content">
        <section className="login-card">
          <h2>Access Denied</h2>

          <p
            className={status === 'error' ? 'error-message' : undefined}
            role={status === 'error' ? 'alert' : undefined}
          >
            {message}
          </p>

          <button
            type="button"
            onClick={() => onLogout?.()}
          >
            Sign Out
          </button>
        </section>
      </main>
    </div>
  )
}

export default AppStatusScreen
