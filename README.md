# AI Agent Platform

Full-stack platform for building and running AI agents.

**Stack:** React + Vite + Tailwind CSS · Node.js + Express · MongoDB + Mongoose · JWT + bcrypt + HTTP-only cookies · Gemini API

## Getting started

Requirements: Node.js 20.6+ and a MongoDB instance (local or Atlas).

```bash
npm run install:all
cp server/.env.example server/.env
cp client/.env.example client/.env
npm run dev
```

- Client: http://localhost:5174
- API: http://localhost:5001
- Health check: `curl http://localhost:5001/api/health`

## Structure

```
client/   React app (Vite)
server/   Express API
```

## Authentication and agent ownership

Registration and login use bcrypt (cost 12) and a one-hour HS256 JWT stored only
in an HTTP-only cookie. Configure `JWT_SECRET` in `server/.env` with a random
32-byte value; never place it in a `VITE_*` variable. Generate a value locally:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

The local secret is already configured on this checkout. Other checkouts must
set their own secret before starting. Changing the secret signs everyone out.
Use HTTPS in production: cookies are `Secure`, host-only, and use
`SameSite=Strict`. Keep the frontend and API on the same site (for example,
`app.example.com` and `api.example.com`) and set `CLIENT_URL` to the exact frontend
origin. Development remains at http://localhost:5174 with the API on port 5001.
Do not mix `localhost` and `127.0.0.1` in browser URLs.

| Endpoint | Behavior |
| --- | --- |
| `POST /api/auth/register` | Validate name/email/password, hash password, create user and session; 201 |
| `POST /api/auth/login` | Compare hash and create a session; 200 |
| `GET /api/auth/me` | Return current user's safe profile; 200 or 401 |
| `POST /api/auth/logout` | Revoke the current database session and clear the cookie; 204 |

Passwords need at least 12 characters and at most 72 UTF-8 bytes. Email addresses
are normalized and protected by a unique database index. Password hashes and
JWTs are never returned in JSON. Browser fetch requests include credentials;
there are no auth tokens in localStorage or sessionStorage.

Each protected request verifies the token algorithm, signature, issuer,
audience, expiry, live session, and user. Session IDs are hashed in MongoDB.
Expired sessions are rejected immediately even before the TTL index removes
them. Logging out revokes only the current session; replaying its JWT fails.

All agent endpoints require authentication. The server sets `owner` from the
verified user and filters reads, updates, and deletions by both agent ID and
owner. Client-supplied ownership is ignored. Another user's ID returns 404.
**Existing agents without an owner remain in MongoDB but are inaccessible through
the app.** No deletion, automatic claiming, or first-user migration occurs.
Before assigning a legacy agent, back it up, verify its intended owner outside
the app, and explicitly assign that single document to the verified user's ID.

Mutation requests require an exact trusted `Origin`, including command-line
clients (send `Origin: http://localhost:5174`). This protects login and agent
writes against CSRF alongside Strict cookies. CORS permits credentials only for
configured origins. Login and registration share a 20-attempt/15-minute per-IP
limit; its in-memory store must be replaced with a shared limiter before running
multiple API instances. Configure proxy trust narrowly if deploying behind a
reverse proxy; do not blindly trust forwarded client IPs.

Run `npm test --prefix server` and `npm run build`. Tests use the real bcrypt/JWT
code, Express routes, and Mongoose schema validation with in-memory persistence
stubs; they never contact the developer's Atlas database. Live browser/Atlas
verification still requires a reachable MongoDB instance and permitted ports.
For a manual check: register Alice, create an agent, reload, sign out, register
Bob, and confirm Alice's agent is absent and inaccessible by direct URL. Then
log Alice back in and confirm she can still edit and delete her agent.

## Gemini agent execution

Open an owned agent's detail page to chat. Add a personal Gemini key to the
ignored `server/.env`, then restart the backend:

```dotenv
GEMINI_API_KEY=your-personal-key
GEMINI_MODEL=gemini-3.5-flash-lite
```

Never put this key in `client/.env`, a `VITE_*` variable, a URL, or Git. Create/manage
it in [Google AI Studio](https://aistudio.google.com/apikey). The model is
configurable server-side; the default is listed in the
[official model catalog](https://ai.google.dev/gemini-api/docs/models).
Without a key the rest of the app works and chat returns an actionable 503.

`POST /api/agents/:id/chat` accepts `{ messages: [{ role: "user", content: "Hello" }] }`.
Follow-up requests include alternating user/assistant turns and finish with the
new user message. Only an authenticated owner can execute an agent. The server
loads its current saved instructions from MongoDB as `systemInstruction`; it
ignores client-supplied prompts, ownership, keys, or model overrides.

The service uses Node's fetch against Gemini's `generateContent` REST endpoint.
The key travels in the `x-goog-api-key` header. Assistant history is mapped to
Gemini's `model` role. Successful responses return `{ reply, model, truncated }`;
thought parts are excluded. This is instruction-driven text generation, without
external tools or autonomous actions.

```mermaid
sequenceDiagram
    actor User
    participant UI as React AgentChat
    participant API as Express /agents/:id/chat
    participant DB as MongoDB
    participant Gemini
    User->>UI: Send message
    UI->>API: Cookie + conversation messages
    API->>DB: Verify active session and user
    API->>DB: Find agent by ID and authenticated owner
    alt Missing or inaccessible agent
        API-->>UI: 404, without calling Gemini
    else Owned agent
        API->>API: Validate context and acquire user rate/concurrency slot
        API->>Gemini: Saved system instructions + history + server key header
        Gemini-->>API: Generated text or provider error
        API->>API: Sanitize result/error and release slot
        API-->>UI: Reply, or safe error with Retry-After when limited
        UI-->>User: Render reply or restore draft for retry
    end
```

Each user can start 20 calls/minute across their agents and have one in-flight
call. Limits use process memory; multiple API instances require a shared store.
Gemini's own quotas can still return 429, which is surfaced with Retry-After and
a countdown in the UI. The service has a 45-second timeout. Stop/navigation
aborts the browser request and upstream call when the connection closes. Requests
are not automatically retried, avoiding accidental duplicate generations.

Context is capped at 21 messages, 32,000 total characters, 8,000 per user message,
and 12,000 per assistant message. Output is capped at 2,048 tokens and 12,000
characters; truncated replies are identified in the UI. Safety blocks, malformed
responses, missing keys, provider authentication errors, timeouts, and network
failures have safe messages; provider error bodies and keys are never logged or
forwarded. Model output is rendered as text rather than executable HTML.

Chat state lives in the mounted React component. Reloading, leaving the agent,
or choosing New chat clears it; conversations are not stored in MongoDB or
browser storage. Instructions and conversation messages are sent to Google.
The Chat History section remains planned.

Tests exercise real routing, auth, bcrypt/JWT, and schema validation with stubbed
MongoDB persistence and stubbed Gemini fetch responses. No real key or paid call
is needed for `npm test --prefix server`. For a live check, configure the key,
connect Atlas, sign in, create an agent with distinctive instructions, and send
two follow-up messages. Verify that another account cannot access or execute it.
