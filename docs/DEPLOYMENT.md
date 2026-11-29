# Yumingo — Deployment Guide

## 1. Overview

Yumingo uses a separately hosted frontend and backend architecture.

| Component | Platform |
|---|---|
| Frontend | Vercel |
| Backend services | Supabase |
| Database | Supabase PostgreSQL |
| Authentication | Supabase Auth |
| Realtime | Supabase Realtime (publication configured; frontend subscriptions not implemented) |
| Frontend framework | React 19 + TypeScript + Vite |

The frontend communicates directly with Supabase through the Supabase JavaScript client.

### Production deployment

The application is deployed and accessible at:

**Production URL:** https://yumingo-assignment.vercel.app/

The source code is maintained in the GitHub repository:

https://github.com/Animesht1008/Yumingo_Assignment

## 2. Prerequisites

Before deploying a new instance of Yumingo, ensure that you have:

- A working Yumingo project.
- A Supabase project with the required database schema and functions.
- Configured RLS policies and database triggers.
- A GitHub repository containing the application.
- A Vercel account connected to GitHub.
- Node.js and npm installed locally.

## 3. Supabase Configuration

### 3.1 Project credentials

Open your Supabase project dashboard.

Navigate to:

**Project Settings → API**

Retrieve:

- Project URL.
- Publishable API key.

These values are required by the frontend.

### 3.2 Database readiness

Before deploying the frontend, verify that the Supabase project contains:

- Application tables.
- Required relationships and foreign keys.
- PostgreSQL functions:
  - `place_order`
  - `accept_order`
  - `update_delivery_status`
  - `get_my_role`
  - `owns_restaurant`
- RLS policies.
- Order-status validation triggers.
- Assignment uniqueness constraints and indexes.
- Required database permissions.

The onboarding workflow also requires its corresponding database objects and authorization policies.

**Important:** The presence of a Supabase Realtime publication does not mean frontend Realtime subscriptions are active. The current Yumingo dashboards use data fetching, manual refresh, and additional fetches after successful operations.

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

Replace the placeholder values with your actual Supabase project credentials.

### Production environment

In Vercel:

1. Open the deployed project.
2. Navigate to **Settings → Environment Variables**.
3. Add `VITE_SUPABASE_URL`.
4. Add `VITE_SUPABASE_PUBLISHABLE_KEY`.
5. Select the appropriate deployment environments.
6. Save the variables.
7. Redeploy the application so the build uses the updated configuration.

**Security requirement:** Never add a Supabase service-role key to frontend environment variables or browser code. The frontend must use only the publishable key, with database access controlled by RLS and database functions.

Also ensure that `.env` is included in `.gitignore`.

## 5. Local Production Build

Before deployment, execute:

```powershell
npm install
npm run lint
npm run build
```

Expected result:

- Dependencies install successfully.
- ESLint reports no errors.
- TypeScript compilation succeeds.
- Vite generates the production bundle in `dist/`.

The latest verified build completed successfully with:

```text
vite v8.3.8 building client environment for production...
✓ 74 modules transformed.
✓ built successfully
```

To preview the production build locally:

```powershell
npm run preview
```

## 6. GitHub Repository

The project source code is maintained in GitHub.

Repository:

https://github.com/Animesht1008/Yumingo_Assignment

Production branch:

`main`

Example commands for future updates:

```powershell
git add .
git commit -m "Describe your changes"
git push origin main
```

Before pushing, verify that:

- `.env` is not tracked.
- No service-role credentials are committed.
- The README and documentation are included.
- Temporary test-only frontend code has been removed.
- Linting and production builds pass.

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

After deployment, open the Vercel production URL.

The following workflows were manually verified against the hosted Supabase environment.

### Customer

- Customer login succeeds.
- Approved restaurants are displayed.
- Restaurant menu data loads.
- Customer order history is retrieved.
- Order status is displayed.
- Customer dashboard and onboarding modal are available.

Order placement was verified in earlier functional testing. A new customer order was not placed during the latest post-permission-hardening regression round.

### Restaurant Owner

- Restaurant owner login succeeds.
- The correct restaurant is loaded.
- Existing orders are displayed.
- Order status can be updated.
- Dashboard summary counts reflect order statuses.

The restaurant-owner dashboard also includes menu management and restaurant availability controls.

### Rider

- Rider login succeeds.
- Available deliveries are displayed.
- Active deliveries are retrieved.
- Orders can be accepted.
- Pickup status can be updated.
- Delivery completion works.

A hosted test order was successfully accepted, picked up, and delivered. Its final order and assignment records were verified in Supabase.

### Administrator

- Administrator dashboard interface is included in the deployed application.
- Application overview and onboarding review interface are available.

The administrator approval and rejection backend operations require a dedicated regression test before being considered fully verified.

### Backend and security

- Supabase authentication works from the production domain.
- Tested database operations succeed.
- RLS policies remain enforced for the reviewed workflows.
- Reviewed RPC operations work for authenticated users.
- No privileged service-role credentials are exposed to the browser.

**Realtime note:** Cross-role order visibility was verified using database queries and dashboard refreshes. Frontend PostgreSQL Realtime subscriptions are not currently implemented.

## 9. Continuous Deployment

When GitHub is connected to Vercel, subsequent pushes to the configured production branch can trigger new deployments.

Recommended workflow:

1. Make code changes locally.
2. Run lint and production build checks.
3. Commit and push changes.
4. Review the Vercel deployment status.
5. Verify the production application after deployment.

Database changes should be handled separately through reviewed Supabase migrations. A successful frontend deployment does not automatically apply database migrations.

## 10. Database Migration Deployment

The repository contains version-controlled Supabase database migrations.

The currently validated migrations are:

| Migration | Purpose |
|---|---|
| `20261119000000_initial_schema.sql` | Initial exported database schema |
| `20261119000100_harden_default_privileges.sql` | Function execution hardening, least-privilege grants, profile column restrictions, and default privilege hardening |

### Local validation

The migrations were tested against a clean local Supabase environment using:

```powershell
npx supabase db reset
```

Both migrations were successfully applied, and the resulting schema, RLS policies, functions, triggers, and permissions were inspected.

### Hosted database status

The migrations have not been applied to the hosted production database through this migration workflow.

The hosted Supabase project was separately used for application regression testing.

**Important:** Do not assume that a local migration reset updates the hosted database. Before applying database migrations to production:

1. Review the migration SQL.
2. Confirm the target Supabase project.
3. Back up production data where appropriate.
4. Check the current hosted schema and migration history.
5. Apply migrations using the appropriate Supabase deployment workflow.
6. Verify schema objects, RLS policies, function permissions, and application workflows afterward.

Avoid blindly resetting the hosted production database.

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

- Verify the required tables are included in the Realtime publication.
- Confirm that the frontend subscription is configured correctly.
- Check browser console and Supabase logs.
- Verify that RLS permits the relevant user to receive the data.

## 12. Production Deployment Record

### Deployment Details

| Item | Value |
|---|---|
| Frontend hosting | Vercel |
| Vercel project | `yumingo-assignment` |
| Production URL | https://yumingo-assignment.vercel.app/ |
| Source repository | https://github.com/Animesht1008/Yumingo_Assignment |
| Production branch | `main` |
| Backend | Hosted Supabase project |

### Environment Variables

The following variables are configured for the frontend in Vercel:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`

The frontend uses the Supabase publishable key. No service-role key is exposed to the browser.

### Latest UI Deployment

The responsive redesign of the customer, restaurant owner, administrator, rider, and authentication interfaces was committed and pushed to the `main` branch.

Commit:

`346d8db — Redesign all dashboards with responsive Yumingo UI`

The Vercel production deployment was subsequently confirmed as working.

### Production Verification

The deployed application was opened and manually tested against the hosted Supabase environment.

Verified workflows included:

- Customer authentication and dashboard loading.
- Restaurant discovery and menu retrieval.
- Customer order history and order-status display.
- Restaurant-owner authentication and dashboard loading.
- Restaurant order listing and status updates.
- Rider authentication and dashboard loading.
- Active and available delivery listings.
- Rider order acceptance, pickup, and delivery completion.

The customer, restaurant-owner, and rider workflows were successfully exercised on the production deployment.

The administrator interface is deployed and visually reviewed, but its hosted approval and rejection operations still require dedicated backend regression testing.

### Database Migration Note

The version-controlled database migrations were validated against the local Supabase Docker environment. They were not applied to the hosted production database as part of this deployment process.

The hosted database was separately used for application regression testing.

### Deployment Status

<https://yumingo-assignment.vercel.app/>

The Vercel production deployment is live. The customer, restaurant-owner, and rider application workflows have been manually verified. The administrator interface is included, with its backend approval and rejection operations documented as pending verification.

## 13. Conclusion

Yumingo is deployed using Vercel for frontend hosting and Supabase for authentication, backend services, and PostgreSQL data storage.

The production frontend is live, and the customer, restaurant-owner, and rider workflows have been manually verified against the hosted Supabase environment.

The responsive redesign has also been deployed, covering all five major interface areas.

Database migrations are version-controlled and have been successfully validated against a clean local Supabase environment. Their application to the hosted production database remains a separate deployment task.

This guide distinguishes completed production deployment and verification from remaining database migration, administrator regression, and Realtime integration work.