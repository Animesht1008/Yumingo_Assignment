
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
    <header className="app-header restaurant-app-header">
      <div className="brand restaurant-brand">
        <div className="brand-icon restaurant-brand-icon">Y</div>

        <div className="restaurant-brand-copy">
          <h1>Yumingo</h1>
          <p>Restaurant Management</p>
        </div>
      </div>

      <div className="restaurant-info restaurant-header-info">
        <div className="restaurant-details">
          <strong>{restaurantName}</strong>
          <span>Restaurant Dashboard</span>
        </div>

        <div
          className={`online-status restaurant-online-status ${
            isOpen ? 'is-online' : 'is-offline'
          }`}
        >
          <span className="status-dot" />
          {isOpen ? 'Online' : 'Offline'}
        </div>

        <button
          type="button"
          className={`restaurant-availability-button ${
            isOpen ? 'go-offline-button' : 'go-online-button'
          }`}
          onClick={onToggleAvailability}
          disabled={isUpdatingAvailability}
        >
          {isUpdatingAvailability
            ? 'Updating...'
            : isOpen
              ? 'Go Offline'
              : 'Go Online'}
        </button>

        <button
          type="button"
          className="logout-button restaurant-logout-button"
          onClick={onLogout}
        >
          Sign Out
        </button>
      </div>
    </header>
  )
}

export default AppHeader
