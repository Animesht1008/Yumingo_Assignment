# Yumingo — Deployment Guide

## 1. Overview

Yumingo uses a separately hosted frontend and backend architecture.

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend services | Supabase |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Realtime | Supabase Realtime publication configured; frontend subscriptions not implemented |
| Frontend framework | React 19 + TypeScript + Vite |

The frontend communicates directly with Supabase through the Supabase JavaScript client.

### Production deployment

**Production URL:** https://yumingo-assignment.vercel.app/

**GitHub repository:** https://github.com/Animesht1008/Yumingo_Assignment

The production frontend is hosted on Vercel and uses a hosted Supabase project for authentication, database access, and backend operations.

## 2. Prerequisites

Before deploying a new instance of Yumingo, ensure that you have:

- The Yumingo source code.
- A Supabase project with the required database schema and functions.
- Configured RLS policies, triggers, indexes, and database permissions.
- A GitHub repository containing the application.
- A Vercel account connected to GitHub.
- Node.js and npm installed locally.

Database setup and frontend deployment are separate processes. Deploying the frontend does not automatically create or update the Supabase database schema.

## 3. Supabase Configuration

### 3.1 Project credentials

Open the Supabase project dashboard.

Navigate to:

**Project Settings → API**

Retrieve:

- Project URL.
- Publishable API key.

These values are required by the frontend.

### 3.2 Database readiness

Before deploying the frontend, verify that the target Supabase project contains the required application objects, including:

- Application tables and relationships.
- Foreign keys, constraints, and indexes.
- PostgreSQL functions:
  - `place_order`
  - `accept_order`
  - `update_delivery_status`
  - `get_my_role`
  - `owns_restaurant`
- RLS policies.
- Order-status validation triggers.
- Assignment uniqueness constraints.
- Required function execution grants and table permissions.
- Customer delivery-address functionality.
- Onboarding and administrator authorization objects.

The exact database requirements should be checked against the repository's migrations and application code.

**Important:** The existence of a Supabase Realtime publication does not mean frontend Realtime subscriptions are active. The current dashboards use data fetching, manual refresh, and additional fetches after successful operations.

### 3.3 Authentication

Verify that:

- Email/password authentication is enabled.
- Test accounts can authenticate.
- User profiles have the correct application roles.
- Rider accounts have corresponding rider records.
- Restaurant owners have corresponding restaurant ownership records.
- Authentication redirect URLs and the site URL are configured for the intended deployment domain.

For production, configure the appropriate authentication redirect URLs and site URL in Supabase.

## 4. Environment Variables

The frontend requires two environment variables.

| Variable | Description |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable API key |

### Local development

Create a `.env` file in the project root:

```env
VITE_SUPABASE_URL=YOUR_SUPABASE_PROJECT_URL
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_SUPABASE_PUBLISHABLE_KEY
```

Replace the placeholder values with the credentials for your Supabase project.

### Production environment

In Vercel:

1. Open the deployed project.
2. Navigate to **Settings → Environment Variables**.
3. Add `VITE_SUPABASE_URL`.
4. Add `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Select the appropriate deployment environments.
6. Save the variables.
7. Redeploy so the build uses the updated configuration.

**Security requirement:** Never add a Supabase service-role key to frontend environment variables or browser code. The frontend must use the publishable key, with database access controlled by RLS and appropriately secured database functions.

Ensure that `.env` and other local environment files are included in `.gitignore`. Do not commit actual credentials.

## 5. Local Production Build

Before deployment, execute:

```powershell
npm install
npm run lint
npm run build
```

Expected results:

- Dependencies install successfully.
- ESLint reports no errors.
- TypeScript compilation succeeds.
- Vite generates the production bundle in `dist/`.

The latest verified production build completed successfully with:

```text
vite v8.3.8 building client environment for production...
✓ 74 modules transformed.
✓ built successfully
```

The latest lint verification also completed without errors or warnings.

To preview the production build locally:

```powershell
npm run preview
```

## 6. GitHub Repository

The project source code is maintained in GitHub.

**Repository:** https://github.com/Animesht1008/Yumingo_Assignment

**Production branch:** `main`

Example commands for future updates:

```powershell
git add .
git commit -m "Describe your changes"
git push origin main
```

Before pushing, verify that:

- `.env` and local environment files are not tracked.
- No service-role credentials are committed.
- Documentation is included.
- Temporary test-only frontend code has been removed.
- Linting and production builds pass.
- The changes being committed have been reviewed.

## 7. Vercel Deployment

### 7.1 Import the repository

For a new deployment:

1. Sign in to Vercel.
2. Select **Add New → Project**.
3. Import the Yumingo GitHub repository.
4. Configure the build settings.

### 7.2 Build configuration

Use the following settings:

| Setting | Value |
|---|---|
| Framework Preset | Vite |
| Root Directory | `./` |
| Build Command | `npm run build` |
| Output Directory | `dist` |
| Install Command | `npm install` |

If Vercel detects the Vite configuration automatically, verify that the generated settings match these values.

### 7.3 Configure environment variables

Add the two Supabase environment variables described in Section 4.

Then deploy the project.

Vercel will install dependencies, execute the production build, and publish the generated frontend assets.

## 8. Production Verification

After deployment, open the Vercel production URL and verify the application against the intended Supabase project.

The following workflows have been manually verified against the hosted environment.

### Customer

- Customer authentication and dashboard loading.
- Approved restaurant discovery.
- Restaurant menu retrieval.
- Customer order history and order-status display.
- Customer dashboard and onboarding interface.
- Customer order placement was verified during earlier functional testing.

A new customer order was not placed during the latest post-permission-hardening regression round.

### Restaurant Owner

- Restaurant-owner authentication.
- Correct restaurant loading.
- Existing order listing.
- Order-status updates.
- Dashboard summary counts.
- Menu management and restaurant availability interfaces are included.

### Rider

- Rider authentication.
- Available and active delivery listings.
- Rider availability controls.
- Order acceptance.
- Pickup status update.
- Delivery completion.

The hosted end-to-end rider workflow was verified: a rider accepted an available order, picked it up, and marked it delivered. The corresponding order and assignment records were checked in Supabase. Offline riders were also verified as unable to accept new orders.

### Administrator

- Administrator dashboard interface is included in the deployed application.
- Application overview and onboarding review interfaces are available.

The administrator approval and rejection backend operations require a dedicated hosted regression test before being considered fully verified.

### Backend and security

- Supabase authentication works from the production domain.
- Reviewed database operations work for the tested workflows.
- RLS policies remain enforced for the reviewed workflows.
- Reviewed RPC operations work for authenticated users.
- The frontend uses the publishable key rather than a service-role key.

**Realtime note:** Cross-role order visibility was checked using database queries and dashboard refreshes. Frontend PostgreSQL Realtime subscriptions are not currently implemented.

## 9. Continuous Deployment

When GitHub is connected to Vercel, pushes to the configured production branch can trigger new deployments.

Recommended workflow:

1. Make code changes locally.
2. Run lint and production build checks.
3. Review the changes.
4. Commit and push to GitHub.
5. Review the Vercel deployment status.
6. Verify the production application after deployment.

Database changes must be handled separately through reviewed Supabase SQL changes or migrations. A successful frontend deployment does not automatically apply database migrations.

## 10. Database Migration Management

The repository contains version-controlled Supabase database migration files.

The latest reconciled migration set includes:

| Migration | Purpose |
|---|---|
| `20261201000100_customer_delivery_addresses.sql` | Customer saved delivery addresses and related database functionality |
| `20261201113134_improve_checkout_retry_after_address_changes.sql` | Checkout retry handling when delivery addresses change |
| `20261201132904_canonicalize_checkout_cart_items.sql` | Canonicalization of checkout cart items |
| `20261201140000_preserve_legacy_checkout_fingerprint.sql` | Preservation of legacy checkout idempotency fingerprints |
| `20261202000100_harden_public_privileges.sql` | Public-schema privilege hardening |
| `20261202000200_restrict_direct_order_inserts.sql` | Restriction of direct order inserts |

### Production database history

The production database changes represented by the reconciled migration set were applied manually through the Supabase SQL Editor and subsequently verified.

The hosted Supabase project does not maintain a `supabase_migrations` migration-history ledger. Consequently, the repository's migration files were reconciled with the already-applied production changes and committed to GitHub.

The reconciliation was committed as:

```text
c13a405 chore(db): reconcile production migrations and harden privileges
```

The reconciliation commit was pushed to the `main` branch.

### Important production migration precautions

**Do not blindly reapply the migration files to the existing production database.**

The migration files document changes that have already been applied and verified in production. They should not be treated as an instruction to execute the same SQL again.

Before making future production database changes:

1. Identify the exact target Supabase project.
2. Review the migration SQL and its dependencies.
3. Inspect the current hosted schema and relevant database objects.
4. Take an appropriate backup.
5. Determine which changes are already present.
6. Obtain approval before applying production changes.
7. Apply only the necessary changes using a controlled process.
8. Verify schema objects, RLS policies, function permissions, and application workflows afterward.

Do not use a destructive database reset against the hosted production project.

### Local migration validation

The migration files are maintained in version control. Their reconciliation with production does not, by itself, establish that a fresh local database reset using the final migration set has been completed successfully.

Any future clean-install or local reset validation should be performed separately and documented with its actual results.

## 11. Troubleshooting

### Missing Supabase environment variables

**Symptoms:** The frontend cannot connect to Supabase.

**Checks:**

- Verify the variable names.
- Verify that the values are correct.
- Confirm that variables are configured for the relevant Vercel environment.
- Redeploy after changing environment variables.

### Authentication redirect problems

**Symptoms:** Login succeeds but redirects fail.

**Checks:**

- Verify the Supabase Site URL.
- Verify the allowed redirect URLs.
- Confirm that the production domain is configured.
- Inspect browser console errors.

### Database permission errors

**Symptoms:** Queries or RPC calls fail in production.

**Checks:**

- Verify the user's authenticated session.
- Inspect the relevant RLS policy.
- Confirm the RPC execution grants.
- Check database function parameters and return types.
- Inspect Supabase logs.

### Realtime updates are not appearing

The current frontend does not implement PostgreSQL Realtime subscriptions for order updates.

Dashboards retrieve the latest state through explicit data-fetching operations and manual refresh actions.

If Realtime is introduced in a future version:

- Verify that the required tables are included in the Realtime publication.
- Confirm that the frontend subscription is configured correctly.
- Check browser console and Supabase logs.
- Verify that RLS permits the relevant user to receive the data.

## 12. Production Deployment Record

### Deployment details

| Item | Value |
|---|---|
| Frontend hosting | Vercel |
| Vercel project | `yumingo-assignment` |
| Production URL | https://yumingo-assignment.vercel.app/ |
| Source repository | https://github.com/Animesht1008/Yumingo_Assignment |
| Production branch | `main` |
| Backend | Hosted Supabase project |

### Environment variables

The frontend requires the following variables in Vercel:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The frontend uses the Supabase publishable key. No service-role key is exposed to the browser.

### Major deployment milestones

**Responsive dashboard redesign**

The responsive redesign of the customer, restaurant-owner, administrator, rider, and authentication interfaces was committed as:

```text
346d8db — Redesign all dashboards with responsive Yumingo UI
```

The Vercel production deployment was subsequently confirmed as working.

**Database security and migration reconciliation**

The production database privilege hardening and migration reconciliation were committed as:

```text
c13a405 — chore(db): reconcile production migrations and harden privileges
```

This commit was pushed to `main`.

### Production verification status

The deployed application was manually tested against the hosted Supabase environment.

Verified workflows include:

- Customer authentication and dashboard loading.
- Restaurant discovery and menu retrieval.
- Customer order history and order-status display.
- Restaurant-owner authentication and dashboard loading.
- Restaurant order listing and status updates.
- Rider authentication and dashboard loading.
- Active and available delivery listings.
- Rider availability controls.
- Rider order acceptance, pickup, and delivery completion.
- Offline rider restrictions on order acceptance.

The administrator interface is deployed and visually reviewed, but its hosted approval and rejection operations still require dedicated backend regression testing.

### Deployment status

**Production URL:** https://yumingo-assignment.vercel.app/

The Vercel production deployment is live. Customer, restaurant-owner, and rider workflows have been manually verified. The administrator interface is included, with its backend approval and rejection operations documented as pending verification.

The production database changes were applied separately through the Supabase SQL Editor. The reconciled migration files are maintained in the GitHub repository.

## 13. Conclusion

Yumingo is deployed using Vercel for frontend hosting and Supabase for authentication, backend services, and PostgreSQL data storage.

The production frontend is live, and the customer, restaurant-owner, and rider workflows have been manually verified against the hosted Supabase environment.

The responsive redesign covers all five major interface areas: customer, restaurant owner, rider, administrator, and authentication.

Production database changes were applied and verified separately through the Supabase SQL Editor. The corresponding migration files have been reconciled, version-controlled, and pushed to GitHub.

This guide distinguishes completed production deployment and verification from remaining work, including administrator approval/rejection regression testing, fresh local migration validation, and future Realtime integration.