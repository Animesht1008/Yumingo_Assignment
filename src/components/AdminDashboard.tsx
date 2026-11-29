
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
    const action =
      decision === 'approve'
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

  const approvedCount = applications.filter(
    (application) => application.status === 'approved',
  ).length

  const rejectedCount = applications.filter(
    (application) => application.status === 'rejected',
  ).length

  return (
    <div className="app-container admin-dashboard">
      <header className="admin-header">
        <div className="admin-brand">
          <div className="admin-brand-icon">Y</div>

          <div>
            <h1>Yumingo</h1>
            <p>Administration Portal</p>
          </div>
        </div>

        <div className="admin-header-right">
          <div className="admin-header-label">
            <strong>Admin Workspace</strong>
            <span>Onboarding Management</span>
          </div>

          <button
            type="button"
            className="admin-logout-button"
            onClick={() => void onLogout()}
          >
            Sign Out
          </button>
        </div>
      </header>

      <main className="admin-main">
        <section className="admin-page-heading">
          <div>
            <span className="admin-eyebrow">ADMINISTRATION</span>
            <h2>Onboarding Applications</h2>
            <p>
              Review restaurant-owner and delivery-rider applications
              and manage platform onboarding.
            </p>
          </div>

          <button
            type="button"
            className="admin-refresh-button"
            onClick={() => void loadApplications(true)}
            disabled={loading}
          >
            <span className="admin-refresh-icon">↻</span>
            {loading ? 'Refreshing...' : 'Refresh Applications'}
          </button>
        </section>

        <section className="admin-overview">
          <div className="admin-section-heading">
            <div>
              <h3>Application Overview</h3>
              <p>A snapshot of your platform onboarding activity.</p>
            </div>

            <span className="admin-live-indicator">
              <span />
              Live overview
            </span>
          </div>

          <div className="admin-summary-grid">
            <article className="admin-summary-card admin-pending-card">
              <span className="admin-summary-label">
                Pending Applications
              </span>
              <strong>{pendingCount}</strong>
              <p>Awaiting your review</p>
            </article>

            <article className="admin-summary-card admin-approved-card">
              <span className="admin-summary-label">
                Approved Applications
              </span>
              <strong>{approvedCount}</strong>
              <p>Successfully approved</p>
            </article>

            <article className="admin-summary-card admin-rejected-card">
              <span className="admin-summary-label">
                Rejected Applications
              </span>
              <strong>{rejectedCount}</strong>
              <p>Applications not approved</p>
            </article>

            <article className="admin-summary-card admin-total-card">
              <span className="admin-summary-label">
                Total Applications
              </span>
              <strong>{applications.length}</strong>
              <p>All submitted applications</p>
            </article>
          </div>
        </section>

        {error && (
          <div className="admin-alert admin-alert-error" role="alert">
            <strong>Something went wrong</strong>
            <p>{error}</p>
          </div>
        )}

        {success && (
          <div className="admin-alert admin-alert-success" role="status">
            <strong>Action completed</strong>
            <p>{success}</p>
          </div>
        )}

        <section className="admin-applications-section">
          <div className="admin-applications-heading">
            <div>
              <span className="admin-eyebrow">REVIEW CENTER</span>
              <h3>All Applications</h3>
              <p>
                Review applicant information and take the appropriate action.
              </p>
            </div>

            <span className="admin-application-count">
              {applications.length} Applications
            </span>
          </div>

          {loading ? (
            <div className="admin-empty-state">
              <div className="admin-loading-spinner" />
              <h3>Loading applications</h3>
              <p>Please wait while we retrieve the latest submissions.</p>
            </div>
          ) : applications.length === 0 ? (
            <div className="admin-empty-state">
              <div className="admin-empty-icon">▤</div>
              <h3>No applications found</h3>
              <p>
                New restaurant-owner and delivery-rider applications
                will appear here.
              </p>
              <button
                type="button"
                className="admin-empty-refresh"
                onClick={() => void loadApplications(true)}
              >
                Refresh Applications
              </button>
            </div>
          ) : (
            <div className="admin-applications-list">
              {applications.map((application) => (
                <article
                  className="admin-application-card"
                  key={application.id}
                >
                  <div className="admin-application-top">
                    <div className="admin-application-title">
                      <span
                        className={`admin-application-type ${
                          application.application_type
                        }`}
                      >
                        {application.application_type === 'restaurant'
                          ? 'Restaurant'
                          : 'Delivery Rider'}
                      </span>

                      <h4>
                        {application.application_type === 'restaurant'
                          ? 'Restaurant Owner Application'
                          : 'Delivery Rider Application'}
                      </h4>

                      <p>
                        Submitted{' '}
                        {new Date(application.created_at).toLocaleString()}
                      </p>
                    </div>

                    <span
                      className={`admin-status-badge ${application.status}`}
                    >
                      <span />
                      {application.status.toUpperCase()}
                    </span>
                  </div>

                  <div className="admin-application-details">
                    <div className="admin-detail-item admin-applicant-id">
                      <span>Applicant ID</span>
                      <strong>{application.user_id}</strong>
                    </div>

                    {application.application_type === 'restaurant' ? (
                      <>
                        <div className="admin-detail-item">
                          <span>Restaurant Name</span>
                          <strong>
                            {application.restaurant_name || 'Not provided'}
                          </strong>
                        </div>

                        <div className="admin-detail-item">
                          <span>Restaurant Address</span>
                          <strong>
                            {application.restaurant_address || 'Not provided'}
                          </strong>
                        </div>
                      </>
                    ) : (
                      <div className="admin-detail-item">
                        <span>Vehicle Type</span>
                        <strong>
                          {application.vehicle_type || 'Not provided'}
                        </strong>
                      </div>
                    )}

                    {application.reviewed_at && (
                      <div className="admin-detail-item">
                        <span>Reviewed On</span>
                        <strong>
                          {new Date(
                            application.reviewed_at,
                          ).toLocaleString()}
                        </strong>
                      </div>
                    )}
                  </div>

                  {application.status === 'pending' && (
                    <div className="admin-application-actions">
                      <button
                        type="button"
                        className="admin-approve-button"
                        onClick={() =>
                          void handleReview(application.id, 'approve')
                        }
                        disabled={processingId !== null}
                      >
                        {processingId === application.id
                          ? 'Processing...'
                          : '✓ Approve Application'}
                      </button>

                      <button
                        type="button"
                        className="admin-reject-button"
                        onClick={() =>
                          void handleReview(application.id, 'reject')
                        }
                        disabled={processingId !== null}
                      >
                        Reject Application
                      </button>
                    </div>
                  )}

                  {application.status !== 'pending' && (
                    <div className="admin-reviewed-note">
                      This application has been {application.status}.
                    </div>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="admin-footer">
        <span>Yumingo</span>
        <span>Administration Portal</span>
      </footer>
    </div>
  )
}

export default AdminDashboard
