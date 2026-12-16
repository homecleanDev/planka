# AI Integration Plan: Smart Triage, Reminders and MCP Server

## Context

The team spends a lot of time on ticket housekeeping. Cards arrive through Zoho or the generic webhooks without due dates, labels or the right column, even when the email itself says "needs to be done today". Nobody is reminded about deadlines, and there is no way to ask questions like "what should I work on today?".

This plan adds AI in **two stages**:

- **Stage 1: AI analysis and reminders**
  - A per-project **AI Integration** tab where you pick a provider (Anthropic or OpenAI) and enter an API key.
  - **Smart Triage**: every new card is reviewed automatically. If the card has no due date, the AI sets one. It can also apply existing board labels and move the card to the right column.
  - **Scheduled reminders**: due-soon, overdue and daily-digest notifications, both in-app and by email. These need no AI.
- **Stage 2: MCP server.** Claude (claude.ai, Desktop, Code) and ChatGPT can read and act on Planka as the signed-in user. They authenticate with OAuth 2.1 or with personal access tokens, and access ends as soon as the user is removed.

Decisions already made:
- No new priority field. AI only decides **due date, labels and column (list)**.
- MCP auth is **OAuth plus personal tokens**.
- Reminders are built **in stage 1**.
- The AI tab is visible to **project managers and admins**.
- Smart Triage **posts a visible comment** on the card, authored by a new **"Planka AI" system user** (§1.2a).
- "Move to the most suitable column" is **off by default**.
- Personal access tokens **never expire**. When a user is deleted, every token and OAuth grant they have is **revoked and deleted**, and their MCP access stops immediately (§2.2).

### What exists today (from codebase exploration)

| Area | Current state |
|---|---|
| Server | Sails 1.5, CommonJS, Postgres via `sails-postgresql` with knex migrations in `server/db/migrations/` (`YYYYMMDDHHMMSS_name.js`). Production uses Node 20 in Docker; local Node is v14, which needs an upgrade because the SDKs require Node 18 or later. |
| Card creation | `server/api/helpers/cards/create-one.js` is used by `controllers/cards/create.js`, `controllers/hooks/generic.js` and `controllers/hooks/zoho.js`. The webhooks add members and labels **after** `createOne` returns. |
| Card fields | `name`, `description`, `dueDate`, `cardFields`, plus labels through `CardLabel`. There is no priority. |
| Jobs | No queue or cron library. The only timer is `setInterval` in `api/hooks/watcher/index.js`. Nothing is safe to run on more than one instance. |
| Notifications | `helpers/actions/create-one.js` calls `helpers/notifications/create-one.js`, which sends the socket event and an email through `helpers/utils/send-email.js` and the SMTP hook. Every notification **requires** an `actionId` and a `cardId`, and the email `switch` ignores unknown action types. |
| Auth | `api/hooks/current-user` reads a JWT bearer token, which must have a live `Session` row and a user that isn't deleted. There are no API keys. Deleting a user (`helpers/users/delete-one.js`) soft-deletes them and removes memberships but **leaves Session rows** in place. |
| Secrets | No encryption helper. Zoho OAuth tokens are stored in plaintext in `project.zoho_connection` and **leak through `Project.customToJSON`**. |
| Project settings UI | `client/src/components/ProjectSettingsModal/ProjectSettingsModal.jsx` builds a `panes` array: General, Card, Managers, then Zoho and Generic webhooks (admins only), then Background. Changes are saved through `entryActions.updateCurrentProject` to `PATCH /api/projects/:id`. |

---

# STAGE 1: AI Analysis and Reminders

## 1.1 Foundations

### Secret encryption (new)
- **New file `server/utils/crypto.js`:** `encrypt(plaintext)` and `decrypt(payload)` using AES-256-GCM.
  - The key comes from the new env var `ENCRYPTION_KEY` (32 bytes, base64). If that is missing, it is derived from `SECRET_KEY` with HKDF.
  - The stored format is `v1:<iv>:<tag>:<ciphertext>`, so the key can be rotated later.
- Add `ENCRYPTION_KEY` to `server/.env.sample`, `docker-compose*.yml` and `config/custom.js`.
- *Optional follow-up:* use this to encrypt the Zoho tokens and strip them from `Project.customToJSON`. That fixes an existing leak but is outside this plan's scope.

### Provider abstraction (new, built to take more providers later)
- New directory `server/utils/ai/`:
  - `index.js`: `getProvider(name)` registry, plus `PROVIDERS = { anthropic, openai }`.
  - `providers/anthropic.js`: uses `@anthropic-ai/sdk`. Structured output comes from one tool with `tool_choice` forced, so the result always matches the schema.
  - `providers/openai.js`: uses the `openai` SDK (Responses API) with a strict `json_schema` response format.
  - The shared interface:
    ```js
    generateStructured({ apiKey, model, system, prompt, schema, maxTokens, timeoutMs })
      -> { data, usage: { inputTokens, outputTokens }, model }
    testConnection({ apiKey, model }) -> { ok, error? }
    ```
  - `models.js`: a default model and a suggested-models list per provider. The default is a fast, low-cost tier (for example `claude-haiku-5-5`). The model can be changed in the UI, so new models don't need a code change.
- Add the dependencies `@anthropic-ai/sdk` and `openai` to `server/package.json`.
- Adding another provider later (Gemini, Mistral, Ollama and so on) means one new file in `providers/` plus one enum value.

## 1.2 Data model

**Migration `2026121000000x_create_project_ai_integration_table.js`.** A separate table keeps the key out of `Project` broadcasts.

| column | type | notes |
|---|---|---|
| id | bigint `next_id()` | |
| project_id | bigint, unique, FK | |
| provider | text | `anthropic` or `openai` |
| model | text | null means the provider default |
| api_key_encrypted | text | never returned to clients |
| api_key_last4 | text | for display (`••••abcd`) |
| timezone | text | IANA zone, e.g. `Asia/Manila`. Needed to interpret "today" and "EOD". |
| is_smart_triage_enabled | boolean, default false | |
| triage_options | jsonb | `{ setDueDate: true, applyLabels: true, moveToList: false, onlyIfMissing: true, instructions: "" }` |
| created_by_user_id, created_at, updated_at | | |

**Migration `..._create_ai_triage_job_table.js`.** This is a persistent job queue that doubles as an audit log.

| column | notes |
|---|---|
| id, card_id (FK, cascade), project_id | |
| status | `pending`, `running`, `done`, `skipped` or `failed` |
| run_after | timestamp. It is set to now + 15s so webhook members and labels are already attached. |
| attempts, last_error | up to 3 retries with backoff |
| result | jsonb: raw AI decision, what was applied, reasoning, token usage, model |
| created_at, updated_at | |

**New models:** `server/api/models/ProjectAiIntegration.js` (its `customToJSON` omits `apiKeyEncrypted`) and `AiTriageJob.js`.

`triage_options` also gets `postComment: true` (on by default), which turns the summary comment on or off.

## 1.2a "Planka AI" system user

**Migration `..._add_is_system_to_user_account_table.js`:**
- Adds `user_account.is_system boolean NOT NULL DEFAULT false`.
- Inserts a single system user: `username: 'planka-ai'`, `name: 'Planka AI'`, `email: 'planka-ai@system.local'`, `is_system: true`, `is_admin: false`, no usable password (a random bcrypt hash), and a default robot avatar.
- `down` deletes that user and drops the column.

**Helper `sails.helpers.users.getSystemUser()`:** returns the system user, cached in memory after the first lookup.

**Guards.** The system user must never act like a real account:

| Where | Guard |
|---|---|
| Login (`access-tokens/create.js`), OIDC, `create-access-token-or-challenge.js` | Reject `isSystem` users |
| `users/delete-one.js`, `users/update*` controllers | Not deletable or editable (same protection as the default admin) |
| Users list in the admin Users modal (`controllers/users/index.js`) | Hidden (filter `isSystem: false`) |
| Board/project member pickers, card member pickers, MCP `list_users` | Hidden |
| Personal tokens and OAuth consent | Can't be issued to it |
| `User.customToJSON` | Exposes `isSystem` so the client can render a "bot" badge next to its comments |

**What it is used for:**
- **Smart Triage comments.** After applying changes, `triage-card` posts a comment as Planka AI through `sails.helpers.actions.createOne` (type `COMMENT_CARD`, `user: systemUser`). The comment goes to card subscribers as usual. Example text:
  > 🤖 **Smart Triage**
  > • Due date set to **Mon 8 Dec, 5:00 PM** (email says "needs to be finished today")
  > • Labels added: **Support**, **Billing**
  > • Left in **Inbox**
  > _Edit or remove anything that looks wrong; AI won't overwrite your changes._

  No comment is posted when nothing was changed, or when `postComment` is off.
- **Reminder actions (§1.5).** Planka AI is the actor for `DUE_SOON` and `OVERDUE`. Because of this, **`action.user_id` no longer has to become nullable**, and the client needs no "System actor" special case.

The system user doesn't need board membership. It acts only through server-side helpers that never check membership for the actor. The comment-permission check lives in controllers, not in `actions.createOne`.

## 1.3 Settings API

New controllers in `server/api/controllers/ai-integration/`, with routes in `config/routes.js`:

| Route | Action |
|---|---|
| `GET /api/projects/:projectId/ai-integration` | `show`: returns settings and `hasApiKey`/`apiKeyLast4`, **never the key** |
| `PUT /api/projects/:projectId/ai-integration` | `upsert`: provider, model, apiKey (write-only; omit it to keep the current key), timezone, toggles, options |
| `DELETE /api/projects/:projectId/ai-integration` | `delete`: removes the settings and the key |
| `POST /api/projects/:projectId/ai-integration/test` | `test`: calls `testConnection` with the given or stored key |
| `POST /api/cards/:cardId/ai-triage` | `run`: re-runs triage on demand (requires board editor) |

- **Authorization:** `sails.helpers.users.isProjectManager(user.id, projectId)` or `user.isAdmin`. Follow the controller pattern in `controllers/projects/update.js`: inputs and exits, a module-level `Errors` map, and `throw Errors.X`.
- Changes are broadcast to `project:<id>` without the key, so other managers see them live.

## 1.4 Smart Triage worker

**Enqueue point.** At the end of `server/api/helpers/cards/create-one.js`, just before `return card;`, insert an `AiTriageJob` (`pending`, `run_after = now + 15s`), but only if the project has triage enabled.
- Add an input `skipAiTriage` (default false) so duplication and import paths can opt out.
- Pass it from `helpers/cards/duplicate-one.js`, because duplicated cards should not be re-triaged.

**Worker hook `server/api/hooks/ai-worker/index.js`**, modeled on `hooks/watcher`:
- It polls every 5s with `setInterval`.
- It claims jobs atomically with
  `UPDATE ai_triage_job SET status='running' ... WHERE id IN (SELECT id ... WHERE status='pending' AND run_after<=now() ORDER BY run_after LIMIT 5 FOR UPDATE SKIP LOCKED) RETURNING *`.
  This makes it safe to run several instances.
- It runs `sails.helpers.ai.triageCard(job)` with a concurrency of 5. Jobs stuck in `running` for more than 5 minutes are put back to `pending`.

**`server/api/helpers/ai/triage-card.js`:**
1. **Load data.** Load the card, list, board, project and integration. Skip the job (`skipped`) if the integration is disabled, the card was deleted, or everything is already set and `onlyIfMissing` is on.
2. **Build context.** Include:
   - the card name, plus the description trimmed to about 8k characters (this is the Zoho or webhook email body);
   - the card's creation timestamp, and "now" in the project timezone with the weekday;
   - the board's lists (`id`, `name`, `position`) and the board's labels (`id`, `name`, `color`);
   - the card's existing labels and due date;
   - the project's custom `instructions`, such as "Urgent = same day by 5pm, default SLA 3 business days".
3. **Call the model.** The schema is:
   ```json
   { "dueDate": "ISO-8601 | null", "dueDateReason": "string",
     "labelIds": ["string"], "listId": "string | null",
     "summary": "string", "confidence": "number 0-1" }
   ```
4. **Check the output before applying it.** Never trust IDs from the model:
   - `dueDate` must parse, and is ignored if more than 1 day in the past. It is only applied if the card has no due date.
   - `labelIds` are intersected with the board's label IDs. Labels are only added, never removed.
   - `listId` must belong to the same board, and is only used if `moveToList` is enabled and the list differs from the current one.
5. **Apply the changes** with the existing helpers so sockets and actions behave normally:
   - `sails.helpers.cards.updateOne.with({ record, values: { dueDate, list, position }, board, list })` (the card goes to the top of the target list);
   - `sails.helpers.cardLabels.createOne(...).intercept('labelAlreadyInCard', ...)`.
6. **Record the result.** Store the decision and what was applied in `job.result`. Post the Planka AI summary comment (§1.2a), which appears live in the card's activity through the normal socket broadcast.

**Prompt-injection safety.** Card text is wrapped as untrusted data in the system prompt. The model has no tools other than the forced output schema, and server-side validation ensures it can only change the due date, labels and list of *this* card.

**Failure handling.** Provider errors (bad key, rate limit, timeout) are retried 3 times with backoff and then marked `failed`. A failed job never blocks card creation. A 401 from the provider records `lastError` on the integration, which appears in the settings tab ("API key rejected on Dec 8").

## 1.5 Scheduled reminders (no AI)

**Hook `server/api/hooks/reminder-scheduler/index.js`.** It ticks every 5 minutes and uses `pg_try_advisory_lock(<const>)` so only one instance does the work.

**Migration `..._create_card_reminder_table.js`:** `(card_id, user_id, type, due_date_snapshot, sent_at)` with a unique index on `(card_id, user_id, type, due_date_snapshot)`. This deduplicates reminders. If the due date changes, a reminder fires again for the new date.

**Reminder types:**
- `due_soon`: the due date falls within the next `REMINDER_DUE_SOON_HOURS` (default 24).
- `overdue`: the due date has passed. This is sent once, then repeated in the daily digest.
- **Daily digest email:** sent once a day at `REMINDER_DIGEST_HOUR` (default 08:00 in `DEFAULT_TIMEZONE`). It lists the user's overdue cards, cards due today and cards due this week.
- *High-priority reminders are dropped, since there is no priority field.*

**Recipients:** card members. If a card has no members, its subscribers are used instead. Recipients must still be board members, checked with `users.isBoardMember`, and deleted users are skipped automatically.

**In-app delivery:**
- Add `DUE_SOON` and `OVERDUE` to `Action.Types` in `api/models/Action.js`. The Planka AI system user is the actor, so no schema change is needed. Add rendering for the two new types in `client/src/components/Activities` and `Notifications`.
- Create them through `sails.helpers.actions.createOne` with `withSubscriptions: false` and `notifyUserIds`.
- Add email `case`s for both types in `helpers/notifications/create-one.js`.

**Digest:** new helper `helpers/utils/send-digest-email.js`, which uses the existing `send-email.js`.

**User opt-out:** a migration adds `user_account.reminder_settings` jsonb (`{ dueSoon: true, overdue: true, dailyDigest: true }`). This is shown as three toggles in the existing **Preferences** tab of the User Settings modal (`UserSettingsModal/PreferencesPane.jsx`).

## 1.6 Client: AI Integration tab

- **New component** `client/src/components/ProjectSettingsModal/AiIntegrationPane/AiIntegrationPane.jsx` with `index.js` and a `.module.scss` file. It contains:
  - **Provider:** a dropdown with Anthropic and OpenAI.
  - **Model:** a dropdown of suggested models plus free text.
  - **API key:** a password field. When a key is stored it shows `••••abcd` with **Replace** and **Remove** buttons.
  - A **Test connection** button.
  - **Timezone:** an IANA dropdown that defaults to the browser's zone.
  - A toggle, **Smart Triage: automatically review new cards**. Its help text: *"When a card is created (manually or via webhook), AI reads it and fills in what's missing."* It has these sub-options:
    - ☑ Set a due date when missing
    - ☑ Apply matching board labels
    - ☐ Move the card to the most suitable column
    - Custom instructions (textarea), for example SLA rules or label meanings
  - A **Recent activity** list showing the last 10 triage jobs with their status and summary, served by `GET .../ai-integration` with `?include=jobs`.
- **Wiring in `ProjectSettingsModal.jsx`:** when `canEditProject || isAdmin`, insert `{ menuItem: t('common.aiIntegration'), render: … }` right after **Managers**. Shift the splice indexes of the Zoho and Generic tabs by one.
- **State:** the key must never be stored in redux-orm `Project`, so the tab gets its own slice:
  - `client/src/api/ai-integration.js` (`socket.get/put/delete/post`)
  - `actions/ai-integration.js`, `entry-actions/ai-integration.js`, `sagas/core/services/ai-integration.js` and watchers, following the projects saga pattern
  - a small reducer in `client/src/reducers/` (not an ORM model)
- **Smart Triage sub-option:** ☑ Post a summary comment as "Planka AI".
- **Card modal (small addition):** add a **Re-run AI triage** action to the card actions menu. Comments from Planka AI show a small "bot" badge (based on `user.isSystem`).
- **Translations:** add strings to `client/src/locales/en/core.js`. The tab label is "AI Integration".

## 1.7 Stage 1 tests and verification

**Mocha tests** (`server/test/...`):
- `utils/crypto.test.js`: round trip, and that tampered data fails.
- Output checks in `triage-card` with a mocked provider:
  - hallucinated label or list IDs are dropped;
  - an existing due date is kept;
  - "finish today" is turned into today in the project timezone.
- Reminder deduplication and how it reacts to a changed due date.
- Controller authorization: a non-manager gets 404 or 403, and the key never appears in responses.

**Manual test:**
1. Set up the AI tab with a real Anthropic key, run **Test connection**, and enable Smart Triage.
2. Post to `/hook/generic/:token` with a body containing "please finish this today". Within about 20 seconds the card should get today's due date and the right labels, and the AI note should appear live.
3. Repeat with OpenAI.
4. Set a card's due date to 1 hour from now. On the next scheduler tick, the card's members should get an in-app notification and an email (use MailHog or Mailpit locally).

---

# STAGE 2: MCP Server

## 2.1 Transport and mounting

- Add the dependencies `@modelcontextprotocol/sdk` (it ships a CommonJS build) and `zod`.
- The endpoint is **`POST|GET|DELETE /mcp`** using **Streamable HTTP in stateless mode** (`StreamableHTTPServerTransport` with `sessionIdGenerator: undefined`), with a fresh `McpServer` per request. This scales horizontally and needs no sticky sessions.
- It is mounted as Express middleware in `server/config/http.js` (Sails exposes the Express middleware order), *before* the Sails router. Sails policies and the `current-user` hook therefore don't interfere: our MCP middleware authenticates on its own.
- Set CORS for `/mcp`, `/.well-known/*` and `/oauth/*`, and expose `Mcp-Session-Id` and `WWW-Authenticate`.
- Add a global kill switch, the env var `MCP_ENABLED` (default true).

## 2.2 Authentication

Two kinds of credential resolve to the **same identity check**:

### A. Personal access tokens (Claude Desktop, Claude Code, Cursor and similar)
- **Migration `..._create_personal_access_token_table.js`:** `id`, `user_id` (FK, `ON DELETE CASCADE`), `name`, `token_hash` (sha256, unique), `prefix_last4`, `scopes` (text[]: `read`, `write`), `last_used_at`, `created_at`. **No expiry.** Tokens stay valid until the user revokes them or the user is deleted. Revoking a token deletes its row.
- The token format is `plk_<base62 40>`. It is shown **once** when created, and only its hash is stored.
- **API** (`controllers/personal-access-tokens/`):
  - `GET /api/users/me/personal-access-tokens`
  - `POST` (create, returns the plaintext once)
  - `DELETE /:id`
  - Admins can also list and revoke tokens for any user: `GET/DELETE /api/users/:userId/personal-access-tokens`.

### B. OAuth 2.1 authorization server (claude.ai custom connectors, ChatGPT connectors)
- This uses the MCP SDK's `mcpAuthRouter({ provider, issuerUrl: BASE_URL, scopesSupported: ['read','write'] })`, mounted in `config/http.js`. That provides:
  - `/.well-known/oauth-authorization-server` (RFC 8414) and `/.well-known/oauth-protected-resource` (RFC 9728);
  - `/oauth/register` (Dynamic Client Registration, RFC 7591), `/oauth/authorize`, `/oauth/token` (authorization code with **PKCE S256**, refresh-token **rotation**) and `/oauth/revoke`.
- A custom `OAuthServerProvider` is backed by Planka tables. New migrations:
  - `oauth_client`: `client_id`, hashed `client_secret` (nullable for public clients), `redirect_uris`, `client_name`, `created_at`.
  - `oauth_authorization_code`: hashed code, client, user, `code_challenge`, scopes, `resource`, `redirect_uri`, `expires_at` (10 minutes), `used_at`.
  - `oauth_grant`: one per user and client. It has `user_id`, `client_id`, `scopes`, hashed access token (1h expiry), hashed refresh token (30d, rotating), `revoked_at` and `last_used_at`.
- **Consent flow:**
  1. `provider.authorize()` redirects to the React route **`/oauth/consent?request=<signed JWT of params>`**.
  2. The page requires a normal Planka login, so password, 2FA and OIDC all apply automatically. It shows "**Claude** wants to read [and modify] your Planka boards", with Allow and Deny buttons.
  3. Allow calls `POST /api/oauth/consent` (authenticated with the normal session), which issues the code and redirects back to the client.
- Requests without a valid token get **401** with `WWW-Authenticate: Bearer resource_metadata="<BASE_URL>/.well-known/oauth-protected-resource"`, so clients can discover the auth server.
- The `BASE_URL` must be public HTTPS for claude.ai and ChatGPT. This goes in the docs.

### Per-request identity check (`server/mcp/auth.js`)
Every MCP request goes through these steps. Nothing is cached across requests.
1. Hash the bearer token, then look it up as a PAT (prefix `plk_`) or an OAuth access token.
2. Reject it if it is revoked, expired or unknown.
3. Run `sails.helpers.users.getOne(userId)`, which filters `deletedAt: null`. **A deleted user stops working immediately, even if a token row survived.**
4. Update `last_used_at`, throttled to once a minute. Build `ctx = { user, scopes, tokenId, clientName }`.

### Revocation when a user is removed (explicit, as well as the check above)
- In `server/api/helpers/users/delete-one.js`, inside the same flow that already destroys memberships:
  - **hard-delete** all of the user's personal access tokens, OAuth grants and pending authorization codes (`PersonalAccessToken.destroy({ userId })`, `OauthGrant.destroy({ userId })`, `OauthAuthorizationCode.destroy({ userId })`);
  - **also soft-delete their `Session` rows and kick their sockets**, which fixes an existing gap.
- Users are soft-deleted (`deletedAt`), so the FK cascade doesn't fire. The explicit destroy above is what removes the tokens. The per-request `users.getOne` check is a second safety net.
- A deleted user's next MCP call gets **401**, and claude.ai or ChatGPT show the connector as disconnected.
- In `helpers/users/update-one.js`, a **password change** revokes OAuth grants (the user reconnects through consent). Personal tokens are **kept**, since they don't expire and are managed explicitly in the UI.
- **Removal from a board or project** needs no token change. Every tool checks access **at call time** against current `BoardMembership` and `ProjectManager` rows, so access disappears immediately.

## 2.3 Access control layer (`server/mcp/access.js`)

Reuse the existing helpers: `users.getManagerProjectIds`, `users.getMembershipBoardIds`, `users.isBoardMember`, `users.isProjectManager`, `boardMemberships` (role `editor` or `viewer`, `canComment`) and `projects.getBoardIds`.

| Function | Rule |
|---|---|
| `getAccessibleBoardIds(user)` | Boards the user is a member of, plus every board in projects they manage. This matches what the Planka UI shows. **There is no admin bypass**: `isAdmin` grants nothing extra over MCP. |
| `assertCanReadBoard(user, boardId)` | 404-style error if the board is not accessible |
| `assertCanEditBoard(user, boardId)` | Requires the editor role, or project manager |
| `assertCanComment(user, boardId)` | Editor, or viewer with `canComment` |
| `assertScope(ctx, 'write')` | Every write tool needs the `write` scope |

The webhook and AI settings are **not** exposed through MCP, because they contain secrets.

## 2.4 Tools (`server/mcp/tools/*.js`)

Each tool file exports `{ name, description, inputSchema (zod), annotations, handler(ctx, args) }`. A registry in `server/mcp/server.js` registers them all.
- Handlers call the **same `sails.helpers.*`** as the REST controllers, so socket broadcasts, actions, notifications and webhooks behave the same.
- Outputs are compact JSON (`structuredContent` plus a text summary). Each result includes a `url` (`${BASE_URL}/cards/:id`) and is paginated with `limit` (default 50, max 200) and `cursor`.
- Dates are ISO strings, and responses include the user's "now" for relative reasoning.

**Read tools** (`readOnlyHint: true`):

| Tool | Purpose |
|---|---|
| `whoami` | Current user, accessible projects, token scopes |
| `list_projects` | Projects the user manages or has boards in |
| `get_project` | Project details, boards, managers |
| `list_boards` | Optionally filtered by `projectId` |
| `get_board` | Lists (columns), labels, members and roles, card counts per list |
| `list_lists` | The columns of a board |
| `list_labels` | Board labels |
| `list_board_members` | Members with their roles |
| `list_cards` | Filters: `boardId`, `listId`, `labelIds`, `memberUserIds`, `assignedToMe`, `dueBefore`, `dueAfter`, `overdue`, `hasDueDate`, `query`, `createdAfter`, `sort` (dueDate, createdAt, position) |
| `search_cards` | Full-text search on name and description across every accessible board |
| `get_card` | Full card: description, labels, members, custom fields, tasks, attachment metadata, the last N comments, triage note |
| `list_card_comments` | Paginated |
| `list_card_activity` | Card actions (history) |
| `list_card_tasks` | Checklist items |
| `get_my_work` | The user's assigned cards grouped into overdue, due today, due this week, no due date |
| `get_upcoming_deadlines` | `days` (default 7), scope `me`, `board` or `project` |
| `get_overdue_cards` | Scope `me`, `board` or `project` |
| `suggest_today_focus` | A ranked list (overdue, then due today, then due soon, then recently created) with reasons, so the model can answer "what should I prioritise today?" |
| `list_notifications` | Unread notifications |
| `list_users` | Users visible to the caller (fellow board members), used to resolve "assign to Maria" |

**Write tools** (`write` scope; `destructiveHint` where it applies):

| Tool | Notes |
|---|---|
| `create_card` | `listId`, `name`, `description`, `dueDate`, `labelIds`, `memberUserIds`, `position` (top or bottom). Triggers Smart Triage if enabled. |
| `update_card` | name, description, dueDate (or null), custom card fields |
| `move_card` | To another list or board, with a position |
| `duplicate_card` | |
| `delete_card` | destructive |
| `add_card_label` / `remove_card_label` | |
| `add_card_member` / `remove_card_member` | The member must be on the board |
| `subscribe_card` / `unsubscribe_card` | |
| `add_comment` / `update_comment` / `delete_comment` | Users may only edit or delete their own comments, same rule as the API |
| `create_task` / `update_task` / `delete_task` | Includes toggling completion |
| `create_label` / `update_label` | Board editor |
| `create_list` / `update_list` (rename, reorder) | Board editor |
| `mark_notifications_read` | |
| `run_ai_triage` | Re-run Smart Triage on a card (only if the project has it enabled) |

*Not exposed:* creating or deleting projects or boards, managing users, webhook or AI settings, attachment uploads. These can be added later.

**Optional MCP prompts:** `daily_planning` and `weekly_review`, prebuilt prompts that call `get_my_work` and `get_upcoming_deadlines`.

## 2.5 Hardening

- **Rate limit:** 60 requests per minute per token, in memory per instance (env configurable).
- **Audit log:** each MCP tool call is logged through winston (`userId`, `tokenId`, `tool`, success, ms), with no argument bodies. Optionally, write actions also record a `via: 'mcp'` marker.
- Long text fields are truncated in list outputs, while `get_card` returns the full text.
- Input IDs are validated with `/^[0-9]+$/`, same as the controllers.

## 2.6 Client UI

- **User Settings modal: new "AI Assistants" tab**, available to **every user** (not only admins).
  - **Location:** the avatar menu → **Settings** opens `client/src/components/UserSettingsModal/UserSettingsModal.jsx`. Its tabs become **Account | Preferences | AI Assistants | About Planka**, with the new tab between Preferences and About Planka.
  - **New component:** `client/src/components/UserSettingsModal/AiAssistantsPane/` (`AiAssistantsPane.jsx`, `TokenCreateStep.jsx`, `index.js`, `.module.scss`).
  - The modal is `size="small"`, so the setup instructions are a collapsed **Accordion**, one section per client. Creating a token uses a popup step, like the existing `*EditStep` components.
  - The stage-1 reminder opt-outs (§1.5) go in the existing **Preferences** tab, next to "Subscribe to own cards".
  - It contains:
  - The MCP server URL with a copy button.
  - Setup snippets for claude.ai (Settings → Connectors → Add custom connector), ChatGPT (connectors / developer mode), Claude Desktop and Claude Code (`claude mcp add --transport http planka <url> --header "Authorization: Bearer plk_..."`), and Cursor.
  - Personal access tokens: create with a name and scopes, see the token once, list with last used and revoke.
  - Connected OAuth apps (client name, scopes, last used) with **Disconnect**.
- **Admin Users modal:** a per-user "Revoke all AI/API access" action.
- **New route and page `/oauth/consent`** (`client/src/components/OAuthConsent/`). It reuses the login redirect so the user can log in, including 2FA, and come back.

## 2.7 Stage 2 tests and verification

**Mocha tests:**
- **PAT:** create, use, revoke. A revoked token gets 401.
- **Deleted user:** a token is rejected right after `users.deleteOne`, the user's PAT, OAuth grant and authorization code rows are **gone** from the database, and their sessions are soft-deleted.
- **System user:** Planka AI can't log in, can't be deleted, and doesn't appear in user or member lists.
- **Board removal:** after `boardMemberships.deleteOne`, `get_board` returns not found.
- **Scopes:** a read-scoped token calling `create_card` is rejected.
- **OAuth:** a full PKCE flow (register, authorize, consent, token, refresh rotation, reuse of an old refresh token fails), and a wrong `code_verifier` fails.

**Manual test:**
1. Run `npx @modelcontextprotocol/inspector`, connect to `http://localhost:1337/mcp` with a PAT, and call every tool.
2. Run `claude mcp add --transport http planka …` and ask "what's overdue for me?".
3. Expose the server with a public HTTPS tunnel and add it as a custom connector in claude.ai. Complete the OAuth consent, then ask "which tasks should I prioritise today?".
4. Do the same in ChatGPT.
5. Delete the user as admin. The next connector call fails with 401.

---

# Delivery breakdown

| Step | Contents |
|---|---|
| **1a** | Crypto util, provider abstraction, `project_ai_integration` table, Planka AI system user and guards, settings API and AI Integration tab with Test connection |
| **1b** | Triage job table, worker hook, `triage-card` helper, enqueue in `cards/create-one`, Planka AI summary comment, re-run action |
| **1c** | Reminder scheduler, `card_reminder` table, system actions with emails, daily digest, user opt-outs |
| **2a** | PAT tables, API and UI, `server/mcp/auth.js`, revocation on user delete and password change (including the Session fix) |
| **2b** | `/mcp` transport, access layer, read tools |
| **2c** | Write tools, rate limit, audit log |
| **2d** | OAuth 2.1 (SDK auth router, custom provider, consent page), connected apps UI, connector docs |

**Critical files to change:**
- `server/api/helpers/cards/create-one.js` and `duplicate-one.js`
- `server/api/helpers/users/delete-one.js` and `update-one.js`
- `server/api/helpers/notifications/create-one.js`
- `server/api/models/Action.js`
- `server/config/routes.js`, `policies.js`, `http.js`, `custom.js`
- `server/package.json`
- `client/src/components/ProjectSettingsModal/ProjectSettingsModal.jsx`
- the user Settings modal and `client/src/locales/en/core.js`

**New env vars:** `ENCRYPTION_KEY`, `MCP_ENABLED`, `MCP_RATE_LIMIT_PER_MIN`, `REMINDER_DUE_SOON_HOURS`, `REMINDER_DIGEST_HOUR`, `DEFAULT_TIMEZONE`.

**Prerequisite:** local Node must be 20 or later (it is v14 today), because the Anthropic, OpenAI and MCP SDKs need Node 18 or later. Docker already uses `node:20-alpine`.

# Resolved
- **Every user**, not just admins, can set up MCP for themselves, through a personal token or an OAuth connector.
- MCP shows each user **only the projects they manage or the boards they belong to**, the same as the web app. Admins get no extra visibility.
- Smart Triage posts a comment as the **Planka AI** system user, which is also the actor for reminders.
- "Move to column" is off by default.
- Personal tokens have no expiry. Deleting a user hard-deletes all of their tokens and grants, and MCP access stops immediately.

---

# Implementation notes: Stage 1 (done)

Places where the build differs from the plan above:

- **No `onlyIfMissing` option.**
  - Due dates are only ever set when the card has none.
  - Labels are only ever added, never removed.
- **AI tab state** lives in the `AiIntegrationPane` component and is loaded from `GET /api/projects/:id/ai-integration` when the tab opens. This matches how `ZohoWebhookPane` calls the API. There is no redux slice, so the API key can never end up in the store.
- **Reminders and digest without advisory locks.** Deduplication is done in the database instead, which is still safe with several instances:
  - reminders use `INSERT … ON CONFLICT DO NOTHING` on `card_reminder`;
  - digests use an atomic `UPDATE user_account SET last_digest_sent_at …`.
- **Overdue reminders** go out only for cards that became overdue in the last 48 hours, so the first deploy doesn't send a burst of old reminders. The digest lists overdue cards from the last 30 days.
- **Smart Triage comments** are posted with `withSubscriptions: false`. They show up in the card's activity, but subscribers get no notification or email for them.
- **System user:** `planka-ai@system.local` / `planka_ai`, created by a migration.
  - It has no password, and the current-user hook, password login and `create-access-token-or-challenge` all refuse to sign it in.
  - Users still receive it from `GET /api/users`, so its comments can be rendered. The client's `User.getOrderedUndeletedQuerySet()` hides it from every picker and from the Users modal.
- **Column name:** the API key's last-4 column is `api_key_last_4`, because knex's `wrapIdentifier` snake-cases names.
- **New env vars:** `ENCRYPTION_KEY`, `REMINDERS_ENABLED`, `REMINDER_DUE_SOON_HOURS`, `REMINDER_DIGEST_HOUR` and `DEFAULT_TIMEZONE` (documented in `server/.env.sample`).

---

# Implementation notes: Stage 2, MCP (done)

**Endpoint and transport**
- `POST {BASE_URL}/mcp` uses Streamable HTTP in stateless mode, with a fresh `McpServer` per request (`server/mcp/`).
- It is mounted as the first Express middleware in `config/http.js`, before Sails' body parser and router.

**Authentication**
- `Authorization: Bearer <token>` takes either a personal access token (`plk_…`) or an OAuth access token (`plka_…`).
- Both are resolved through `sails.helpers.apiTokens.resolve`, which re-checks the token row and the user (`deletedAt`) on every request.

**OAuth 2.1** (the MCP SDK's `mcpAuthRouter` with a DB-backed provider, `server/mcp/oauth-provider.js`)
- Endpoints: `/.well-known/oauth-authorization-server`, `/.well-known/oauth-protected-resource/mcp`, `/register` (dynamic client registration), `/authorize`, `/token`, `/revoke`.
- `/authorize` redirects to the web client's `/oauth/consent` page. The parameters travel as a signed JWT valid for 10 minutes.
- The consent page sits behind the normal login. If the user is logged out, they're sent back to it after signing in.
- Authorization codes are single-use and expire after 10 minutes, and PKCE S256 is checked by the SDK.
- Access tokens last 1 hour. Refresh tokens last 30 days and rotate on every use; an old refresh token is rejected.
- Client secrets for confidential clients are stored encrypted and never expire.
- OAuth needs `BASE_URL` to be HTTPS, except on localhost. If it isn't, OAuth is switched off with a warning and personal tokens keep working.

**Personal tokens also work on the REST API**
- The current-user hook accepts personal and OAuth tokens on `/api/*`.
- Read-only tokens are limited to GET requests.
- API tokens can never reach account-security or token-management endpoints (password, email, username, 2FA, impersonation, access tokens, personal tokens, OAuth grants, OAuth consent), nor change users or groups.

**Tools: 38 in total**
- Reads use the access layer, which follows the same rules as the web app with no admin bypass.
- Writes go through the REST controllers in-process (`sails.request`), so permissions, socket updates, activity and notifications behave exactly like the web app.
- Read-only tokens see only the read tools.
- There are two prompts, `daily_planning` and `weekly_review`.

**Revocation**
- **User deleted:** personal tokens, OAuth grants and pending codes are hard-deleted, login sessions are soft-deleted, and the user's sockets get `logout`.
- **Password changed:** OAuth grants are deleted; personal tokens are kept.
- **Admin action:** `DELETE /api/users/:id/api-access` ("Revoke AI/API access" in the Users modal) deletes all of a user's tokens and grants.
- **Removed from a board or project:** access ends on the next tool call.

**UI**
- User Settings → **AI Assistants** shows the MCP URL with copy, setup guides for Claude, ChatGPT, Claude Code and Cursor, connected apps with Disconnect, and personal tokens (create, shown once, revoke).
- There's a consent page at `/oauth/consent`. It is exempt from the "set up 2FA" redirect, so a connector authorization isn't interrupted.

**Rate limiting and logging**
- Rate limit: `MCP_RATE_LIMIT_PER_MIN` (default 120) per token, counted in memory on each server instance.
- Each tool call is logged with user, token type and ID, result and duration. Arguments aren't logged.

**Dev setup:** `CLIENT_URL` is where the consent page is served from; it defaults to `http://localhost:3000` in development and `BASE_URL` in production.
