# APCycle project structure and logic

APCycle manages electronic waste at Asia Pacific University (APU), from collection and inspection through reuse, recycling and environmental reporting.

The React frontend supports four authenticated roles and an anonymous guest queue. A browser-based mock API implements most business operations. The FastAPI application in this repository currently exposes only `GET /health`. Running the full workflow locally therefore requires demo mode or a separately implemented API.

## 1. Repository layout

```text
APCycle-redesign/
├── frontend/                  React application
│   ├── src/                   Application source
│   ├── public/                Static assets
│   ├── scripts/               Contract checks and tests
│   ├── dist/                  Production build
│   ├── node_modules/          Installed dependencies
│   ├── .env.local             Local environment settings
│   ├── package.json           Dependencies and commands
│   ├── tsconfig.json          TypeScript configuration
│   └── vite.config.ts         Vite, Tailwind and import aliases
├── backend/                   Python FastAPI application
│   ├── app/
│   ├── tests/
│   ├── .venv/
│   └── requirements.txt
├── docs/                      Specifications and engineering guidance
│   ├── sql/
│   ├── api-contract.md
│   ├── data-layer.md
│   ├── ui-guardrails.md
│   ├── styling-conventions.md
│   ├── code-conventions.md
│   ├── structure.md
│   └── HANDOFF.md
├── dist/                      Root-level build directory
├── .agents/                   Agent configuration
├── .codex/                    Codex configuration
├── AGENTS.md                  Development instructions
└── README.md                  Project overview
```

The tree includes local environment and generated directories that may be absent from a fresh checkout.

## 2. Technology stack

| Area | Technology |
|---|---|
| Frontend | React 19, TypeScript, Vite 8 |
| Styling | Tailwind CSS v4, Plus Jakarta Sans |
| Icons and charts | Lucide React, Recharts |
| QR generation and scanning | qrcode.react, jsQR |
| State management | React Context and Hooks |
| Mock storage | Browser-persisted data |
| Live communication | HTTP and Server-Sent Events (SSE) |
| Backend | Python, FastAPI |
| Browser testing | Playwright |
| Formatting | oxfmt |

## 3. Frontend architecture

```text
frontend/src/
├── main.tsx                   Runtime initialization and React mounting
├── App.tsx                    Session handling and view selection
├── index.css                  Global style entry point
├── features/
│   ├── auth/                  Login, registration, verification and recovery
│   └── public/                Landing page, guest scanner and queue ticket
├── roles/
│   ├── campus-user/
│   ├── collector/
│   ├── technician/
│   └── admin/
├── shared/
│   ├── components/            Reusable interface elements
│   └── config/                Shared role configuration
├── state/                     Workspace context
├── services/                  API contract, implementations and subscriptions
├── data/                      Mock records, scenarios and tier thresholds
├── types/                     Domain, role and navigation types
├── lib/                       Formatting, clocks, reporting, images and URLs
└── styles/                    Design tokens and base styles
```

### Application entry flow

```mermaid
flowchart TD
    A[index.html] --> B[main.tsx]
    B --> C[Initialize runtime]
    C --> D[App.tsx]
    D --> E{Check session}
    E -->|Signed out| F{Requested view}
    F --> G[Public landing page]
    F --> H[Guest queue]
    F --> I[Authentication]
    E -->|Signed in| J[Workspace Context]
    J --> K{Account role}
    K --> L[Campus User]
    K --> M[Collector]
    K --> N[Technician]
    K --> O[Admin]
```

[main.tsx](../frontend/src/main.tsx) initializes the runtime and mounts React. [App.tsx](../frontend/src/App.tsx) checks the session, reads the URL and selects the appropriate view. It lazy-loads each role application. Navigation uses React state and [URL helpers](../frontend/src/lib/urlState.ts).

## 4. User roles and responsibilities

| Role | Responsibilities |
|---|---|
| [Guest](../frontend/src/features/public/) | Scan the booth QR code, join the queue and monitor a ticket anonymously. |
| [Campus User](../frontend/src/roles/campus-user/) | Register and verify an account, make priority bookings, track submissions, earn points and redeem digital vouchers. |
| [Collector](../frontend/src/roles/collector/) | Claim shifts, operate the booth, call or skip tickets, accept or reject items, collect photo evidence, generate tags, submit handovers and request payouts. |
| [Technician](../frontend/src/roles/technician/) | Confirm handovers, weigh and inspect items, record data wiping, attempt software or hardware repairs, sort materials, create recycling batches, access receipts and request payouts. |
| [Admin](../frontend/src/roles/admin/) | Manage accounts, invite staff, oversee schedules, reassign work, configure settings, confirm recycling, review audit logs and report environmental impact. |

## 5. Core business logic

The following workflows summarize the [project overview](../README.md) and [v3 requirements](APCycle_v3_Final_Workflow_and_Requirements.md). They describe the intended business rules. The local FastAPI server does not yet enforce them.

### E-waste lifecycle

```mermaid
flowchart TD
    A[Campus user or guest] --> B[Booking or walk-in]
    B --> C[Join queue]
    C --> D[Collector intake]
    D --> E{Accepted?}
    E -->|No| F[Record rejection]
    E -->|Yes| G[Receive and tag item]
    G --> H[Technician handover]
    H --> I[Weigh and inspect]
    I --> J{Item condition}
    J -->|Reusable| K[Reused]
    J -->|Repairable| L[Under repair]
    L -->|Successful| K
    L -->|Unsuccessful| M[Awaiting batch]
    J -->|Unrepairable| M
    M --> N[Recycling batch]
    N --> O[Admin confirmation]
    O --> P[Recycled]
    K --> Q[Update impact records and eligible points]
    P --> Q
```

### Queue and booking

The system supports priority bookings and anonymous walk-ins at one collection booth.

| Setting | Specification |
|---|---|
| Booth | Atrium Booth A, Level 3 Atrium |
| Operating days | Monday, Wednesday and Friday |
| Morning session | 09:00–11:00 MYT |
| Afternoon session | 15:00–17:00 MYT |
| Priority booking identifiers | B001–B005 |
| Declared items per booking | 1–5 |
| Booth QR code rotation | Every 45 seconds |

### Points and rewards

| Point type | Purpose |
|---|---|
| Eco-Points | Track lifetime environmental contributions and tier progression. |
| Reward Points | Redeem digital rewards. |
| Staff points | Track collector and technician earnings. |
| Virtual Deposit Stake | Determine collector shift eligibility. |

Eligible users receive Eco-Points and Reward Points at a 1:1 ratio. The award depends on item weight and the configured rate for direct reuse, reuse after repair or recycling.

### Account discipline

The documented strike policy uses a rolling six-month window. The first two strikes count toward suspension. Strikes three and four trigger suspension, and strike five results in a permanent ban.

## 6. Data and API architecture

| File | Responsibility |
|---|---|
| [contract.ts](../frontend/src/services/contract.ts) | Defines the typed API shared by both implementations. |
| [index.ts](../frontend/src/services/index.ts) | Exposes the selected API and subscription helpers to the application. |
| [runtime.ts](../frontend/src/services/runtime.ts) | Selects the data source, initializes demo behavior and chooses the subscription mechanism. |
| [runtime.api.ts](../frontend/src/services/runtime.api.ts) | Provides the API-specific runtime. |
| [mockApi.ts](../frontend/src/services/mockApi.ts) | Implements simulated backend operations and business rules. |
| [httpApi.ts](../frontend/src/services/httpApi.ts) | Sends HTTP requests and connects to live event streams. |
| [projection.ts](../frontend/src/services/projection.ts) | Provides data projection helpers. |
| [realtimeBus.ts](../frontend/src/services/realtimeBus.ts) | Supports mock realtime subscriptions. |

### Data mode

At the time of review, the local `frontend/.env.local` set `VITE_DATA_MODE=hybrid`. The [hybrid mode control](../frontend/src/shared/components/HybridModeSwitch.tsx) switches between seeded demo data and the live API. The environment setting alone does not identify the active selection in a particular browser.

```mermaid
flowchart TD
    A[Role components] --> B[Workspace Context]
    B --> C[Shared API contract]
    C --> D{Runtime selection}
    D -->|Demo ON| E[mockApi.ts]
    D -->|Demo OFF| F[httpApi.ts]
    E --> G[Browser mock database]
    F -.-> H[Required live backend]
    G --> I[Mock realtime events]
    H -.-> J[Server-Sent Events]
    I --> B
    J -.-> B
```

Dashed arrows indicate dependencies on live endpoints missing from the local backend. See the [API contract](api-contract.md) and [data layer guide](data-layer.md) for integration details.

### Mock database

| File | Responsibility |
|---|---|
| [mockDb.ts](../frontend/src/data/mockDb.ts) | Loads and persists mock records in the browser. |
| [demoScenarios.ts](../frontend/src/data/demoScenarios.ts) | Provides predefined demonstration scenarios. |
| [seedHistory.ts](../frontend/src/data/seedHistory.ts) | Supplies historical demonstration records. |
| [tiers.ts](../frontend/src/data/tiers.ts) | Defines lifetime Eco-Points tier thresholds. |

## 7. State management

[AppContext.tsx](../frontend/src/state/AppContext.tsx) supplies the authenticated role applications with a shared `Workspace` context.

| Member | Purpose |
|---|---|
| `data` | Current dashboard data |
| `pending` | Whether an operation is in progress |
| `unread` | Unread notification count |
| `run()` | Execute an application operation |
| `refresh()` | Retrieve updated dashboard data |
| `ask()` | Request confirmation before an action |
| `switchUser()` | Change the active user |
| `signOut()` | End the session |

A typical write follows this sequence.

1. A user triggers an action in a role component.
2. The component calls `run()` with an API operation.
3. The selected API implementation processes the operation.
4. The workspace refreshes dashboard data.
5. React renders the updated information.

The workspace queues dashboard reads so a refresh after a write starts after older requests finish. It also handles realtime subscriptions, errors and session revocation.

## 8. Shared UI and styling

[Shared components](../frontend/src/shared/components/) include the application shell, buttons, cards, dialogs, sheets, loading skeletons, staff menus, points displays, batch artifacts and demo controls.

[index.css](../frontend/src/index.css) imports Tailwind's theme and utility layers, Plus Jakarta Sans and [foundation.css](../frontend/src/styles/base/foundation.css). The foundation stylesheet supplies shared design tokens and base resets. Tailwind Preflight is intentionally disabled.

Use Tailwind utilities in JSX for layout and responsive behavior. Before changing the interface, read the [UI guardrails](ui-guardrails.md) and [styling conventions](styling-conventions.md).

## 9. Backend structure and status

```text
backend/
├── app/
│   ├── main.py
│   ├── core/
│   ├── db/
│   ├── routers/
│   ├── schemas/
│   └── services/
├── tests/
├── requirements.txt
└── .venv/
```

[main.py](../backend/app/main.py) initializes FastAPI and exposes one endpoint.

```python
@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}
```

The other application packages contain empty Python initializers. The CORS configuration has an empty origin allowlist and allows only GET requests.

| Backend capability | Status |
|---|---|
| FastAPI initialization and health check | Implemented |
| CORS configuration | Placeholder |
| Persistent database integration | Pending |
| Authentication and queue endpoints | Pending |
| Collection and technician processing | Pending |
| Rewards and administration | Pending |
| Server-side realtime updates | Pending |
| Backend business tests | Pending |

## 10. Testing and development commands

Run these [package scripts](../frontend/package.json) from `frontend/`.

| Command | Purpose |
|---|---|
| `npm run dev` | Start the development server |
| `npm run build` | Generate a production build |
| `npm run preview` | Preview the production build |
| `npm run typecheck` | Validate TypeScript |
| `npm run contract` | Check API contract consistency |
| `npm run test:smoke` | Run smoke tests |
| `npm run test:browser` | Run browser tests |
| `npm run format` | Format source code |

## 11. Overall development status

The frontend includes authentication views, four role interfaces, shared UI components, mock business logic and a browser-based database. The typed API contract, HTTP client and hybrid switch provide the integration points for a live backend.

The main remaining work is implementing server-side business rules, persistent storage and realtime endpoints, then verifying the full workflow against the live API.

**Review scope.** This assessment reflects source code, local configuration and documentation inspected during the review. The application and test suites were not run, so individual workflow correctness remains unverified.
