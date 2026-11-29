
import { useCallback, useEffect, useState } from 'react'

import { supabase } from '../lib/supabase'

interface OnboardingApplication {
  id: string
  user_id: string
  application_type: 'restaurant' | 'rider'
  restaurant_name: string | null
  restaurant_address: string | null
  vehicle_type: string | null
  status: 'pending' | 'approved' | 'rejected'
  created_at: string
  reviewed_at: string | null
}

interface AdminDashboardProps {
  onLogout: () => Promise<void>
}

function AdminDashboard({ onLogout }: AdminDashboardProps) {
  const [applications, setApplications] = useState<OnboardingApplication[]>([])
  const [loading, setLoading] = useState(true)
  const [processingId, setProcessingId] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const loadApplications = useCallback(async (showLoading = false) => {
    if (showLoading) {
        setLoading(true)
        setError('')
    }

    try {
      const { data, error: fetchError } = await supabase
        .from('onboarding_applications')
        .select(`
          id,
          user_id,
          application_type,
          restaurant_name,
          restaurant_address,
          vehicle_type,
          status,
          created_at,
          reviewed_at
        `)
        .order('created_at', { ascending: false })

      if (fetchError) {
        throw new Error(fetchError.message)
      }

      setApplications((data ?? []) as OnboardingApplication[])
    } catch (fetchError) {
      setError(
        fetchError instanceof Error
          ? fetchError.message
          : 'Unable to load onboarding applications.',
      )
    } finally {
      setLoading(false)
    }
  }, [])

    useEffect(() => {
    let isMounted = true

    async function fetchInitialApplications() {
        try {
            const { data, error: fetchError } = await supabase
                .from('onboarding_applications')
                .select(`
                id,
                user_id,
                application_type,
                restaurant_name,
                restaurant_address,
                vehicle_type,
                status,
                created_at,
                reviewed_at
                `)
                .order('created_at', { ascending: false })

                if (!isMounted) return

                if (fetchError) {
                    setError(fetchError.message)
                } else {
                setApplications((data ?? []) as OnboardingApplication[])
                }
                } catch (fetchError) {
                if (isMounted) {
                    setError(
                    fetchError instanceof Error
                        ? fetchError.message
                        : 'Unable to load onboarding applications.',
                    )
                }
                } finally {
                if (isMounted) {
                    setLoading(false)
                }
            }
        }

        void fetchInitialApplications()

        return () => {
            isMounted = false
        }
    }, [])

  async function handleReview(
    applicationId: string,
    decision: 'approve' | 'reject',
  ) {
    const action = decision === 'approve'
      ? 'approve_onboarding_application'
      : 'reject_onboarding_application'

    const confirmed = window.confirm(
      `Are you sure you want to ${decision} this application?`,
    )

    if (!confirmed) return

    setProcessingId(applicationId)
    setError('')
    setSuccess('')

    try {
      const { error: reviewError } = await supabase.rpc(action, {
        p_application_id: applicationId,
      })

      if (reviewError) {
        throw new Error(reviewError.message)
      }

      setSuccess(
        `Application ${decision === 'approve' ? 'approved' : 'rejected'} successfully.`,
      )

      await loadApplications()
    } catch (reviewError) {
      setError(
        reviewError instanceof Error
          ? reviewError.message
          : 'Unable to process this application.',
      )
    } finally {
      setProcessingId(null)
    }
  }

  const pendingCount = applications.filter(
    (application) => application.status === 'pending',
  ).length

  return (
    <div className="app-container">
      <header className="app-header">
        <div>
          <h1>Yumingo Admin</h1>
          <p>Onboarding and application management</p>
        </div>

        <button type="button" onClick={() => void onLogout()}>
          Sign Out
        </button>
      </header>

      <main className="dashboard-content">
        <section className="dashboard-heading">
          <div>
            <h2>Onboarding Applications</h2>
            <p>Review restaurant-owner and delivery-rider applications.</p>
          </div>

          <button
            type="button"
            onClick={() => void loadApplications(true)}
            disabled={loading}
          >
            {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </section>

        <section className="summary-grid">
          <div className="summary-card">
            <h3>Pending Applications</h3>
            <p>{pendingCount}</p>
          </div>

          <div className="summary-card">
            <h3>Total Applications</h3>
            <p>{applications.length}</p>
          </div>
        </section>

        {error && (
          <p className="error-message" role="alert">
            {error}
          </p>
        )}

        {success && (
          <p role="status">
            {success}
          </p>
        )}

        <section className="orders-section">
          <h2>Applications</h2>

          {loading ? (
            <p>Loading applications...</p>
          ) : applications.length === 0 ? (
            <div className="empty-state">
              <h3>No applications found</h3>
              <p>New onboarding applications will appear here.</p>
            </div>
          ) : (
            <div className="orders-list">
              {applications.map((application) => (
                <article className="login-card" key={application.id}>
                  <div className="dashboard-heading">
                    <div>
                      <h3>
                        {application.application_type === 'restaurant'
                          ? 'Restaurant Owner Application'
                          : 'Delivery Rider Application'}
                      </h3>

                      <p>
                        Submitted:{' '}
                        {new Date(application.created_at).toLocaleString()}
                      </p>
                    </div>

                    <strong>
                      {application.status.toUpperCase()}
                    </strong>
                  </div>

                  <p>
                    <strong>Applicant ID:</strong> {application.user_id}
                  </p>

                  {application.application_type === 'restaurant' ? (
                    <>
                      <p>
                        <strong>Restaurant:</strong>{' '}
                        {application.restaurant_name}
                      </p>
                      <p>
                        <strong>Address:</strong>{' '}
                        {application.restaurant_address}
                      </p>
                    </>
                  ) : (
                    <p>
                      <strong>Vehicle type:</strong>{' '}
                      {application.vehicle_type}
                    </p>
                  )}

                  {application.reviewed_at && (
                    <p>
                      <strong>Reviewed:</strong>{' '}
                      {new Date(application.reviewed_at).toLocaleString()}
                    </p>
                  )}

                  {application.status === 'pending' && (
                    <div>
                      <button
                        type="button"
                        onClick={() =>
                          void handleReview(application.id, 'approve')
                        }
                        disabled={processingId !== null}
                      >
                        {processingId === application.id
                          ? 'Processing...'
                          : 'Approve'}
                      </button>

                      <button
                        type="button"
                        onClick={() =>
                          void handleReview(application.id, 'reject')
                        }
                        disabled={processingId !== null}
                      >
                        Reject
                      </button>
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="app-footer">
        Yumingo Administration
      </footer>
    </div>
  )
}

export default AdminDashboard
