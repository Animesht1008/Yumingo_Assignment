
interface AppHeaderProps {
  onLogout: () => void
  restaurantName: string
  isOpen: boolean
  onToggleAvailability: () => void
  isUpdatingAvailability: boolean
}

function AppHeader({
  onLogout,
  restaurantName,
  isOpen,
  onToggleAvailability,
  isUpdatingAvailability,
}: AppHeaderProps) {
  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-icon">Y</div>

        <div>
          <h1>Yumingo</h1>
          <p>Restaurant Management</p>
        </div>
      </div>

      <div className="restaurant-info">
        <div className="restaurant-details">
          <strong>{restaurantName}</strong>
          <span>Restaurant Dashboard</span>
        </div>

        <div className="online-status">
          <span
            className="status-dot"
            style={{
              backgroundColor: isOpen ? '#16A34A' : '#DC2626',
            }}
          />
          {isOpen ? 'Online' : 'Offline'}
        </div>

        <button
          type="button"
          onClick={onToggleAvailability}
          disabled={isUpdatingAvailability}
          style={{
            backgroundColor: isOpen ? '#DC2626' : '#14765B',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            padding: '10px 14px',
            fontSize: '13px',
            fontWeight: 600,
            cursor: isUpdatingAvailability ? 'not-allowed' : 'pointer',
            opacity: isUpdatingAvailability ? 0.6 : 1,
          }}
        >
          {isUpdatingAvailability
            ? 'Updating...'
            : isOpen
              ? 'Go Offline'
              : 'Go Online'}
        </button>

        <button
          type="button"
          className="logout-button"
          onClick={onLogout}
          style={{
            backgroundColor: '#14765B',
            color: '#FFFFFF',
            border: 'none',
            borderRadius: '8px',
            padding: '10px 18px',
            fontSize: '14px',
            fontWeight: 600,
            cursor: 'pointer',
            transition: 'background-color 0.2s ease',
          }}
        >
          Sign Out
        </button>
      </div>
    </header>
  )
}

export default AppHeader
