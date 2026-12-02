# Yumingo — System Architecture

## 1. Project Overview

Yumingo is a role-based food ordering and delivery application built with React 19, TypeScript, Vite, and Supabase.

The application connects four types of users through a shared food ordering and delivery workflow:

- **Customer:** Discovers approved restaurants, browses menus, places orders, and views order status.
- **Restaurant Owner:** Manages restaurant availability and menu items, receives incoming orders, and progresses orders through preparation.
- **Delivery Rider:** Manages availability, views eligible pickup requests, accepts deliveries, and updates delivery progress.
- **Administrator:** Reviews and processes restaurant and rider onboarding applications.

Supabase provides authentication, PostgreSQL data storage, Row Level Security (RLS), and database functions for critical business operations.

The frontend currently uses explicit data fetching and manual refresh mechanisms. Supabase Realtime is not currently integrated into the frontend's order-update workflow.

The production frontend is deployed on Vercel and uses Supabase as its backend platform.

**Production:** https://yumingo-assignment.vercel.app/

**Repository:** https://github.com/Animesht1008/Yumingo_Assignment

## 2. Technology Stack

| Layer | Technology |
|---|---|
| Frontend | React 19, TypeScript |
| Build tooling | Vite |
| Styling | CSS |
| Backend services | Supabase |
| Database | PostgreSQL |
| Authentication | Supabase Auth |
| Authorization | PostgreSQL RLS policies and database functions |
| Database operations | Supabase JavaScript client, PostgreSQL RPCs |
| Version control | Git and GitHub |
| Frontend deployment | Vercel |

## 3. High-Level Architecture

The frontend communicates with Supabase through the Supabase JavaScript client.

```text
                       React Application
                              |
                        Supabase Auth
                              |
                       Session Management
                              |
                        Role Verification
                              |
         +---------------------+---------------------+
         |          |          |          |          |
      Customer  Restaurant   Rider      Admin
     Dashboard   Dashboard  Dashboard  Dashboard
         |          |          |          |
         +----------+----------+----------+
                              |
                        Supabase Client
                              |
                        Supabase Platform
                              |
                  +------------+------------+
                  |                         |
              Supabase Auth             PostgreSQL
                                           |
                                      RLS Policies
                                           |
                                       RPC Functions
                                           |
                                   Business Transactions
```

The frontend handles presentation, user interaction, authentication state, and data fetching.

Sensitive business operations, including order creation, rider assignment, and delivery-status validation, are enforced at the database layer.

Dashboard data is retrieved through explicit Supabase queries. Relevant operations trigger additional queries to retrieve updated database state, and users can manually refresh dashboard information.

## 4. Frontend Architecture

The main application entry point is `src/App.tsx`.

The application is organized into role-specific components, reusable UI components, authentication components, and custom React hooks.

### Main application components

| File | Responsibility |
|---|---|
| `src/App.tsx` | Application orchestration, authentication integration, role-based dashboard selection |
| `src/components/CustomerDashboard.tsx` | Restaurant discovery, menu browsing, cart, order placement, order history, onboarding modal |
| `src/components/restaurant/RestaurantDashboard.tsx` | Restaurant owner dashboard and order management |
| `src/components/RiderDashboard.tsx` | Rider availability, available deliveries, order acceptance, delivery progression |
| `src/components/AdminDashboard.tsx` | Restaurant and rider onboarding application review |
| `src/components/auth/AuthScreen.tsx` | Login, signup, email confirmation, forgot-password, and password-reset interfaces |
| `src/components/AppHeader.tsx` | Restaurant dashboard header and availability controls |
| `src/components/OrderCard.tsx` | Reusable order presentation and status actions |
| `src/components/SummaryCard.tsx` | Dashboard summary presentation |
| `src/components/RestaurantMenuManager.tsx` | Restaurant menu CRUD and item availability management |
| `src/components/AppStatusScreen.tsx` | Application loading and status presentation |
| `src/lib/supabase.ts` | Supabase client configuration |
| `src/types/order.ts` | Application order types |
| `src/types/databaseOrder.ts` | Database order types |

### Custom React hooks

The application separates important state and data-fetching responsibilities into custom hooks.

| Hook | Responsibility |
|---|---|
| `src/hooks/useAuth.ts` | Authentication state and session management |
| `src/hooks/useUserAccess.ts` | User role and role-specific access verification |
| `src/hooks/useRestaurantOrders.ts` | Restaurant order retrieval and refresh operations |
| `src/hooks/useRestaurantAvailability.ts` | Restaurant availability state and updates |

This separation keeps dashboard components more focused and makes authentication and data-management logic easier to maintain.

### Authentication and role resolution

1. The application retrieves the current Supabase Auth session.
2. It listens for authentication-state changes.
3. After authentication, it retrieves the user's profile and application role.
4. It verifies role-specific access:
   - Riders must have a corresponding rider record.
   - Restaurant owners must own a restaurant.
   - Customers are routed to the customer dashboard.
   - Administrators must have the appropriate administrator role.
5. Users without valid access are prevented from entering the corresponding dashboard.

The frontend role checks provide application navigation and user experience control. Database RLS policies and function-level authorization provide the actual data-access security.

## 5. Database Design

The application uses PostgreSQL tables to represent users, restaurants, menus, orders, customer delivery addresses, onboarding applications, administrative authorization, and delivery assignments.

### Main tables

| Table | Purpose |
|---|---|
| `profiles` | Application user profiles and role information |
| `restaurants` | Restaurant details, ownership, and availability |
| `riders` | Rider-specific information and availability |
| `menu_items` | Restaurant menu items, prices, and availability |
| `orders` | Main order records and lifecycle status |
| `order_items` | Individual items belonging to an order |
| `order_assignments` | Rider-to-order assignment records and idempotency information |
| `order_delivery_details` | Delivery information, address snapshots, and saved-address references |
| `customer_addresses` | Saved delivery addresses belonging to customers |
| `onboarding_applications` | Restaurant and rider onboarding submissions and review status |
| `admin_users` | Administrative authorization records |

### Main relationships

- A profile can own a restaurant.
- A restaurant has multiple menu items.
- A customer can create multiple orders.
- Each order belongs to a restaurant and a customer.
- An order contains multiple order items.
- An order can be assigned to a rider.
- Order assignment records preserve assignment and completion information.
- A customer can save multiple delivery addresses.
- Each saved delivery address belongs to its customer.
- An order can reference a saved delivery address, while `order_delivery_details` preserves the delivery address information associated with that order.
- Users can submit onboarding applications for restaurant or rider access.
- Administrative authorization is maintained separately through `admin_users` records.

Prices are represented in integer cents/paise rather than floating-point values. This avoids floating-point precision problems in monetary calculations.

## 6. Order Lifecycle

The main order lifecycle is:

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

The restaurant owner progresses an order through acceptance, preparation, and ready-for-pickup.

The rider accepts an eligible order and progresses it through pickup and delivery completion.

The database validates permitted status transitions through PostgreSQL triggers and database functions.

The rider assignment operation also updates the order's rider information as part of the database transaction.

## 7. Customer Workflow

1. The customer authenticates through Supabase Auth.
2. The customer dashboard loads approved restaurants.
3. Restaurant availability is displayed separately from restaurant approval status.
4. The customer selects a restaurant.
5. Available menu items are retrieved.
6. Items are added to a client-side cart.
7. The customer manages or selects a saved delivery address.
8. The customer submits the order with the selected delivery address.
9. The frontend calls the `place_order` PostgreSQL RPC with the restaurant, cart items, idempotency key, and selected address ID.
10. The database validates the authenticated customer, restaurant, menu items, quantities, and prices.
11. The database calculates the authoritative total and creates the order, order items, and associated delivery address details.
12. The customer can view order history and order status.

**Important pricing rule:** The cart total shown in the frontend is an estimate for display. The database calculates the authoritative order total. The client does not decide the final amount stored in the order.

### Restaurant discovery and availability

Restaurant approval and restaurant availability are separate concepts.

- Approved restaurants can appear in customer discovery.
- Restaurant owners can manage their restaurant's availability.
- Availability controls whether the restaurant can accept new orders.
- Menu-item availability is managed separately by the restaurant owner.

### Saved delivery addresses

Customers can maintain saved delivery addresses and select an address during checkout.

The selected address is passed to the `place_order` database function. Delivery information associated with the created order is preserved in `order_delivery_details`, so the order retains its delivery address information independently of subsequent changes to a saved address.

## 8. Restaurant Owner Workflow

1. The restaurant owner authenticates.
2. The application verifies restaurant ownership.
3. The dashboard retrieves orders belonging to that restaurant.
4. The owner manages restaurant availability.
5. The owner can create, edit, enable, and disable menu items.
6. The owner progresses orders through:
   - Accept Order
   - Start Preparing
   - Mark Ready for Pickup
7. Updates are submitted to PostgreSQL.
8. Database policies and order-status validation enforce access and valid transitions.

Restaurant owners cannot use the dashboard to update orders or menu items belonging to another restaurant.

## 9. Rider Workflow

1. The rider authenticates.
2. The dashboard retrieves:
   - Available orders with `ready_for_pickup` status and no assigned rider.
   - Active orders assigned to the authenticated rider.
3. The rider manages online/offline availability.
4. The rider accepts an available order.
5. The frontend invokes `accept_order`.
6. The database validates rider authorization and atomically claims the order.
7. The rider progresses the delivery using `update_delivery_status`.
8. The database validates the rider's assignment and permitted status transition.
9. When delivery is completed, the assignment is marked completed.

### Atomic assignment and idempotency

Order acceptance is implemented as a database transaction rather than a client-side read-then-update sequence.

The `accept_order` function:

- Validates the authenticated rider.
- Uses a transaction-level advisory lock for the rider and idempotency key.
- Checks whether the same request was already processed.
- Prevents reuse of an idempotency key for a different order.
- Claims the order only when it is still available.
- Creates the corresponding assignment record.

Unique indexes provide additional protection against duplicate active assignments and duplicate rider/idempotency-key combinations.

### Rider acceptance idempotency-key handling

The rider dashboard generates an idempotency key for an order acceptance attempt and stores it in a React `useRef`, indexed by order ID.

- The same key is reused across automatic retry attempts.
- Manual retries reuse the existing key while the dashboard component remains mounted.
- The key is removed after successful acceptance.
- The key is held in component memory and does not survive a page reload or component remount.

This allows retries during the current component session to reuse the original request identity.

**Known limitation:** If the page reloads or the component remounts before the outcome is recovered, the in-memory rider acceptance key can be lost. Retry recovery across reloads is therefore not guaranteed.

### Customer checkout idempotency-key handling

Customer checkout uses a separate idempotency mechanism.

- The frontend generates a UUID for the checkout attempt.
- The key is stored in `sessionStorage`.
- Its storage key is scoped to the customer, restaurant, canonical cart items, and selected delivery address.
- The same checkout attempt can reuse its key after a reload within the same browser tab session.
- The key is removed after successful order creation.
- The key is not permanent and does not survive the end of the browser tab session.

Customer checkout and rider acceptance therefore use different key-storage and recovery mechanisms.

## 10. Administrator Workflow

The administrator dashboard provides an interface for reviewing onboarding applications submitted by prospective restaurant owners and riders.

1. The administrator authenticates.
2. The application verifies administrator access.
3. The dashboard retrieves onboarding applications.
4. Applications are displayed with their type, submitted details, and review status.
5. The administrator can review the submitted application details.
6. Approval and rejection actions are available in the interface.

The onboarding approval and rejection functions, together with the relevant database-backed role protections, have been reviewed as part of the database security audit. This verification does not imply exhaustive end-to-end testing of every administrative scenario.

## 11. Authentication and Onboarding

Supabase Auth manages user registration, login, sessions, and password recovery.

The authentication interface supports:

- Email and password registration.
- Login and logout.
- Email confirmation.
- Forgot-password requests.
- Password-reset completion.

The customer interface also provides an onboarding application flow for users who want to join Yumingo as a restaurant owner or rider.

Onboarding submissions are stored in `onboarding_applications` and reviewed through the administrator dashboard.

The onboarding application status is separate from the user's authentication session. Approval and role-specific access are handled through the application's database-backed access model.

## 12. Database Security

Security is enforced primarily at the database layer.

### Row Level Security

RLS is enabled on the application tables.

Policies restrict access according to the authenticated user and their role.

Examples:

- Customers can create and view their own orders.
- Restaurant owners can access and update orders belonging to their restaurants.
- Restaurant owners can manage menu items belonging to their restaurants.
- Riders can view eligible pickup orders and their own active deliveries.
- Administrators can review and process onboarding applications.
- Order assignment and delivery information is restricted to relevant participants.
- Customers can access their own saved delivery addresses.

### Role escalation protection

Database protections prevent authenticated users from changing their own application role through ordinary profile updates.

Profile update privileges are restricted to permitted profile fields.

### Privileged database functions

Important PostgreSQL functions include:

- `place_order`
- `accept_order`
- `update_delivery_status`
- `get_my_role`
- `owns_restaurant`
- `approve_onboarding_application`
- `reject_onboarding_application`

Sensitive transaction functions use controlled execution privileges and should validate the authenticated user and their authorization before performing operations.

### Frontend credentials

The frontend uses the Supabase project URL and publishable key.

A service-role key must never be exposed in browser code or frontend environment variables.

## 13. Error Handling and Reliability

The frontend provides loading, success, and error states for important operations.

The rider acceptance workflow includes:

- A 10-second request timeout.
- Detection of transient network and server errors.
- A maximum of two total acceptance attempts.
- Backoff between retry attempts.
- Reuse of the same idempotency key during automatic retries.
- A recovery message when the outcome of a request is uncertain.

The retry backoff uses an exponential delay based on the attempt number.

The timeout and retry limits are implemented in `src/components/RiderDashboard.tsx` through `REQUEST_TIMEOUT_MS` and `MAX_ACCEPT_ATTEMPTS`.

After uncertain delivery-status updates, the dashboard reloads database state to avoid relying solely on the response received by the client.

## 14. Data Fetching and Refresh Behaviour

The current application uses explicit Supabase queries to retrieve dashboard data.

It does not currently implement PostgreSQL change subscriptions or Supabase Broadcast subscriptions for order updates.

### Customer dashboard

- Loads approved restaurants and customer order history when the dashboard initializes.
- Loads menu items when the selected restaurant changes.
- Reloads order history after successfully placing an order.
- Provides a manual Refresh Orders action.

### Restaurant dashboard

- Loads restaurant orders after restaurant ownership is verified.
- Reloads orders after a successful status update.
- Provides a manual Refresh action.

### Rider dashboard

- Loads available and assigned orders when the dashboard initializes.
- Reloads orders after acceptance, pickup, delivery completion, or uncertain operation outcomes.
- Provides a manual Refresh action.

### Administrator dashboard

- Loads onboarding applications when the dashboard initializes.
- Refreshes application data after a successful approval or rejection.

**Future enhancement:** Integrate Supabase Realtime subscriptions for relevant order and assignment changes. This would allow dashboards to receive database updates without requiring manual refreshes or additional queries.

Until that integration is implemented and tested, the application should be described as using query-based data fetching and manual refresh rather than live database subscriptions.

## 15. Database Schema Management

Database schema definitions and migration files are maintained in the `supabase/` directory.

```text
supabase/
├── migrations/
├── schema.sql
└── config.toml
```

- `schema.sql` contains an exported database schema.
- `migrations/` contains versioned database changes.
- `config.toml` contains local Supabase configuration.

Schema changes should be maintained as migrations and applied in the correct order.

When initializing another environment, review migration ordering, ownership, grants, extensions, RLS policies, and Supabase-managed configuration.

Production database changes should be applied and verified separately from local development changes.

## 16. Deployment Architecture

The production deployment separates frontend hosting from backend services.

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Authentication | Supabase Auth |
| Database | Supabase PostgreSQL |
| Backend operations | PostgreSQL RPCs and RLS |
| Source control | GitHub |

The frontend is deployed at:

https://yumingo-assignment.vercel.app/

The production frontend requires the following environment variables:

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Production deployment uses the configured production Supabase project. Privileged service-role credentials must not be included in frontend environment variables.

## 17. Known Limitations and Future Improvements

### Known limitations

1. Customer checkout idempotency keys are stored in `sessionStorage`. They survive reloads within the same browser tab session but are not permanent.
2. Rider acceptance idempotency keys are stored in component memory using a React `useRef`. They do not survive a page reload or component remount.
3. Runtime network-failure recovery requires additional end-to-end verification.
4. Supabase Realtime subscriptions for order updates are not currently implemented in the frontend.
5. Formal load and stress testing has not been performed.
6. Automated end-to-end test coverage can be expanded.
7. Production monitoring and observability can be improved.

### Potential future improvements

- Persist rider acceptance idempotency keys across browser reloads.
- Integrate Supabase Realtime for order and assignment updates.
- Expand automated integration and end-to-end tests.
- Introduce load and stress testing.
- Improve production monitoring and observability.

## 18. Engineering Verification

The project has been tested through role-based workflows:

- Customer authentication, restaurant discovery, menu loading, cart operations, order placement, and order history.
- Restaurant ownership verification, availability management, menu management, and order-status progression.
- Rider authentication, availability, order acceptance, pickup, and delivery completion.
- Administrator onboarding application review and processing.
- Database safeguards for concurrent rider assignment, including transactional locking and active-assignment uniqueness constraints.
- Idempotent retry behavior.
- RLS and application-role regression checks.
- Responsive interface behavior across desktop and mobile devices.

The frontend has also passed the recorded ESLint and production build checks.

These checks demonstrate the tested workflows; they should not be represented as a full penetration test, exhaustive load test, or production-readiness certification.