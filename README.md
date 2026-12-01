# AI Agent Platform

A full-stack workspace for building private AI agents, chatting with them, and
connecting them into sequential workflows. React/Vite serves the interface;
Express/Mongoose provides authenticated APIs; MongoDB stores application data;
Gemini performs generation; Resend delivers password-recovery emails.

**Placement-readiness review: 2026-12-01.** The implemented flows have automated
regression coverage. Live Atlas/Gemini, inbox delivery, browser responsiveness and
production-cookie verification remain release gates. No new product features
were added during this review.

## Features and scope

| Area | Implemented behavior |
| --- | --- |
| Identity | Registration, login, session restore, logout, HTTP-only JWT cookies and revocable database sessions |
| Agents | Owned create/list/edit/delete, categories/status, validated saved system instructions |
| Chat/history | Gemini execution, persisted conversations, resume/rename/delete, cancellation, limits and replay-safe retries |
| Workflows | Up to eight owned agent steps; add/connect/reorder/remove, save definitions, sequential execution and NDJSON progress |
| Templates | Predefined local catalog, category/search filters, previews and editable agent prefills saved through the API |
| Dashboard | User-scoped MongoDB totals, recent activity and zero-filled UTC usage charts |
| Search | Debounced categorized agent/conversation/workflow queries plus local template search, keyboard selection and direct links |
| Notifications | MongoDB events for agent creation, workflow completion and failures; unread counts, read-one/read-all/delete |
| Settings | Appearance, editable name/private picture, current-password change and guarded account deletion |
| Recovery | Generic email recovery, expiring single-use hashed tokens, password reset and credential-version revocation |
| UI | Light/dark/system themes, mobile sidebar, shared dialogs/forms/cards, skeletons, empty/error states and transient toasts |

The template catalog is intentionally predefined. Test fixtures are isolated from
the production entry. Unused placeholder pages had already been removed; the
remaining input placeholders and `.env.example` values are useful hints/examples.
Workflow outputs are shown during a run; workflow definitions are persisted.
Dashboard message metrics measure saved records, not provider billing/token usage.

## Tech stack and structure

- Node **22.x** in all packages; Render pins 22.22.1.
- React 19.3.1, React Router 7, Vite 8.3.8, Tailwind CSS 4 and Lucide icons.
- Express 5.3, Mongoose 9.12.1, MongoDB, bcrypt cost 12, HS256 JWTs,
  Helmet, credentialed CORS and native fetch/AbortController.
- Gemini REST API for model calls; Resend HTTPS API for recovery email.
- Node test runner, actual-component SSR checks, a fixture-based Chrome runner,
  Vite manifests and production configuration checks.

```text
client/
  src/
    auth/                  identity context, protected route, credential helpers
    components/ui/         reusable accessible controls and native dialogs
    components/layout/     sidebar, navbar, global search and account/inbox menus
    components/feedback/   transient toast queue
    features/              agents, chat, history, workflows, templates, analytics,
                           search, notifications and Settings forms
    hooks/                 request lifecycle, cancellation, polling and dismissal
    pages/                 route composition and request states
    router/                14 lazy page modules with Suspense fallbacks
    services/              credentialed API clients and stream handling
    theme/                 theme state and semantic-token selection
    tests/                 logic, SSR and browser fixtures
  scripts/                 guarded production build and bundle/splitting reports
  vercel.json              SPA routing and deployment headers
server/
  src/
    config/                environment, database, CORS and deployment validation
    middleware/            session verification, Origin/rate/DB/error checks
    routes/                auth, agents, conversations, workflows, search,
                           dashboard, notifications and health
    models/                User, Session, Agent, Conversation, Workflow, Notification
    services/              Gemini, email, execution, analytics and account writes
    validation/            allowlisted bounded input and PNG validation
    tests/                 model/provider doubles and real Express-stack checks
  scripts/                 live dependency and isolated production-auth checks
render.yaml                backend Blueprint
```

## Architecture and state management

```mermaid
flowchart TD
    Browser[Browser] --> Vercel[Vercel: React / Vite assets + SPA fallback]
    Browser -->|HTTPS + credentialed requests| API[Render: Express API]
    API --> Guards[Origin + session/version + ownership + validation]
    Guards --> Services[Chat / workflow / analytics / account services]
    Services --> DB[(MongoDB Atlas)]
    Services -->|Server-only API key| Gemini[Gemini API]
    Services -->|Server-only sending key| Resend[Resend email API]
    Vercel --> React[React providers in browser]
    React --> Auth[AuthContext: saved public user]
    React --> Theme[ThemeProvider: appearance]
    React --> Toast[ToastProvider: transient feedback]
    Auth --> Views[Dashboard + Navbar + Sidebar + Settings]
```

`AuthContext` owns the saved public identity; Settings updates it only after the
API returns canonical data. Generation checks stop late responses from restoring
an identity after logout/login. The profile request also sends an expected user
ID, checked against the authenticated account, to reject stale cross-tab forms.
Form drafts, dialogs, execution progress and errors use feature-local state.
Theme preference is the only application preference stored in localStorage;
credentials remain in HTTP-only cookies. API hooks abort obsolete reads and
prevent stale results from replacing current ones. Notification refreshes share
pending work and skip hidden-tab interval refreshes.

Shared primitives include Button/IconButton, PasswordField, FormField, Card,
PageHeader, Dialog/ConfirmDialog, LoadingState/Skeleton, EmptyState and Avatar.
Semantic CSS tokens supply both palettes. Navigation includes a skip link, main
landmark focus, a native modal mobile sidebar, visible focus and reduced-motion
support. Charts provide a data-table alternative; workflow arrow buttons provide
an alternative to dragging. These are implementation checks, not a WCAG or
screen-reader certification.

## Database relationships

```mermaid
erDiagram
    USER ||--o{ SESSION : authenticates
    USER ||--o{ AGENT : owns
    USER ||--o{ CONVERSATION : owns
    USER ||--o{ WORKFLOW : owns
    USER ||--o{ NOTIFICATION : receives
    AGENT ||--o{ CONVERSATION : used_by
    WORKFLOW }o--o{ AGENT : references_steps
    USER {
      ObjectId id
      string name
      string email
      string passwordHash
      int authVersion
      int accountWriteVersion
      binary avatarData
      string avatarVersion
      string passwordResetTokenHash
      date passwordResetExpiresAt
    }
    SESSION {
      string hashedJti
      ObjectId user
      int authVersion
      date expiresAt
    }
    AGENT {
      ObjectId owner
      string name
      string instructions
      string category
      string status
    }
    CONVERSATION {
      ObjectId owner
      ObjectId agent
      array messages
      int revision
      date leaseUntil
    }
    WORKFLOW {
      ObjectId owner
      array steps
      array connections
      int revision
    }
    NOTIFICATION {
      ObjectId owner
      string eventKey
      string type
      date readAt
    }
```

Messages are embedded in conversations; steps/connections are embedded in workflow
definitions. Owner-prefixed indexes support lists/search ordering, notification
keys are unique per owner, and Session expiry has a TTL index. Reset expiry is
checked in queries; there is no User TTL index. Agent lists use lean reads while
preserving the public `id` contract. Search projects narrow fields and caps each
saved category at five, with a query timeout. Avatar bytes are excluded from normal
identity queries/responses and served through a private authenticated PNG endpoint.

## Authentication, profile and account workflows

```mermaid
flowchart TD
    Register[Register: validate + bcrypt hash] --> User[Create User]
    User --> Login[Issue signed JWT + database Session]
    Login --> Cookie[Secure HttpOnly cookie in production]
    Cookie --> Verify[Verify signature, issuer, audience, expiry]
    Verify --> Primary[Primary read: Session + User + credential version]
    Primary --> Owned[Owned API operations]
    Owned --> Profile[Profile save: canonical metadata to AuthContext]
    Owned --> Change[Current password change]
    Recovery[Generic recovery request] --> Mail[Send trusted-origin fragment link]
    Mail --> Reset[Consume unexpired token digest atomically]
    Change --> Version[Write bcrypt hash + increment authVersion]
    Reset --> Version
    Version --> SignIn[Old sessions fail; manual sign-in]
    Owned --> Delete[Password + phrase + acknowledgement + expected ID]
    Delete --> Transaction[Transaction: User and owned records/sessions]
    Transaction --> Registration[Clear identity/cookie; registration page]
```

Registration/new passwords require at least 12 characters and at most 72 UTF-8
bytes without nulls; login/current-password checks retain legacy support. JWTs
expire after one hour and carry a credential version. Logout revokes its Session.
Password changes/resets increment the User version in the same atomic update as
the hash, so revocation survives session-cleanup errors. Hash compare-and-set
filters prevent concurrent password updates from overwriting newer credentials.

Recovery uses 32 random bytes, stores a SHA-256 digest, expires after 15 minutes,
and atomically consumes the token. Existing/missing/cooling-down accounts receive
the same generic response. Email I/O happens after that response, with a bounded
best-effort send; there is no durable email outbox/retry worker. The fragment token
is kept in memory and removed from the current browser history entry. Reset does
not automatically sign in. A missing email configuration returns generic service
unavailability; real sender-domain/inbox delivery must be verified separately.

Profile editing saves the trimmed name and optional picture in MongoDB. The browser
accepts JPEG/PNG/WebP up to 5 MB, center-crops to 256 × 256 and emits PNG. The server
independently enforces a 300 KB normalized payload, PNG checksums/structure,
bounded decompression and re-encoding. Metadata, SVG and external URL uploads are
excluded. A new avatar version refreshes shared image sources; failures/removal
fall back to initials. Profile edits preserve credentials and sessions.

Deletion requires the exact phrase **DELETE MY ACCOUNT**, acknowledgement, current
password and an expected ID matching the session. A transaction deletes User
(including picture/reset fields), owned agents/conversations/workflows/notifications,
and all user Sessions. It checks the verified hash before deleting. Creation paths
and notification upserts coordinate on a private User write to prevent late orphan
records. Operations inside transactions are sequential with explicit sessions;
collections/indexes initialize outside creation transactions. Standalone MongoDB
retains ordinary CRUD but refuses account deletion before any cascade; Atlas or a
replica set is required. Backups/provider records are outside this active-DB purge.

## Chat and conversation workflow

```mermaid
sequenceDiagram
    actor User
    participant UI as Agent chat
    participant API as Express
    participant DB as MongoDB
    participant Model as Gemini
    User->>UI: Create/resume conversation and submit message
    UI->>API: Cookie + content + revision + requestId
    API->>DB: Verify ownership; inspect replay/revision; acquire lease
    API->>Model: Saved agent instructions + bounded saved context
    Model-->>API: Text, truncation or safe provider error
    alt Complete valid exchange
      API->>DB: Atomic push of user/reply pair; revision/lease guard
      API-->>UI: Authoritative saved conversation
    else Failure or cancellation
      API->>DB: Release matching lease; record eligible failure notification
      API-->>UI: Safe error and Retry-After when relevant
      UI->>API: Refresh saved history before retry
    end
```

A conversation holds at most 100 exchanges. Recent complete exchanges are bounded
for model context while the full allowed transcript stays in MongoDB. Stable
request IDs make a retry replay the saved result rather than generate twice.
Concurrent sends use revision and database lease checks. Deleted agents leave
saved conversations readable; generation becomes unavailable. Rename/chat response
merging preserves newer titles and message revisions when responses arrive out of
order. Provider text is rendered as text, not executable HTML.

## Workflow execution

```mermaid
flowchart TD
    Draft[Add / connect / reorder owned agents] --> Save[Save definition + revision]
    Save --> Validate[Check ownership, revision, input and connected chain]
    Validate --> Check[Primary reads: User, Session, Workflow, Agent]
    Check --> Start[Stream step_started]
    Start --> Generate[Gemini with this agent's saved instructions]
    Generate --> Output[Stream output; pass exact output to next agent]
    Output --> More{More steps?}
    More -->|Yes| Check
    More -->|No| Done[Persist completion notification; terminal event]
    Check -->|Revoked/deleted| Error[Stop; safe error notification/event]
    Generate -->|Provider failure| Error
    Cancel[Disconnect / cancellation / timeout] --> Stop[Abort request; skip remaining steps]
```

Execution is sequential, streams newline-delimited JSON, stops after 120 seconds
and uses bounded provider calls. Cancellation releases its execution slot. Each
step checks primary data so replica lag cannot revive revoked sessions/deleted
resources. Completed outputs remain visible on failure/cancellation. Workflow
run outputs are not a persisted execution-history collection.

## Supporting data workflows and API map

Dashboard aggregation concurrently reads owned agents/conversations, computes
lifetime counts and bounded recent activity, and fills missing UTC chart dates
with zeros. Errors are shown rather than converted to misleading zero totals.
Global search debounces 300 ms, cancels obsolete requests, merges saved-record
results with local template matches and supports keyboard navigation. Notification
events have unique keys, unread counts and read/delete operations; visible-tab
polling refreshes every 30 seconds and on focus/events. Toasts are bounded,
deduplicated transient feedback, separate from MongoDB notifications.

| Route family | Main operations |
| --- | --- |
| `/api/auth` | register, login, me, logout, forgot/reset/change password, profile, private picture, account deletion |
| `/api/agents` | owned CRUD |
| `/api/conversations` | create/list/read/rename/delete; `/:id/messages` generates/saves chat |
| `/api/workflows` | owned CRUD; `/:id/execute` streams execution |
| `/api/dashboard` | owned analytics by validated period |
| `/api/search` | bounded owned saved-record search |
| `/api/notifications` | list/count/read/read-all/delete |
| `/api/health` | process liveness |
| `/api/health/ready` | bounded MongoDB ping; 503 when unavailable |

All protected records use session-derived ownership. Write Origins are checked
in addition to CORS. Sensitive settings fields are allowlisted; password hashes,
reset digests and private image bytes stay outside public user DTOs. Validation,
network/provider/DB errors and not-found states have recovery UI. Query/operator
injection, credential/token replay and cross-user access have regression tests.

## Local setup

Use Node 22.x. Install from existing lockfiles in each package:

```bash
npm ci
npm ci --prefix server
npm ci --prefix client
```

Copy `server/.env.example` to `server/.env` and `client/.env.example` to
`client/.env` only if those files do not already exist. Configure private values
locally; never overwrite existing secrets with examples. Generate a JWT secret
with `node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"`.

| Environment setting | Location / use |
| --- | --- |
| `JWT_SECRET` | Server-only; at least 32 bytes, random and stable across redeploys |
| `MONGODB_URI` | Server-only Atlas Drivers URI with DB name and encoded credentials; local MongoDB also supports ordinary CRUD |
| `GEMINI_API_KEY`, `GEMINI_MODEL` | Server-only configured key and enabled model |
| `CLIENT_URL` | Exact comma-separated frontend origins; local `http://localhost:5174`, HTTPS in production |
| `PORT` | Local API 5001; Render supplies its own port |
| `COOKIE_SAME_SITE` | Local strict; production none for cross-site hosts, lax for compatible same-site custom domains |
| `TRUST_PROXY_HOPS` | Match trusted ingress; configured Render default 1, local 0 |
| `RESEND_API_KEY`, `RESET_EMAIL_FROM` | Server-only sending key and verified sender for recovery |
| `PASSWORD_RESET_ORIGIN` | Optional exact allowed frontend origin; otherwise first CLIENT_URL |
| `VITE_API_URL` | Public client build setting, e.g. local `http://localhost:5001/api`; production HTTPS URL ending `/api` |

```bash
npm run dev
```

Frontend: **5174**. API: **5001** locally. Keep localhost/127.0.0.1 usage consistent
for cookies. Atlas needs the appropriate local/Render outbound IP access entries
and a database-scoped user. Recovery sender DNS/recipient permissions must be
configured in Resend. No other local project or its port is changed by this setup.

## Deployment

1. Configure/verify Atlas and Gemini; run `npm run verify:live --prefix server`.
   It performs a read-only DB ping and one synthetic, potentially billable Gemini
   generation, exits nonzero on failure and withholds private values. It does not
   prove CRUD/transaction or inbox behavior.
2. Import `render.yaml` from the existing repository. Root `server`; build
   `npm ci --omit=dev`; start `npm start`; readiness `/api/health/ready`.
   Enter private `sync: false` settings in Render. Manual auto-deploy mode does
   not suppress the initial Blueprint deployment. Review instance capacity;
   the Blueprint's free plan does not establish a production availability SLA.
3. Import the same repo into Vercel with root `client`, Node 22, Vite, build
   `npm run build:production`, output `dist`. Supply the real Production API URL;
   the build rejects missing/local/non-HTTPS URLs. SPA rewrites support deep links.
4. Set reciprocal exact frontend/API origins, then redeploy when build variables
   change. `app.yourdomain.com` plus `api.yourdomain.com` is the same-site custom-
   domain arrangement. Separate Vercel/Render domains need None/Secure cookies
   and can still encounter browser third-party-cookie restrictions. Do not use
   wildcard credentialed origins or automatically trust every preview deployment.
5. Verify readiness, deep-link reloads, auth/cookies, real chat/history, workflows,
   profile images and deletion on disposable staging accounts. Confirm Atlas
   indexes/transactions, backups and operational limits on the selected plan.

References: [Vercel Vite routing](https://vercel.com/docs/frameworks/frontend/vite),
[Render Blueprint](https://render.com/docs/blueprint-spec),
[Render health checks](https://render.com/docs/health-checks),
[Mongoose transactions](https://mongoosejs.com/docs/transactions.html).

## Final review findings and verification

Fixed during this review:

- Workflow permission rechecks explicitly read primary data for User/Session and
  owned resources, matching the authentication revocation policy.
- Profile saves bind the cached account ID to the authenticated identity, preventing
  stale forms from editing a newly signed-in account in another tab.
- Internal deletion rejects missing/query-shaped IDs before opening a transaction.
- Root Node metadata now matches both packages; `npm test` runs the offline suites
  from the repository root. A remaining fixed workflow border uses theme tokens.
- Replaced historical duplicate audits, obsolete delivery statuses and outdated
  feature statements with this current project guide. No new user-facing features
  or dependency upgrades were introduced.

```bash
npm test                              # client logic + SSR + backend + production auth
npm run build
npm run test:splitting --prefix client
npm run bundle:report --prefix client
npm run test:browser --prefix client   # requires a runnable Chrome installation
npm run verify:live --prefix server    # live DB ping + one synthetic model call
npm audit                             # repeat within client/ and server/
```

Review results:

| Check | Result |
| --- | --- |
| Client logic | 39/39 passed |
| Actual-component SSR checks | 24/24 passed |
| Backend regression / Express-stack checks | 115/115 passed |
| Isolated production auth/cookie configuration | Passed |
| Regular production compilation | Passed |
| Guarded production build | Passed with a synthetic HTTPS verification URL; actual hosting URL unverified |
| Missing production API URL | Correctly rejected before compilation |
| Lazy splitting | All 14 page modules outside the initial static graph |
| Configuration syntax / runtime locks / diff formatting | Passed |
| Chrome fixture suite | Blocked by EPERM at launch; no interactive scenarios passed |
| Live MongoDB / Gemini | Failed: network/DNS/access and safe provider status 502 |
| Root, client and server dependency audits | Blocked by registry DNS failure; vulnerability status unknown |

The manifest report measured **368.57 kB raw / 117.57 kB gzip** in the initial
static JavaScript graph; all emitted JS totals **457.81 kB / 153.94 kB gzip**.
The chosen page also loads its dynamic/shared chunks. Compression uses the same
Node gzip reporting script; these are bundle measurements, not measured page-load
or backend latency improvements.

Node backend tests use validated Mongoose documents with model/provider doubles.
Some tests exercise the real Express parsing/CORS/headers/cookie stack using
in-memory HTTP streams. Transaction doubles simulate serialization/rollback;
they do not establish real Atlas isolation. SSR checks inspect actual component
markup and palette contrast tests cover defined text/control pairs; neither is
an interactive accessibility or visual-layout certification.

**Current verification gaps:** Chrome cannot launch in this restricted environment
(EPERM); MongoDB live checks fail in the network/DNS/access category; Gemini returns
a safe 502 connection failure; npm registry/advisory access fails with EAI_AGAIN.
Real responsive layouts, keyboard/screen-reader interaction, cross-origin cookies
and image loading, Atlas CRUD/transaction behavior, successful Gemini generation,
Resend delivery and dependency vulnerability status remain unverified here.
Credentials and driver/provider bodies were not printed; no real account was deleted.

Known operational boundaries: IP/execution limiters are per process; recovery mail
has no durable queue; agent/workflow lists and substring search need larger-scale
measurement; transaction-heavy deletion needs appropriate DB capacity; external
calls already authorized can finish after account/session revocation. Model output
needs human review. These boundaries should be stated honestly during interviews.

## Interview/demo sequence

1. Explain the provider/router/service/model boundaries and shared identity state.
2. Register/login, create an agent from a template, edit its instructions and show
   ownership isolation with a second test account.
3. Send a chat message, reload/resume history and explain revision/lease/request-ID
   handling for concurrency and network ambiguity.
4. Build a two-agent workflow, show output handoff/progress/cancellation and explain
   per-step permission checks and safe provider failures.
5. Demonstrate analytics, search and persisted notifications as derived/event data.
6. Edit profile, explain bounded private images, then demonstrate credential/session
   lifecycle using disposable accounts. Explain deletion's transaction/write guard.
7. Present test evidence, deployment configuration and the remaining live checks.
   Add screenshots/live-demo links only after actually verifying them.
