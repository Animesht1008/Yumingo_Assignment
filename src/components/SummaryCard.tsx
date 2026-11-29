
type SummaryCardVariant =
  | 'default'
  | 'pending'
  | 'preparing'
  | 'ready'

interface SummaryCardProps {
  title: string
  value: number
  description: string
  variant?: SummaryCardVariant
}

const variantConfig: Record<
  SummaryCardVariant,
  {
    className: string
    indicator: string
  }
> = {
  default: {
    className: 'summary-default',
    indicator: '●',
  },
  pending: {
    className: 'summary-pending',
    indicator: '●',
  },
  preparing: {
    className: 'summary-preparing',
    indicator: '●',
  },
  ready: {
    className: 'summary-ready',
    indicator: '●',
  },
}

function SummaryCard({
  title,
  value,
  description,
  variant = 'default',
}: SummaryCardProps) {
  const config = variantConfig[variant]

  return (
    <article
      className={`summary-card restaurant-summary-card ${config.className}`}
    >
      <div className="restaurant-summary-top">
        <span className="summary-label">{title}</span>

        <span
          className="restaurant-summary-indicator"
          aria-hidden="true"
        >
          {config.indicator}
        </span>
      </div>

      <h3 className="restaurant-summary-value">{value}</h3>

      <p className="restaurant-summary-description">
        {description}
      </p>
    </article>
  )
}

export default SummaryCard
