# Yumingo — Food Ordering & Delivery Platform

**Yumingo** is a role-based food ordering and delivery platform built with React, TypeScript, and Supabase. It connects customers, restaurant owners, delivery riders, and administrators through a shared order-management workflow.

The application combines a responsive user interface with PostgreSQL-backed business operations, Supabase Authentication, Row Level Security (RLS), and database functions for critical transactions.

**Live Application:** https://yumingo-assignment.vercel.app/
**Source Code:** https://github.com/Animesht1008/Yumingo_Assignment

## Features

### 1. Customer Application
- Browse approved restaurants.
- Explore restaurant menus, items, and prices.
- Add items to a shopping cart.
- Increase, decrease, and remove cart items.
- Create and manage saved delivery addresses.
- Select a saved delivery address during checkout.
- Place orders through a database-backed operation.
- Preserve delivery-address details with the order.
- View order history and order status.
- Submit an application to join Yumingo as a restaurant or rider.
- Use a responsive interface across desktop and mobile devices.

### 2. Restaurant Owner Dashboard
- View restaurant-specific orders.
- Monitor order summaries and incoming requests.
- Accept customer orders.
- Update preparation status.
- Mark orders ready for pickup.
- Manage menu items, including adding, editing, enabling, and disabling items.
- Control restaurant availability.

### 3. Delivery Rider Dashboard
- Manage online/offline availability.
- View available pickup requests.
- Accept delivery requests.
- View assigned deliveries.
- Mark orders as picked up.
- Mark deliveries as completed.
- Handle transient acceptance failures using timeouts, retries, and idempotency keys.

### 4. Admin Dashboard
- Review restaurant and rider onboarding applications.
- View application details and submission status.
- Approve or reject applications.
- Monitor pending and processed applications.

### 5. Authentication
- Email and password registration.
- Login and logout.
- Email confirmation flow.
- Forgot-password and password-reset flows.
- Role-based dashboard access.

## User Interface

Yumingo uses a responsive design system with:
- Warm, minimal backgrounds and an orange primary accent.
- Consistent cards, typography, spacing, and dashboard layouts.
- Responsive layouts for desktop and mobile screens.
- Role-specific dashboards and navigation.
- Clear loading, success, and error states.

The interface is organized around five main areas: Customer, Restaurant Owner, Admin, Rider, and Authentication.

## Technology Stack

| Category | Technology |
|---|---|
| Frontend | React 19 |
| Language | TypeScript |
| Build Tool | Vite |
| Styling | CSS |
| Backend Platform | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Authorization | Row Level Security (RLS) |
| Database Operations | Supabase JavaScript Client, PostgreSQL RPCs |
| Package Manager | npm |
| Version Control | Git and GitHub |
| Frontend Deployment | Vercel |

## Architecture

Yumingo follows a frontend-to-Supabase architecture.

```text
                  React Application
                         |
                   Supabase Auth
                         |
                   Session Handling
                         |
                   Role Verification
                         |
        +----------------+----------------+
        |                |                |
     Customer        Restaurant         Rider          Admin
     Dashboard        Dashboard       Dashboard      Dashboard
        |                |                |              |
        +----------------+----------------+--------------+
                         |
                   Supabase Client
                         |
                   Supabase Platform
                         |
               +---------+---------+
               |                   |
           Supabase Auth        PostgreSQL
                                   |
                               RLS Policies
                                   |
                               Database RPCs
                                   |
                            Business Operations
```

The frontend handles presentation, user interaction, authentication state, and data retrieval. Critical business operations are enforced at the database layer.

### Order Lifecycle

```text
placed
  |
  v
accepted
  |
  v
preparing
  |
  v
ready_for_pickup
  |
  v
assigned
  |
  v
picked_up
  |
  v
delivered
```

Database functions, constraints, and triggers enforce permitted transitions and protect order assignment operations.

## Database Design

The application uses PostgreSQL tables for its main entities.

| Table | Purpose |
|---|---|
| `profiles` | User profiles and application roles |
| `restaurants` | Restaurant information and ownership |
| `riders` | Rider-specific information |
| `menu_items` | Restaurant menu and pricing |
| `orders` | Customer orders and lifecycle status |
| `order_items` | Individual items in an order |
| `order_assignments` | Rider assignment and idempotency records |
| `order_delivery_details` | Delivery-related information and address snapshots |
| `customer_addresses` | Customers' saved delivery addresses |
| `onboarding_applications` | Restaurant and rider onboarding applications |
| `admin_users` | Administrative authorization records |

Prices are stored as integer cents/paise to avoid floating-point precision issues.

### Important Database Operations

- `place_order` — Validates order details and calculates the authoritative total on the database side.
- `accept_order` — Atomically assigns an available order to a rider.
- `update_delivery_status` — Validates delivery-status updates.
- `get_my_role` — Retrieves the authenticated user's application role.
- `owns_restaurant` — Supports restaurant ownership verification.

## Security and Reliability

### Row Level Security
- RLS is enabled on the application tables.
- Database policies restrict access according to authenticated users, roles, and order participation.
- Restaurant owners are restricted to their own restaurant's data.
- Riders can access eligible pickup requests and their own assigned deliveries.
- Customers can access their own orders.

### Role Protection
- Database-level protections prevent users from escalating their own application roles.
- Profile updates are restricted to permitted fields.
- Privileged database operations are restricted to authenticated users.

### Atomic Order Assignment

The `accept_order` function uses transactional processing, advisory locking, idempotency-key validation, and database constraints to prevent multiple riders from claiming the same available order.

### Secure Order Creation

The `place_order` function validates the authenticated customer, restaurant availability, menu items, and quantities. It calculates the authoritative total and creates the order and its associated items.

### Frontend Credentials

The frontend uses the Supabase project URL and publishable key. A Supabase service-role key must never be exposed in frontend code or browser environment variables.

## Project Structure

```text
Yumingo_Assignment/
│
├── database/
│   └── accept_order_backup.sql
│
├── docs/
│   ├── ARCHITECTURE.md
│   ├── TESTING.md
│   └── DEPLOYMENT.md
│
├── public/
│
├── src/
│   ├── assets/
│   │   ├── hero.png
│   │   ├── react.svg
│   │   └── vite.svg
│   │
│   ├── components/
│   │   ├── auth/
│   │   │   └── AuthScreen.tsx
│   │   ├── restaurant/
│   │   │   └── RestaurantDashboard.tsx
│   │   ├── AdminDashboard.tsx
│   │   ├── AppHeader.tsx
│   │   ├── AppStatusScreen.tsx
│   │   ├── CustomerDashboard.tsx
│   │   ├── OrderCard.tsx
│   │   ├── RestaurantMenuManager.tsx
│   │   ├── RiderDashboard.tsx
│   │   └── SummaryCard.tsx
│   │
│   ├── hooks/
│   │   ├── useAuth.ts
│   │   ├── useUserAccess.ts
│   │   ├── useRestaurantOrders.ts
│   │   └── useRestaurantAvailability.ts
│   │
│   ├── lib/
│   │   └── supabase.ts
│   │
│   ├── types/
│   │   ├── databaseOrder.ts
│   │   └── order.ts
│   │
│   ├── App.css
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
│
├── supabase/
│   ├── migrations/
│   ├── schema.sql
│   └── config.toml
│
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
└── vite.config.ts
```

## Getting Started

### Prerequisites
- Node.js 20 or later.
- npm.
- Git.
- A configured Supabase project.

For local database development:
- Docker Desktop.
- Supabase CLI.

### 1. Clone the repository

```bash
git clone https://github.com/Animesht1008/Yumingo_Assignment.git
cd Yumingo_Assignment
```

### 2. Install dependencies

```bash
npm install
```

### 3. Configure environment variables

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Replace the placeholders with your Supabase project credentials.

Never commit `.env` or expose a service-role key in frontend code.

### 4. Configure Supabase

Ensure the Supabase project has the required:
- Application tables and relationships.
- Database functions and triggers.
- RLS policies and indexes.
- Authentication configuration.

For local database development:

```bash
npx supabase start
npx supabase db reset
```

**Warning:** `supabase db reset` recreates the local database and removes its existing local data. Do not use it against a hosted production project.

### 5. Start the development server

```bash
npm run dev
```

Vite will display the local development URL, usually:

```text
http://localhost:5173
```

## Available Scripts

| Command | Description |
|---|---|
| `npm run dev` | Start the development server |
| `npm run lint` | Run ESLint |
| `npm run build` | Run TypeScript checks and build the production application |
| `npm run preview` | Preview the production build locally |

## Testing and Verification

Verified areas include:
- Customer, restaurant-owner, rider, and admin workflows.
- Authentication, registration, and password reset.
- Restaurant discovery and menu management.
- Customer cart and order placement.
- Restaurant order-status progression.
- Rider order acceptance and delivery completion.
- Database safeguards for concurrent rider assignment, including transactional locking and active-assignment uniqueness constraints.
- Idempotent order-acceptance retries.
- RLS and database privilege checks.
- Responsive UI behavior across desktop and mobile.
- ESLint and production build.

Run frontend checks:

```bash
npm run lint
npm run build
```

For detailed scenarios and verification results, see [docs/TESTING.md](./docs/TESTING.md).

## Deployment

The production application uses:
- **Frontend:** Vercel
- **Backend and Database:** Supabase
- **Source Control:** GitHub

The production application is deployed at:

https://yumingo-assignment.vercel.app/

For environment configuration and deployment instructions, see [docs/DEPLOYMENT.md](./docs/DEPLOYMENT.md).

## Known Limitations

- Customer checkout idempotency keys are stored in `sessionStorage`, scoped to the customer, restaurant, cart items, and selected delivery address. They are reused for retries of the same checkout attempt and removed after successful order creation. They survive a page reload within the same browser tab session, but are not intended as permanent storage.
- Rider acceptance idempotency keys are held in component memory using a React ref. They are reused across automatic retries and subsequent manual retries while the component remains mounted, then removed after successful acceptance. They do not survive a page reload or component remount.
- Runtime verification of actual network-interruption recovery remains inconclusive.
- PostgreSQL Realtime subscriptions are not currently integrated into the frontend order-update workflow.
- Formal load and stress testing has not been performed.
- Automated end-to-end test coverage can be expanded.

These limitations distinguish verified functionality from possible future improvements.

## Future Improvements

- Persist rider acceptance idempotency keys across browser reloads.
- Integrate Supabase Realtime for order updates.
- Expand automated integration and end-to-end testing.
- Introduce load and stress testing.
- Improve production monitoring and observability.

## Documentation

| Document | Description |
|---|---|
| [Architecture](./docs/ARCHITECTURE.md) | System architecture, components, database design, workflows, and security |
| [Testing](./docs/TESTING.md) | Functional, concurrency, idempotency, security, and build verification |
| [Deployment](./docs/DEPLOYMENT.md) | Supabase configuration and Vercel deployment instructions |

## License

This project was developed as a software engineering assignment. Add an explicit license if the repository is intended for public reuse.