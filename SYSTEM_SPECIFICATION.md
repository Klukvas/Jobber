# Cursopus - System Specification

> **Read Appendix I first for anything pipeline-related.** Sections 1–10 are the
> historical record and still describe the phase-based board, the `status` enum
> and the whole-row job update in places. Appendix I — "Current Implementation
> (October 2026)" — states what the code actually does for the pipeline model,
> the applied date, field-scoped PATCH, analytics, document autosave, paging and
> cache keys, and wins wherever the two disagree.

## Document Purpose

This document describes the complete architecture, features, and business logic of the Cursopus system—a job application tracking platform. It serves as the canonical reference for understanding how the system works without reading code.

**Audience:** Engineers, product managers, architects, and stakeholders

**Last Updated:** September 8, 2026 (Account profile read endpoint, comment editing,
the presign/finalize resume upload contract and its plan-limit enforcement,
`company_id` job filtering, and in-app support availability. Previously: August
3, 2026 — Permanent Architectural Merge, jobs and applications unified into a
single Job entity with pipeline status, migration 000034.)

---

## 1️⃣ System Overview

### Problem Statement

Job seekers apply to multiple positions across different companies and struggle to:
- Track application status across many job postings
- Remember which resume version was submitted
- Monitor progress through interview stages
- Maintain notes and reminders for follow-ups
- Visualize their application pipeline

### Solution

Cursopus is a **job application tracking platform** that provides centralized management of:
- Job postings from multiple companies
- Multiple resume versions
- Applications linking jobs and resumes
- Customizable application stages
- Timeline of application progress
- Comments and notes
- Reminders for follow-ups

### Users

**Primary User:** Individual job seekers managing their own application process

**Use Cases:**
- Track 10-100+ concurrent job applications
- Manage multiple resume versions (general, technical, managerial)
- Follow applications through multi-stage interview processes
- Set reminders for follow-ups, deadlines, and interviews
- Review historical timeline of each application

### High-Level Product Goals

1. **Single Source of Truth:** All application data in one place
2. **Visibility:** Clear view of where each application stands
3. **Organization:** Structured data vs. spreadsheet chaos
4. **Reminders:** Never miss follow-ups or deadlines
5. **History:** Audit trail of what happened and when

### Core Principles

#### Backend-First Architecture
- Backend owns all business logic
- Frontend is a thin presentation layer
- No computed state in frontend
- Backend provides derived fields (e.g., `stage_name`, not just `stage_id`)

#### State vs History Separation
- Entities represent **current state** (e.g., `current_stage_id`)
- Stages/comments represent **historical record** (what happened)
- State is never derived from history
- Backend always knows "what is," frontend never computes it

#### Modular Monolith
- Clean domain boundaries (applications, jobs, companies, resumes)
- Hexagonal architecture (ports/adapters)
- Repository pattern for data access
- Service layer for business logic
- Handler layer for HTTP

#### Data Ownership
- All data scoped to `user_id`
- Multi-tenancy at application level
- Users see only their own data

---

## 2️⃣ Domain Map

### Core Domains

#### Authentication (`modules/auth`)
**Responsibility:** User registration, login, JWT token management

**Boundaries:**
- Owns user credentials
- Manages access/refresh tokens
- Handles token rotation and revocation

**What It Owns:**
- User accounts
- Password hashing
- JWT tokens
- Refresh token storage

---

#### Companies (`modules/companies`)
**Responsibility:** Company information for job postings with aggregated statistics

**Boundaries:**
- Independent entity (can exist without jobs)
- Referenced by jobs (optional)
- User-scoped (user can track companies before applying)
- Provides enriched DTOs with application statistics

**What It Owns:**
- Company name
- Company location
- Company notes

**What It Computes (Derived Fields):**
- Applications count (total and active)
- Last activity timestamp (from applications, stages, comments)
- Derived status (idle, active, interviewing)

---

#### Jobs (`modules/jobs`) **[CORE AGGREGATE]**
**Responsibility:** Job posting details with unified application pipeline management

**Boundaries:**
- Can reference a company (optional)
- Owns application stages (replaces `job_stages` table; renamed from `application_stages`)
- Owns stage templates (reusable definitions)
- Owns current state and application history

**What It Owns:**
- Job title (required)
- Job source (LinkedIn, Indeed, etc.)
- Job URL
- Job-specific notes
- Optional company association
- Pipeline status: `'saved'` (wishlist) | `'applied'` | `'on_hold'` | `'offer'` | `'rejected'` | `'archived'` (default: `'saved'`)
- Applied date (`applied_at`, null if saved; server-stamped when transitioning out of 'saved', cleared on return to 'saved')
- Resume association (one of `resume_id` XOR `resume_builder_id`, not both)
- Current stage pointer (`current_stage_id`, nullable)
- Favorite flag (`is_favorite`)

---

#### Resumes (`modules/resumes`)
**Responsibility:** Resume version management

**Boundaries:**
- Independent entity
- Referenced by applications
- Can have multiple versions per user
- Has `is_active` flag for version management

**What It Owns:**
- Resume title (e.g., "Software Engineer - Technical")
- File URL (link to PDF/document)
- Active status

---

#### Comments (`modules/comments`)
**Responsibility:** Notes and comments on jobs and stages

**Boundaries:**
- Scoped to jobs
- Can be job-level or stage-level
- Belongs to a specific job (always)
- Optionally linked to a job_stage

**What It Owns:**
- Comment content
- Job association (required)
- Stage association (optional)
- Timestamp

---

#### Reminders (`modules/reminders`)
**Responsibility:** Future notifications and follow-ups

**Boundaries:**
- Scoped to jobs
- Optionally linked to job_stages
- Has `is_done` flag for completion tracking
- Time-based trigger (`remind_at`)

**What It Owns:**
- Reminder message
- Reminder timestamp
- Completion status
- Application/stage association

---

#### Tags (`modules/tags`)
**Responsibility:** Categorization and filtering

**Boundaries:**
- User-defined labels
- Polymorphic relations (can tag applications, jobs, companies)
- Optional color coding

**What It Owns:**
- Tag name
- Tag color
- Tag relations to entities

---

## 3️⃣ Core Entities

### User

**Purpose:** Represents a registered user of the system

**Key Fields:**
- `id` (UUID)
- `email` (unique)
- `name`
- `password_hash`
- `locale` (for internationalization)

**Relationships:**
- Has many: companies, jobs, resumes, applications, stage templates, tags, comments, reminders

**Ownership Rules:**
- All data in the system is scoped to user
- Users cannot see other users' data
- User deletion cascades to all owned entities

---

### Company

**Purpose:** Represents a company that posts jobs

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `name` (required)
- `location` (optional)
- `notes` (optional)

**Relationships:**
- Belongs to: User
- Has many: Jobs (optional - company can exist without jobs)

**Ownership Rules:**
- User can create companies proactively (before applying)
- Jobs can reference company or be standalone
- Company deletion sets `job.company_id` to null

---

### Job

**Purpose:** Represents a job posting

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `company_id` (optional FK)
- `title` (required)
- `source` (e.g., "LinkedIn", "Company Website")
- `url` (link to posting)
- `notes`
- `board_column` (pipeline stage: `wishlist` | `applied` | `interview` | `offer` | `rejected`, default: `wishlist`)

**Relationships:**
- Belongs to: User
- Belongs to: Company (optional)
- Has many: Applications

**Ownership Rules:**
- Can exist without company
- Referenced by applications (required)
- Job deletion cascades to applications

---

### Resume

**Purpose:** Represents a version of user's resume

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `title` (e.g., "Technical Resume", "Managerial Resume")
- `file_url` (link to document)
- `is_active` (version control flag)

**Relationships:**
- Belongs to: User
- Has many: Applications

**Ownership Rules:**
- Users can have multiple resume versions
- Applications reference specific resume version
- Resume deletion restricted if referenced by applications

---

### Job **[CORE AGGREGATE ROOT]** (Merged: formerly "Job" + "Application")

**Purpose:** Unified entity representing both a saved job and a submitted application in a single pipeline

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `company_id` (optional FK)
- `title` (required)
- `source` (e.g., "LinkedIn")
- `url` (job posting link)
- `notes` (optional user notes)
- `is_favorite` (boolean)
- `status` ("saved" | "applied" | "on_hold" | "offer" | "rejected" | "archived", default: "saved")
- `applied_at` (nullable timestamp; null = saved/wishlist; IS NOT NULL ↔ "is an application")
- `resume_id` (nullable FK to resumes)
- `resume_builder_id` (nullable FK to resume_builders)
- `current_stage_id` (nullable FK to job_stages)

**Relationships:**
- Belongs to: User, Company (optional)
- Has many: Job stages (formerly `application_stages`), Comments, Reminders
- Has one: Current stage (via `current_stage_id`)

**Ownership Rules:**
- Uniqueness: One row per job saved/applied (no duplicates per user)
- Current stage is denormalized for performance (source of truth)
- Status drives UI/business logic (not derived from history)

**State Representation:**
- `status`: Current pipeline state (mutable)
- `applied_at`: Marker for "application submitted" (null = saved card)
- `current_stage_id`: Pointer to active interview stage
- Job stages + Comments: Historical record (append-only)

---

### Stage Template

**Purpose:** One pipeline column. The user's ordered set of templates IS the
pipeline, and a card sits in exactly one of them.

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `name` (the user's label, e.g. "HR Screen", "Onsite loop")
- `order` (the user's column position; `POST /stage-templates/reorder` rewrites it)
- `kind` (what the column MEANS: `saved | applied | response | interview | offer | rejected | other`, default `other`. Optional on input, always present on output. Migration 000047 added the column and replaced the dropped `phase`.)

**Relationships:**
- Belongs to: User
- Has many: job stages (via template reference), jobs (via `current_stage_template_id`)

**Ownership Rules:**
- User-specific (each user defines their own pipeline)
- Cannot delete if referenced by job stages (FK restrict)
- Name, order and kind are all user-editable; the kind *enum* is system-fixed

**Name, order, kind — three separate things.** The label and the position belong
to the user; the kind is what every rule reads. Renaming "Technical Interview"
to "Onsite loop" used to make it stop counting as an interview, and a custom
"Follow-up reminder" column counted as a reply from the employer purely by
sitting after the first column. Both are fixed by reading `kind`: renaming and
reordering a column never change what it means, what a metric counts, or
whether landing there stamps `applied_at`. A custom column defaults to `other`,
which carries no analytics weight until the user classifies it.

**Seeded pipeline** (registration and `cmd/seed`): Wishlist `saved` · Applied
`applied` · Screening `response` · Technical Interview `interview` · Final
Interview `interview` · Offer `offer` · Rejected `rejected`. Migration 000047
backfills exactly these seeded names (case-insensitive, trimmed) and leaves
every other column `other` on purpose.

**There is no phase and no derived status.** The `phase` column, the five fixed
phases, the base board columns and the derived `status` enum described further
down this document were removed: the column IS the state. `is_archived` hides a
card orthogonally, and the list endpoint's `status` query parameter is now only
an archived filter (`"" | active | archived | all`).

**Atomic move (`POST /jobs/{id}/move`):** `{stage_template_id}` — one target
type, the column. It completes the card's active history row, appends a new
active row for the target, points the card at it and stamps `applied_at` when
the target's kind means the application is out, all in one transaction under a
row lock. Dropping a card on its own column is a no-op (decided under the
lock). Error: `INVALID_MOVE_TARGET` (400). See **Appendix I** for the exact
`applied_at` rule.

---

### Job Stage (Renamed: formerly "Application Stage")

**Purpose:** Represents a stage instance in a job's interview pipeline (append-only)

**Key Fields:**
- `id` (UUID)
- `job_id` (FK, formerly `application_id`)
- `stage_template_id` (FK — the column this row records entering)
- `status` (`pending | active | completed | skipped | cancelled`; migration 000002 widened the original `pending | completed`)
- `order` (sequence within the job's history: `MAX(order) + 1`, so deleting a middle row cannot create a collision)
- `started_at` (timestamp)
- `completed_at` (nullable timestamp)

**Relationships:**
- Belongs to: Job (formerly Application)
- References: Stage template

**Ownership Rules:**
- Effectively append-only: rows are added on every column entry, and the only
  edits are status/completion. `DELETE` exists for cleanup.
- Current row referenced by `job.current_stage_id`

**Business Logic:**
- A new row becomes the card's active one, and the previous active row is completed
- **At most one `active` row per card.** Every pipeline write closes the whole
  active set, not just the row `current_stage_id` points at, so a card that
  somehow carries two active rows is healed by the next write
- `pending | skipped | cancelled` rows are never touched by a pipeline write.
  Pending means *planned, not started* — the user may schedule several rounds
  ahead (see "Multiple pending stages allowed" under the Job Stages feature) —
  and skipped/cancelled are states the user chose deliberately
- Completing a row stamps `completed_at` (or an explicit timestamp); moving a
  row back to an open status clears it

---

### Comment

**Purpose:** Notes attached to jobs or stages

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `job_id` (required FK, formerly `application_id`)
- `stage_id` (nullable FK to job_stages)
- `content` (text)

**Relationships:**
- Belongs to: User, Job
- Optionally belongs to: Job Stage

**Ownership Rules:**
- Always linked to job
- If `stage_id` is null: job-level comment
- If `stage_id` is set: stage-specific comment

**Scope Logic:**
- Job comments: `stage_id === null`
- Stage comments: `stage_id !== null`

---

### Reminder

**Purpose:** Future notifications for follow-ups

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `job_id` (required FK, formerly `application_id`)
- `stage_id` (nullable FK to job_stages)
- `remind_at` (future timestamp)
- `message`
- `is_done` (completion flag)

**Relationships:**
- Belongs to: User, Job
- Optionally belongs to: Job Stage

**Ownership Rules:**
- Always linked to job
- Can be stage-specific or job-wide
- Marked done manually by user

---

### Tag

**Purpose:** User-defined labels for categorization

**Key Fields:**
- `id` (UUID)
- `user_id` (owner)
- `name` (e.g., "urgent", "dream-job")
- `color` (hex code, optional)

**Relationships:**
- Belongs to: User
- Has many: Tag relations (polymorphic)

**Ownership Rules:**
- User-specific tags
- Can tag applications, jobs, companies via `tag_relations` table

---

### Tag Relation (Polymorphic Association)

**Purpose:** Links tags to jobs and companies

**Key Fields:**
- `id` (UUID)
- `tag_id` (FK)
- `entity_type` ("job" | "company")
- `entity_id` (UUID)

**Relationships:**
- Belongs to: Tag
- References: Job or Company (polymorphic; "application" type removed in migration 000034)

**Ownership Rules:**
- One tag can be applied to multiple entities
- One entity can have multiple tags

---

## 4️⃣ Feature Catalog

### 🔹 Feature: User Authentication

#### Purpose
Allow users to register, log in, and maintain secure sessions via JWT tokens.

#### User Flow
1. User registers with email, name, and password
2. System creates account and returns access + refresh tokens
3. User logs in with email + password
4. System validates credentials and returns tokens
5. User includes access token in API requests (Bearer token)
6. When access token expires, user refreshes using refresh token
7. User logs out, system revokes refresh tokens

#### Business Rules

**Allowed:**
- Register with unique email
- Log in with valid credentials
- Refresh tokens before expiry
- Log out (revokes all refresh tokens)

**Forbidden:**
- Register with duplicate email
- Log in with invalid credentials
- Use expired tokens
- Access others' data

**Edge Cases:**
- Access token expires: use refresh token
- Refresh token expires: re-login required
- Logout revokes all user's refresh tokens
- Password hashing uses bcrypt

#### API Endpoints

**POST /api/v1/auth/register**
- **What:** Create new user account
- **State Read:** None
- **State Modified:** Creates user, generates tokens, stores refresh token hash

**POST /api/v1/auth/login**
- **What:** Authenticate user
- **State Read:** User credentials
- **State Modified:** Generates new tokens, stores refresh token hash

**POST /api/v1/auth/refresh**
- **What:** Get new access token using refresh token
- **State Read:** Refresh token validity
- **State Modified:** Generates new token pair, rotates refresh token

**POST /api/v1/auth/logout**
- **What:** Revoke all user's refresh tokens
- **State Read:** User ID from access token
- **State Modified:** Marks all user's refresh tokens as revoked

**POST /api/v1/auth/forgot-password**
- **What:** Start a password reset. Body: `{ email }`. Answers the same way
  whether or not the address has an account — the response must not say who is
  registered.
- **State Modified:** Issues a 6-digit reset code and emails it
- **Rate limited:** per address, and again per code attempt on the endpoint below

**POST /api/v1/auth/reset-password**
- **What:** Complete a reset. Body: `{ email, code, password }` — the code alone
  identifies nothing; both halves are required.
- **State Modified:** Replaces the password hash, revokes the user's refresh tokens
- **Errors:** `400 INVALID_PASSWORD` (under 8 characters) ·
  `400 PASSWORD_TOO_LONG` (over bcrypt's 72-byte input limit) ·
  `400 INVALID_RESET_TOKEN` · `429 TOO_MANY_ATTEMPTS`
- **Client note:** both password rejections are answered in English by the API
  and are re-stated by the frontend from its own locale files — the message the
  server sends is not shown to the customer.

##### The reset email carries a link, not only a code

The completion page (`/reset-password`) takes **both** halves of the credential
from the query string and renders a "broken link" page without either. The email
therefore ships a `PUBLIC_BASE_URL`-rooted deep link —
`/reset-password?code=<code>&email=<address>` — as its primary call to action.

- The URL is assembled with the Go `net/url` package, so an address containing
  `&` or `@` is percent-encoded rather than able to rewrite the link, and the
  `href` is HTML-escaped so a mail client cannot truncate the query at the `&`.
- `PUBLIC_BASE_URL` must be an absolute `http(s)` URL with a host; the server
  refuses to start otherwise. Anything the link builder still cannot vouch for
  produces **no** link rather than a guess.
- **The code stays visible in the email either way** — a mail client that strips
  links, or a customer reading on one device and typing on another, is still
  served.

**GET /api/v1/profile**
- **What:** Read the signed-in account (`id`, `email`, `name`, `locale`, `created_at`)
- **State Read:** The caller's own user row
- **State Modified:** None
- **Authorization:** The account is taken from the access token. There is no user
  id anywhere in the request, so a client can only ever address itself.
- **Errors:** `401` unauthenticated · `404 USER_NOT_FOUND` (a token for a deleted
  account) · `500`
- **Status:** ✅ IMPLEMENTED
- **Why it exists:** the frontend caches the account in `localStorage` at
  sign-in and never refreshes it, so anything reading only that copy shows the
  account as it stood then. The Settings account card reads this instead, under
  a cache key scoped to the user id — the previously account-independent key let
  a second sign-in on the same tab render the first person's details.

**The profile is read-only.** There is no write endpoint for it: the email is a
login credential and changing it needs a verification flow of its own, and the
display name is set at registration. A client cannot change either.

#### Backend Logic

**Registration:**
1. Validate email format and uniqueness
2. Validate password strength (min length)
3. Hash password using bcrypt
4. Create user record
5. Generate JWT access + refresh tokens
6. Store hashed refresh token in database
7. Return user DTO + tokens

**Login:**
1. Lookup user by email
2. Compare password hash using bcrypt
3. If valid, generate JWT tokens
4. Store refresh token hash
5. Return user DTO + tokens

**Token Refresh:**
1. Verify refresh token signature
2. Check token not revoked in database
3. Generate new access + refresh tokens
4. Rotate refresh token (invalidate old, store new)
5. Return new tokens

**Logout:**
1. Extract user ID from access token
2. Mark all user's refresh tokens as revoked
3. Return success

#### Frontend Responsibilities

**What Frontend Renders:**
- Registration form (email, name, password)
- Login form (email, password)
- Error messages for invalid credentials

**What Frontend Triggers:**
- Registration API call
- Login API call
- Automatic token refresh when 401 received
- Logout action

**What Frontend Must NOT Compute:**
- Password validation rules (backend enforces)
- Token expiration logic (backend provides)
- User permissions (backend controls)

---

### 🔹 Feature: Company Management

#### Purpose
Track companies user is interested in or applying to, store company-specific notes.

#### User Flow
1. User creates company record (name, location, notes)
2. System saves company associated with user
3. User can list all their companies (paginated)
4. User can update company details
5. User can delete company (if not referenced by jobs)

#### Business Rules

**Allowed:**
- Create company with name (required)
- Add optional location and notes
- Update company details
- Delete company if no jobs reference it
- View own companies only

**Forbidden:**
- Create company without name
- View other users' companies
- Delete company referenced by jobs (FK constraint)

**Edge Cases:**
- Company name can duplicate (user may track "Apple" in different contexts)
- Deleting company with jobs sets `job.company_id = null`
- Company can exist without jobs (proactive tracking)

#### API Endpoints

**POST /api/v1/companies**
- **What:** Create new company with enriched response
- **State Read:** None
- **State Modified:** Creates company record
- **Returns:** CompanyDTO with aggregated statistics

**GET /api/v1/companies**
- **What:** List companies (paginated, sortable, enriched)
- **Query Params:** `limit`, `offset`, `sort_by` (name|last_activity|applications_count), `sort_dir` (asc|desc)
- **State Read:** User's companies with application aggregations
- **State Modified:** None
- **Returns:** Enriched CompanyDTO array with statistics

**GET /api/v1/companies/{id}**
- **What:** Get company details with enriched fields
- **State Read:** Specific company with statistics
- **State Modified:** None
- **Returns:** Enriched CompanyDTO

**GET /api/v1/companies/{id}/related-counts**
- **What:** Get counts of related jobs and applications (for delete warnings)
- **State Read:** Company's related data counts
- **State Modified:** None
- **Returns:** `{ jobs_count: int, applications_count: int }`

**PATCH /api/v1/companies/{id}**
- **What:** Update company with enriched response
- **State Read:** Company ownership check
- **State Modified:** Updates company fields
- **Returns:** Enriched CompanyDTO

**DELETE /api/v1/companies/{id}**
- **What:** Delete company (jobs will have company_id set to NULL)
- **State Read:** Company ownership check
- **State Modified:** Deletes company, orphans related jobs
- **Note:** Frontend warns users about related data using related-counts endpoint

#### Backend Logic

**Create:**
1. Validate user authenticated
2. Validate name not empty
3. Trim whitespace from name
4. Create company with user_id
5. Return company DTO

**List:**
1. Validate user authenticated
2. Parse pagination params (limit, offset)
3. Parse sorting params (sort_by, sort_dir)
4. Execute enriched query with:
   - LEFT JOIN jobs and applications
   - Aggregate applications_count and active_applications_count
   - Calculate last_activity_at from applications, stages, and comments
   - Derive company status based on application data
5. Apply sorting and pagination
6. Return enriched CompanyDTO array

**Update:**
1. Validate user owns company
2. Update only provided fields
3. Trim whitespace from name if updated
4. Return updated company DTO

**Delete:**
1. Validate user owns company
2. Check no jobs reference company (FK constraint)
3. Delete company record

#### Frontend Responsibilities

**What Frontend Renders:**
- Company list with enriched statistics cards
- Sorting controls (name, last activity, applications count)
- Context menu (⋮) on each card with Edit/Delete actions
- Status badges (idle, active, interviewing)
- Applications count and last activity timestamps
- Quick navigation to filtered applications
- Company creation/edit modal (shared component)
- Context-aware delete confirmation dialog
- Empty states for no companies or no applications

**What Frontend Triggers:**
- Create company API call
- Fetch enriched companies on page load with sorting params
- Update company on form submit
- Delete company after fetching related counts
- Navigate to filtered applications view

**What Frontend Must NOT Compute:**
- Application counts (backend aggregates)
- Company status (backend derives)
- Last activity timestamp (backend calculates)
- Whether company can be deleted (backend validates)
- Any statistics or derived fields

#### Companies Page UI Features (Implemented February 2026)

**Company Card Layout:**
- Company name (title)
- Location (if provided)
- Status badge (idle/active/interviewing) with color coding
- Context menu (⋮) in top-right corner
- Statistics section:
  - Total applications count
  - Active applications count
  - Last activity timestamp (relative)
- Notes preview (line-clamped)
- "View Applications" button (only if applications > 0)

**Sorting Controls:**
- By name (A-Z, Z-A)
- By last activity (newest first, oldest first)
- By applications count (most to least, least to most)
- Visual indicators for active sort and direction

**Context Menu Actions:**
- **Edit**: Opens modal pre-filled with company data
- **Delete**: Opens confirmation dialog with related data warnings

**Delete Confirmation Dialog:**
- Fetches related jobs and applications count
- Shows amber warning box if related data exists
- Specific messaging: "X jobs will be affected, Y applications will lose company reference"
- Safe delete message when no related data
- Prevents accidental deletions with context

**Empty States:**
- No companies: Friendly message with "Create your first company" CTA
- Company with no applications: Shows "No applications yet" in stats area

**Navigation:**
- Clicking "View Applications (N)" navigates to `/app/jobs?company_id={id}` (filtered view of company's jobs/applications)
- Provides filtered view of company's applications
- Companies page is no longer a dead-end

---

### 🔹 Feature: Job Management (Merged: formerly "Job" + "Application" features)

#### Purpose
Track job postings and applications in unified pipeline. Manage saved wishlist cards and submitted applications with interview stage tracking.

#### User Flow - Saving a Job
1. User saves job from browser extension or manually (creates job with `status='saved'`, `applied_at=NULL`)
2. User optionally links job to company
3. User adds job URL, source (LinkedIn, Indeed, etc.), notes
4. System saves job as wishlist card
5. Job appears on board in "Saved" column

#### User Flow - Applying to Job
1. User opens saved job card
2. User submits application: selects resume, optionally fills/confirms date
3. System transitions job: `status='applied'`, `applied_at=NOW()` (server-stamped)
4. Job moves from "Saved" to "Applied" column
5. User adds interview stages as they progress

#### User Flow - Managing Application
1. User views job on board (status shows in column)
2. User drags job to new column → updates `status` (on_hold/offer/rejected/archived)
3. When leaving `saved` → `applied_at` auto-set if not already set
4. When returning to `saved` → `applied_at` cleared to NULL
5. User adds stages, comments, reminders to track progress
6. User can archive or delete job

#### Kanban Board (Single Board: `/app/jobs`)
- **Columns:** Saved | Applied | On Hold | Offer | Rejected | Archived
- **Card Content:** Job title, company name, last activity, match score (if available), favorite flag
- **Drag-and-drop:** Moving card between columns updates `status` via `PATCH /jobs/:id`
- **Optimistic updates:** UI updates instantly, reverts on API failure
- **View toggle:** Board / List, persisted in localStorage

#### Business Rules

**Allowed:**
- Create job with title (required), default `status='saved'`, `applied_at=NULL`
- Optionally link to company
- Add source, URL, notes, description
- Set/update `status` to one of: `saved`, `applied`, `on_hold`, `offer`, `rejected`, `archived`
- Mark job as favorite (`is_favorite=true`)
- Apply job (transition out of `saved` → auto-stamp `applied_at`)
- Return job to saved (transition to `saved` → clear `applied_at`)
- Update job details (title, company, notes, etc.)
- Associate resume (one of `resume_id` XOR `resume_builder_id`)
- Delete job (cascades to stages, comments, reminders)
- View own jobs only

**Forbidden:**
- Create job without title
- Link to other users' companies
- View other users' jobs
- Set status to invalid value
- Have both `resume_id` and `resume_builder_id` set (constraint enforced)

**Edge Cases:**
- Job can exist without company
- Job can exist without resume (saved state)
- Job without resume can be applied (resume optional)
- Deleting company sets `job.company_id = null`
- Job URL can be any string
- Job source is free text
- Default `status='saved'`, `applied_at=NULL`
- "Is an application" predicate = `applied_at IS NOT NULL`

#### API Endpoints

**POST /api/v1/jobs**
- **What:** Create new job (saved card, no application)
- **Request Body:** `{ title, company_id?, source?, url?, notes?, description?, resume_id?, resume_builder_id? }`
- **Default:** `status='saved'`, `applied_at=NULL`
- **Returns:** JobDTO with enriched fields

**GET /api/v1/jobs**
- **What:** List jobs (paginated, filterable by status, sortable)
- **Query Params:**
  - `limit`, `offset` (pagination)
  - `status` (filter: empty/'active'=not archived, 'all', or exact status like 'applied')
  - `sort=field:dir` (field: created_at|title|company_name|last_activity|status|applied_at; dir: asc|desc)
  - `search` (case-insensitive, matched against job title and company name, max 100 chars)
  - `company_id` (UUID: only cards linked to that company). Filtering happens
    server-side, so the list stays paginated and correct; a value that is not a
    UUID is `400 INVALID_COMPANY_ID` rather than a silently empty page.
- **Returns:** JobDTOs array with enriched fields (company_name, current_stage_id/name, last_activity_at, resume {id,name,type})
- **Backward Compat:** Empty status or status='active' → status != 'archived' (compatible with Chrome extension)

**GET /api/v1/jobs/{id}**
- **What:** Get job details with timeline and comments
- **Returns:** JobDTO + job_comments array + job_stages array (optionally split by job_comments/stage_comments)

**PATCH /api/v1/jobs/{id}**
- **What:** Update job fields or transition status
- **Request Body:** `{ title?, company_id?, source?, url?, notes?, status?, resume_id?, resume_builder_id?, is_favorite? }`
- **Logic:**
  - Leaving `saved` → if applied_at is NULL, set applied_at=NOW()
  - Entering `saved` → clear applied_at=NULL
- **Returns:** Updated JobDTO

**POST /api/v1/jobs/{id}/favorite**
- **What:** Toggle favorite flag
- **Returns:** Updated JobDTO with is_favorite toggled

**DELETE /api/v1/jobs/{id}**
- **What:** Delete job and cascade to stages, comments, reminders
- **Returns:** 204 No Content

#### Job Stages (formerly Application Stages)

**POST /api/v1/jobs/{id}/stages**
- **What:** Add interview stage to job
- **Request Body:** `{ stage_template_id, comment? }`
- **Logic:** Creates job_stage, updates job.current_stage_id, optionally creates inline comment
- **Returns:** JobStageDTO

**GET /api/v1/jobs/{id}/stages**
- **What:** List all stages for job (append-only history)
- **Returns:** Array of JobStageDTO

**PATCH /api/v1/jobs/{id}/stages/{stageId}**
- **What:** Mark stage complete
- **Request Body:** `{ status: 'completed' }`
- **Returns:** Updated JobStageDTO

**DELETE /api/v1/jobs/{id}/stages/{stageId}**
- **What:** Delete stage (rare, typically only pending stages)
- **Returns:** 204 No Content

#### Subscriptions

**Single "jobs" Limit (Tracked Cards, excluding archived):**
- Free: 25 tracked jobs
- Pro: 100 tracked jobs
- Enterprise: Unlimited

**Removed:** Separate applications limit/usage tracking

#### Analytics

**Computed over:** jobs WHERE applied_at IS NOT NULL (only applied jobs count as "applications")
- `total_applications`: COUNT WHERE applied_at IS NOT NULL
- `active_applications`: COUNT WHERE status IN ('applied', 'on_hold')
- `closed_applications`: COUNT WHERE status IN ('rejected', 'offer', 'archived') AND applied_at IS NOT NULL
- `rejected_applications`: COUNT WHERE status = 'rejected' (subset of closed; rendered as its own card)

**Funnel (GET /analytics/funnel):**
- First bucket "Applied" (stage_order 1) is derived directly from jobs (applied_at IS NOT NULL). It does NOT require stage templates or job_stages — a user with applications but no tracked stages still sees this bucket. Omitted when the user has zero applications.
- Subsequent buckets come from the user's stage_templates with `order > 1` (the same "got a response" convention as response_rate/sources), counting DISTINCT applied jobs that have a job_stage for that template.
- Stage templates with `order = 1` (e.g. a user-created "Applied" template) are NOT shown as a separate bucket — the jobs-derived bucket replaces them.
- Conversion/drop-off rates are computed between adjacent buckets (LAG over stage_order).
- `rejected` (nullable): terminal summary rendered below the funnel. Rejection is a STATUS, not a stage, so it is never a funnel bucket. Groups applications with status='rejected' by the furthest stage they reached (max stage_template order among their job_stages; no tracked stages → the synthetic "Applied" bucket, order 1). Shape: `{total, by_stage: [{stage_name, stage_order, count}]}`; omitted when the user has no rejections. NOT included in the shared-stats snapshot — public shares show funnel stages only.

#### Backend Logic

**Create:**
1. Validate user authenticated, title not empty
2. If company_id provided, verify company exists and belongs to user
3. Default: status='saved', applied_at=NULL, is_favorite=false
4. Validate XOR resume: not both resume_id and resume_builder_id set
5. Create job record
6. Return enriched JobDTO

**List:**
1. Validate user authenticated
2. Parse pagination (limit, offset), status filter, sort params
3. Backward compat: empty/`active` status → status != 'archived'
4. Query jobs with enriched data (company_name, current_stage_name, last_activity_at)
5. Apply sort whitelist, pagination
6. Return paginated enriched DTOs

**Update:**
1. Validate user owns job
2. If status changing:
   - Leaving `saved` → apply_at = NOW() if NULL
   - Entering `saved` → applied_at = NULL
3. If company_id changed, verify new company belongs to user
4. Validate XOR resume
5. Return updated JobDTO

**Delete:**
1. Validate user owns job
2. Cascade delete: job_stages, comments, reminders
3. Return 204

#### Frontend Responsibilities

**What Frontend Renders:**
- Single board (`/app/jobs` with nav label "Applications")
- Kanban columns: Saved | Applied | On Hold | Offer | Rejected | Archived
- List view with pagination, filtering, sorting
- Job card: title, company, match score, last activity, favorite toggle
- Job detail page: full job info, stages timeline, comments, resume. The Application Pipeline block shows BOTH axes side by side: status (+ Change Status modal) and current stage (+ one-click Complete)
- Card context menu (kanban/list/mobile): Add Comment, Add Stage, "Complete current stage" (only when the job has one), Change Status as an inline submenu with one-click status pick (`StatusQuickPick`, offers every status except the current; transition semantics stay on the backend)
- Create job modal (initializes as saved)
- Update job/status modal
- Apply confirmation dialog (resume selection)

**What Frontend Triggers:**
- Create job (saved)
- Fetch jobs list with status filtering
- Drag-drop to change status (PATCH)
- One-click status change from the context menu submenu (same PATCH as the modal)
- Complete current stage from the context menu / Pipeline block (PATCH stage status=completed)
- Update job details
- Mark favorite
- Delete job
- Add stages with inline comments
- Add/delete comments

**What Frontend Must NOT Compute:**
- Whether job can be deleted (backend enforces)
- Company validation (backend verifies)
- Last activity timestamp (backend calculates)
- Applied date auto-stamping (backend controls)

---

### 🔹 Feature: Resume Management

#### Purpose
Manage multiple resume versions, track which resume was used for each application.

#### User Flow
1. User creates resume record (title + file URL)
2. User marks resume as active/inactive for version control
3. System saves resume associated with user
4. User can list resumes (paginated)
5. User can update resume details
6. User can delete resume (if not referenced by applications)

#### Business Rules

**Allowed:**
- Create resume with title and file URL
- Toggle `is_active` flag
- Have multiple active resumes
- Update resume details
- Delete resume if no applications reference it
- View own resumes only

**Forbidden:**
- Create resume without title or URL
- View other users' resumes
- Delete resume referenced by applications (FK restrict)

**Edge Cases:**
- Multiple resumes can be active simultaneously
- An external `file_url` is validated at write time against SSRF (see
  `internal/platform/netsafe`), so a private or internal address can never be
  persisted and later fetched by the match-score flow
- Resume title is free text

#### API Endpoints

**POST /api/v1/resumes**
- **What:** Create new resume
- **State Read:** None
- **State Modified:** Creates resume record

**GET /api/v1/resumes**
- **What:** List resumes (paginated)
- **State Read:** User's resumes
- **State Modified:** None

**GET /api/v1/resumes/{id}**
- **What:** Get resume details
- **State Read:** Specific resume
- **State Modified:** None

**PATCH /api/v1/resumes/{id}**
- **What:** Update resume
- **State Read:** Resume ownership check
- **State Modified:** Updates resume fields

**DELETE /api/v1/resumes/{id}**
- **What:** Delete resume
- **State Read:** Resume ownership check
- **State Modified:** Deletes resume (if not referenced), and the stored object

**POST /api/v1/resumes/upload-url**
- **What:** Issue a presigned PUT URL so the browser uploads straight to object
  storage. Body: `{ filename, content_type }`; `content_type` must be
  `application/pdf`. Returns `{ resume_id, upload_url, expires_in }` (5 minutes).
- **State Read:** The plan's resume allowance (for immediate feedback only)
- **State Modified:** **None.** Deliberately creates no database row — see
  "Uploaded resumes" below.
- **Errors:** `400 VALIDATION_ERROR` (the body is not JSON, or `filename` /
  `content_type` is missing) · `401` · `403 PLAN_LIMIT_REACHED` · `500`
- **Status:** ✅ IMPLEMENTED

**POST /api/v1/resumes/{id}/finalize**
- **What:** Verify the uploaded object and bring the resume into existence.
  Body is optional: `{ title? }`; without one the resume is "Untitled Resume".
- **State Read:** The stored object's first bytes and size; the plan allowance
- **State Modified:** Creates the resume row, or deletes the object if it is
  refused
- **Errors:** `400 INVALID_FILE_CONTENT` · `400 FILE_TOO_LARGE` ·
  `400 RESUME_FILE_MISSING` · `400 RESUME_TITLE_REQUIRED` ·
  `400 VALIDATION_ERROR` (body present but not JSON) · `401` ·
  `403 PLAN_LIMIT_REACHED` · `404 RESUME_NOT_FOUND` · `500`
- **Status:** ✅ IMPLEMENTED

**GET /api/v1/resumes/{id}/download**
- **What:** Presigned GET URL for an uploaded resume (15 minutes)
- **State Read:** Resume ownership and storage key
- **State Modified:** None
- **Status:** ✅ IMPLEMENTED

##### Uploaded resumes: presign → PUT → finalize

The browser PUTs the file straight to object storage, so nothing between the
file picker and the bucket is under our control — the extension, the declared
`Content-Type` and every client-side check are all attacker-supplied.
`POST /resumes/{id}/finalize` is the trust boundary, and these are its rules:

- **Authorization is structural, not a lookup.** The storage key is rebuilt from
  the *authenticated* user id (`users/<user>/resumes/<resume>.pdf`), so a caller
  can only ever address objects under its own prefix. Passing somebody else's
  resume id simply names a path that does not exist for them. The id must also
  parse as a UUID — it becomes part of a storage path.
- **Content is verified server-side.** The object is accepted only if it is
  non-empty, at most **10 MB**, and begins with the `%PDF-` magic number. Only
  the first kilobyte is read back, and the size comes from the store's own
  `Content-Range`/`Content-Length` (falling back to a `HeadObject`), never from
  how many bytes happened to be read.
- **A refused upload leaves nothing behind.** The object is deleted before
  answering whenever it has been *proved* unusable (not a PDF, over the cap,
  empty) or when no row for it can ever exist (the write refused it against the
  plan allowance). No row is written, so a spoofed file can never be listed,
  counted or served. Deliberately narrow: a failure on our side, an ambiguous
  write, and a client sending a blank title all leave the object alone — the
  file is fine in each case, and the reclamation pass below is what removes it.
- **No row is created at presign time.** It used to be, inactive, and every
  abandoned upload left one permanently: it showed in the list as a greyed-out
  "Untitled Resume" and consumed a plan slot forever. The resume now comes into
  existence at finalization, once there is a verified file to attach it to.
  Rows left over from that era are recognisable — object-backed, still inactive,
  no `file_url`, and never updated since creation — and are excluded from the
  plan count and never reported as a finished upload.
- **A leftover placeholder is claimed, not collided with.** Somebody who
  presigned and uploaded in that era still has a row under the id they are
  finalizing, with a real PDF behind it. Refusing to call the row a finished
  upload is right, but the INSERT could then only collide with it and the
  re-lookup saw the same placeholder again: the answer was `404`, on every
  retry, forever. The write now takes the row over in place — `UPDATE … WHERE
  id = $1 AND user_id = $2 AND <placeholder shape>`, inside the same
  transaction and behind the same per-user advisory lock as the count, with
  `created_at` left alone. A real resume under the same id, or anybody else's
  row, matches nothing and still reports the collision, which the caller
  answers with `404`. A placeholder does not consume a slot and the resume it
  becomes does, so the limit is decided before either the claim or the insert.
- **A placeholder's object is never deleted.** It is a row that names the key,
  so a `403 PLAN_LIMIT_REACHED` leaves the file in place: the upload is blocked,
  not refused, and it has to survive an upgrade.
- **The call is idempotent.** A retry after a timeout or a double-tap gets the
  resume it already created back, answered before the limit check so the row the
  first attempt wrote cannot refuse the second. The only thing finalization ever
  deletes is an object it has just proved unusable.
- **The plan limit is enforced by the write, and only there.** Finalization asks
  the subscription service for the *ceiling*, not for a verdict, and hands it to
  the repository, which counts and inserts in one transaction serialised per
  user by a PostgreSQL advisory lock. A "is there room right now?" check answers
  for a moment that is over by the time the row is written — two finalizations
  racing for the last slot both pass it — so only the transaction can refuse the
  second, and it answers `403 PLAN_LIMIT_REACHED` like any other full plan.
  `POST /resumes/upload-url` still pre-checks, which is where an early, friendly
  refusal actually helps: before the customer uploads anything.
- **Abandoned objects.** The one case nothing server-side sees is a PUT that
  succeeded with a finalize call that never arrived. A bucket lifecycle rule
  cannot clean those up — uploaded and finalized objects share one prefix, so an
  age-based expiry would delete real resumes. `make prune-orphan-resumes`
  (`be/scripts/prune-orphan-resumes`) reconciles storage against the `resumes`
  table instead and deletes only objects that are both unreferenced and older
  than a safety window. **Remaining external prerequisite:** an
  "abort incomplete multipart uploads after 1 day" rule on the bucket, which no
  object listing can see and nothing in this repository applies.

#### Backend Logic

**Create:**
1. Validate user authenticated
2. Validate title and file_url not empty
3. Default `is_active = true`
4. Create resume with user_id
5. Return resume DTO

**List:**
1. Validate user authenticated
2. Parse pagination params (limit, offset)
3. Query resumes where `user_id = current_user`
4. Return paginated results with total count

**Update:**
1. Validate user owns resume
2. Update only provided fields
3. Return updated resume DTO

**Delete:**
1. Validate user owns resume
2. Check no applications reference resume (FK restrict)
3. Delete resume record

#### Frontend Responsibilities

**What Frontend Renders:**
- Resume list with active/inactive badges
- Resume creation form
- Resume edit form
- Delete confirmation dialog

**What Frontend Triggers:**
- Create resume API call
- Fetch resumes on page load
- Update resume on form submit
- Toggle active status
- Delete resume on confirmation

**What Frontend Must NOT Compute:**
- Whether resume can be deleted (backend enforces)
- Default active status (backend provides)

---


---

### 🔹 Feature: Stage Templates

#### Purpose
Define reusable stage definitions that can be applied to multiple applications.

#### User Flow
1. User creates stage templates (e.g., "Phone Screen", "Technical Interview")
2. User assigns order numbers to suggest sequence (e.g., 0, 1, 2, 3...)
3. System saves templates for user
4. User can list all templates (paginated, sorted by order)
5. User can update template name or order
6. User can delete template (if not used by applications)
7. When creating application stage, user selects from templates dropdown
8. Templates displayed with their order number (e.g., "0. Applied", "1. Phone Screen")

#### Business Rules

**Allowed:**
- Create template with name, order and optional `kind` (defaults to `other`)
- Update template name, order or kind
- Reorder the whole pipeline in one call (`POST /stage-templates/reorder`)
- Delete template if not referenced by job stages
- View own templates only
- Have duplicate names (user choice)

**Forbidden:**
- Create template without name
- Template name longer than 255 chars
- View other users' templates
- Delete template used by application stages (FK restrict)

**Edge Cases:**
- Order is the card's position on the board, not a suggestion
- Multiple templates can have same order (user responsibility)
- Template name uniqueness not enforced (user can duplicate)
- Updating template name/order doesn't affect existing job stages (they reference template ID)
- **Renaming or reordering never changes meaning.** `kind` is what analytics and
  the `applied_at` rule read, so neither a rename nor a drag moves a card
  between metrics or starts/stops stamping a date. Only editing the kind does
- An unclassified column (`other`, and any row written before migration 000047)
  carries no analytics weight; the `applied_at` rule falls back to its position
  for those. See **Appendix I**

#### API Endpoints

**POST /api/v1/stage-templates**
- **What:** Create new stage template
- **State Read:** None
- **State Modified:** Creates template record

**GET /api/v1/stage-templates**
- **What:** List stage templates (paginated, in column order)
- **State Read:** User's templates
- **State Modified:** None

**POST /api/v1/stage-templates/reorder**
- **What:** Rewrite the pipeline order from an ordered list of template ids
- **State Read:** Template ownership for every id in the list
- **State Modified:** Updates `order` on each template; names and kinds untouched

**PATCH /api/v1/stage-templates/{templateId}**
- **What:** Update stage template — field-scoped (`name`, `order`, `kind`)
- **State Read:** None; the write itself is scoped to the owner and reports a
  missing column as `STAGE_TEMPLATE_NOT_FOUND` (404)
- **State Modified:** Only the fields the request carries, plus `updated_at`

**DELETE /api/v1/stage-templates/{templateId}**
- **What:** Delete stage template
- **State Read:** Template ownership check
- **State Modified:** Deletes template (if not referenced)

#### Backend Logic

**Create:**
1. Validate user authenticated
2. Validate name not empty (trim whitespace)
3. Create template with user_id, name, order
4. Return template DTO

**List:**
1. Validate user authenticated
2. Parse pagination params (limit, offset)
3. Query templates where `user_id = current_user`
4. Order by `order` field, then created_at
5. Return paginated results with total count

**Update:**
1. Validate the name when one is sent (trim whitespace, non-empty) and parse the
   kind when one is sent (unknown value → `INVALID_STAGE_KIND`, 400)
2. Write **only** the fields the request carries — `name`, `order`, `kind` — in a
   single statement scoped to `id` + `user_id`, and return the row it produced.
   No column is read, mutated in memory and written back whole: that lost a
   field when a rename and a reclassification overlapped. See **Appendix I.3**
3. No matching row for this owner → `STAGE_TEMPLATE_NOT_FOUND` (404); a body
   with no fields touches only `updated_at`
4. Return updated template DTO

**Delete:**
1. Validate user owns template
2. Check no application stages reference template (FK restrict)
3. Delete template record

#### Frontend Responsibilities

**What Frontend Renders:**
- Stage template list ordered by `order` field ascending
- Visual order indicator (numbered badge showing `order` value)
- Template creation form with name and order inputs
- Template edit form (placeholder for future)
- Delete confirmation dialog
- Stage selection dropdown showing `{order}. {name}` format

**What Frontend Triggers:**
- Create template API call
- Fetch templates on page load
- Update template on form submit
- Delete template on confirmation

**What Frontend Must NOT Compute:**
- Whether template can be deleted (backend enforces FK)
- Default order (user provides)

---

### 🔹 Feature: Job Stages (Formerly "Application Stages")

#### Purpose
Track job progress through interview stages, maintain timeline of stage history.

#### User Flow
1. User opens job detail page
2. User clicks "Add new stage"
3. User selects stage template from dropdown
4. User optionally adds comment about the stage
5. System creates new stage with status "pending"
6. System updates job.current_stage_id to new stage
7. User can view timeline of all stages
8. User can mark stage as completed
9. System updates stage.completed_at timestamp

#### Business Rules

**Allowed:**
- Add stage to job using stage template
- Add optional comment when creating stage
- View all stages for a job
- Complete a stage (sets completed_at timestamp)
- Multiple stages can be pending simultaneously
- View own job stages only

**Forbidden:**
- Add stage without template
- Modify stage after creation (except completion)
- Delete stages (append-only)
- View other users' stages

**Edge Cases:**
- Adding stage updates `job.current_stage_id` to new stage
- Order is automatically assigned as `MAX(order) + 1` (not a count, so deleting
  a middle row cannot make two rows collide)
- Completing stage does NOT automatically advance to next stage
- Multiple pending stages allowed (user may schedule interviews ahead) — and a
  move or a re-activation leaves every one of them pending. Only `active` rows
  are closed; see Job Stage under §3 and **Appendix I**
- Adding a stage also stamps `applied_at` when the target column's kind means
  the application is out, exactly as a move would

#### API Endpoints

**POST /api/v1/jobs/{id}/stages**
- **What:** Add new stage to job
- **State Read:** Job, stage template, existing stages count
- **State Modified:** Creates stage, updates job.current_stage_id, optionally creates comment

**GET /api/v1/jobs/{id}/stages**
- **What:** List all stages for job
- **State Read:** Job's stages
- **State Modified:** None

**PATCH /api/v1/jobs/{id}/stages/{stageId}**
- **What:** Set a history row's status (`pending | active | completed | skipped | cancelled`) and/or its `completed_at`
- **State Read:** Stage ownership via job; the card's state under its row lock
- **State Modified:** Updates the row. Re-activating a row is a real move: it
  closes the card's other active rows, repoints `current_stage_id` and
  `current_stage_template_id` at this row's column, and stamps `applied_at` if
  that column means the application is out

**DELETE /api/v1/jobs/{id}/stages/{stageId}**
- **What:** Delete stage (rarely used, for cleanup)
- **State Read:** Stage ownership via job
- **State Modified:** Deletes stage, orphans associated comments

#### Backend Logic

**Add Stage:**
1. Validate user owns job
2. Validate stage template exists and belongs to user
3. Query existing stages to determine order (count)
4. Create job_stage with:
   - job_id
   - stage_template_id
   - status = "pending"
   - order = count of existing stages
   - started_at = now
5. Update job.current_stage_id to new stage ID
6. If comment provided, create comment linked to stage
7. Return JobStageDTO with stage name from template

**List Stages:**
1. Validate user owns job
2. Query job_stages for job
3. Join with stage_templates to get stage names
4. Order by `order` field ascending
5. Return JobStageDTO array with enriched stage_name

**Complete Stage:**
1. Validate user owns job
2. Validate stage belongs to job
3. Update stage.status = "completed"
4. Set stage.completed_at = now (or custom timestamp if provided)
5. Return updated JobStageDTO

#### Frontend Responsibilities

**What Frontend Renders:**
- Timeline showing stages in chronological order
- "Add new stage" button
- Stage selection modal with templates
- Optional comment input in stage modal
- Stage status badges (pending/completed)
- Complete button for pending stages

**What Frontend Triggers:**
- Add stage API call with template ID and optional comment
- Fetch stages on job detail page load
- Complete stage on button click

**What Frontend Must NOT Compute:**
- Current stage (backend provides via job.current_stage_id)
- Stage order (backend assigns)
- Stage name (backend provides via template)
- Whether stage can be completed (all stages can be marked complete)

---

### 🔹 Feature: Comments

#### Purpose
Add notes and context to jobs and stages, maintain conversation history.

#### User Flow
1. User views job detail page
2. User sees two comment areas:
   - Job comments (general notes)
   - Stage comments (in timeline)
3. User adds job-level comment (stage_id = null)
4. System saves comment linked to job
5. User adds stage-specific comment when creating stage
6. System saves comment linked to job + stage
7. User can delete comments

#### Business Rules

**Allowed:**
- Create comment on job (stage_id = null)
- Create comment on stage (stage_id set)
- Add comment when creating new stage (inline)
- Delete own comments
- View comments on own jobs
- Content can be any non-empty text (multi-line supported)
- Line breaks preserved in comment display

**Forbidden:**
- Create comment without content
- Comment on other users' jobs
- Edit existing comments (delete + recreate instead)
- View other users' comments

**Edge Cases:**
- Comment with stage_id = null: job-level
- Comment with stage_id set: stage-specific
- Backend embeds job-level comments in Job DTO (no separate fetch needed)
- Frontend uses embedded comments for job-level, fetches stage comments separately
- Deleting job cascades to comments
- Deleting stage sets comment.stage_id = null (orphans comment to job level)
- Multi-line content preserved with whitespace-pre-wrap CSS

#### API Endpoints

**POST /api/v1/comments**
- **What:** Create comment on job or stage
- **Request Body:** `{ job_id, stage_id?, content }`
- **State Read:** Job existence check
- **State Modified:** Creates comment record
- **Status:** ✅ IMPLEMENTED

**GET /api/v1/jobs/{id}/comments**
- **What:** List all comments for job (both job-level and stage-level)
- **State Read:** Job's comments
- **State Modified:** None
- **Status:** ✅ IMPLEMENTED (Note: Job-level comments also embedded in GET /api/v1/jobs/{id} response)

**PATCH /api/v1/comments/{id}**
- **What:** Rewrite the body of a comment the caller wrote. Body: `{ content }`.
- **State Read:** Comment ownership check
- **State Modified:** `comments.content` and `updated_at`
- **Authorization:** The update is scoped to the author, so another user's
  comment id simply matches nothing. That is answered `404 COMMENT_NOT_FOUND`
  rather than `403`: the response must not confirm that the comment exists.
- **Errors:** `400 CONTENT_REQUIRED` (the body is JSON but the content is empty
  or whitespace) · `400 VALIDATION_ERROR` (the body is not JSON at all) ·
  `401` · `404 COMMENT_NOT_FOUND` · `500`
- **Status:** ✅ IMPLEMENTED

**DELETE /api/v1/comments/{id}**
- **What:** Delete comment
- **State Read:** Comment ownership check
- **State Modified:** Deletes comment record
- **Status:** ✅ IMPLEMENTED

##### Error taxonomy for comment writes

`POST /api/v1/comments` and `PATCH /api/v1/comments/{id}` answer the same
mistake the same way, which they did not always do:

| Request | Code |
|---|---|
| Body is not JSON | `VALIDATION_ERROR` |
| Valid JSON, `content` empty or whitespace | `CONTENT_REQUIRED` |
| Valid JSON, `job_id` missing (create only) | `VALIDATION_ERROR` |

The content rule lives in the service rather than in request binding, so
"the comment is empty" is never reported as a shapeless payload error.

#### Backend Logic

**Create Comment:**
1. Validate user authenticated
2. Validate content not empty (trim whitespace)
3. Validate job_id provided
4. If stage_id provided, verify stage exists and belongs to job
5. Create comment with user_id, job_id, stage_id (nullable), content
6. Return comment DTO

**List Comments:**
1. Validate job ID provided
2. Query all comments where job_id matches
3. Return all comments (both stage_id null and not null)
4. Frontend filters for display

**Delete Comment:**
1. Validate user owns comment
2. Delete comment record

**Inline Comment on Stage Creation:**
- When adding stage, if comment provided in request body:
  1. Create stage as normal
  2. Create comment with job_id and new stage_id
  3. Return success (comment creation errors are logged but don't block stage creation)
- **Status:** ✅ IMPLEMENTED via POST /api/v1/jobs/{id}/stages with optional "comment" field

#### Frontend Responsibilities

**What Frontend Renders:**
- Job comments section (uses embedded `job_comments` from job DTO)
- Stage comments in timeline (fetched separately or embedded with stages)
- Multi-line textarea (rows=3) for comment input in job details
- Optional single-line comment input in "Add Stage" modal
- Delete button per comment
- Comments displayed with preserved line breaks using `whitespace-pre-wrap` CSS class
- Real-time updates via React Query cache invalidation

**What Frontend Triggers:**
- Create comment API call (POST /api/v1/comments)
- Comments automatically loaded with job (embedded in DTO)
- Delete comment on confirmation (DELETE /api/v1/comments/{id})
- Add comment when creating stage (inline, included in stage creation request)

**What Frontend Must NOT Compute:**
- Comment ownership (backend provides via user_id)
- Backend enforces user can only delete own comments
- Comment scoping (backend provides pre-split job_comments in DTO)

**Backend Optimization:**
- Job-level comments embedded in Job DTO as `job_comments` field
- Eliminates separate API call for job comments
- Stage comments fetched separately or embedded with stages
- Frontend uses embedded data directly, no client-side filtering needed for job comments

---

### 🔹 Feature: Reminders

#### Purpose
Schedule future notifications for follow-ups, deadlines, or interviews.

#### User Flow
1. User views job
2. User creates reminder with:
   - Future timestamp (remind_at)
   - Message
   - Optional stage association
3. System saves reminder
4. User can mark reminder as done
5. User can view/filter reminders by done status

#### Business Rules

**Allowed:**
- Create reminder for job
- Optionally link reminder to stage
- Set future timestamp
- Mark reminder as done (is_done = true)
- View own reminders only

**Forbidden:**
- Create reminder without message or timestamp
- Set past timestamp (not enforced but illogical)
- Reminder on other users' jobs

**Edge Cases:**
- Reminder with stage_id = null: job-wide
- Reminder with stage_id set: stage-specific
- No automatic notifications (requires background worker)
- Marking done doesn't delete reminder (soft complete)
- Deleting job cascades to reminders
- Deleting stage orphans reminder (sets stage_id = null)

#### API Endpoints

**Note:** Reminder endpoints are defined in models but **not implemented in handlers/routes yet**.

**Expected Endpoints (if implemented):**
- POST /api/v1/reminders
- GET /api/v1/reminders
- PATCH /api/v1/reminders/{id}
- DELETE /api/v1/reminders/{id}

#### Backend Logic

**Create Reminder:**
1. Validate user authenticated
2. Validate message not empty
3. Validate remind_at timestamp provided
4. Validate job exists and belongs to user
5. If stage_id provided, verify stage belongs to job
6. Create reminder with is_done = false
7. Return reminder DTO

**List Reminders:**
1. Query reminders for user
2. Optional filter by is_done status
3. Optional filter by job_id
4. Order by remind_at ascending
5. Return reminder DTOs

**Mark Done:**
1. Validate user owns reminder
2. Update is_done = true
3. Return updated reminder DTO

**Delete:**
1. Validate user owns reminder
2. Delete reminder record

#### Frontend Responsibilities

**What Frontend Renders:**
- Reminder list (global or per-job)
- Reminder creation form
- Mark done checkbox
- Delete button

**What Frontend Triggers:**
- Create reminder API call
- Fetch reminders on page load
- Mark done on checkbox
- Delete reminder on confirmation

**What Frontend Must NOT Compute:**
- Reminder firing logic (requires backend background worker)
- Timezone conversion (store UTC, display in user locale)

**Current State:**
- Models and repository exist
- Handler/routes not yet implemented
- Feature planned but not exposed via API

---

### 🔹 Feature: Tags

#### Purpose
Categorize and filter applications, jobs, and companies with user-defined labels.

#### User Flow
1. User creates tag (e.g., "urgent", "remote", "dream-job")
2. User optionally assigns color
3. User applies tag to entities (applications, jobs, companies)
4. User filters by tags
5. User removes tags from entities
6. User deletes unused tags

#### Business Rules

**Allowed:**
- Create tag with name
- Optional color (hex code)
- Tag multiple entity types (polymorphic)
- Multiple tags per entity
- Same tag on multiple entities
- View own tags only

**Forbidden:**
- Create tag without name
- Tag name longer than 100 chars
- Tag other users' entities
- View other users' tags

**Edge Cases:**
- Tag name uniqueness per user (enforced by DB constraint)
- Color validation not enforced (any string accepted)
- Deleting tag cascades to tag_relations
- Deleting entity cascades to its tag_relations

#### API Endpoints

**Note:** Tag endpoints are defined in models but **not fully implemented in handlers/routes yet** (based on code inspection).

**Expected Endpoints (if implemented):**
- POST /api/v1/tags
- GET /api/v1/tags
- PATCH /api/v1/tags/{id}
- DELETE /api/v1/tags/{id}
- POST /api/v1/tags/{id}/apply (apply to entity)
- DELETE /api/v1/tag-relations/{id} (remove from entity)

#### Backend Logic

**Create Tag:**
1. Validate user authenticated
2. Validate name not empty (trim whitespace)
3. Check name uniqueness for user (DB constraint)
4. Create tag with optional color
5. Return tag DTO

**Apply Tag:**
1. Validate user owns tag
2. Validate entity exists and belongs to user
3. Validate entity_type is "job" or "company" (removed "application" in migration 000034)
4. Create tag_relation with entity_type and entity_id
5. Return success

**Remove Tag:**
1. Validate user owns tag_relation (via tag)
2. Delete tag_relation record

**Delete Tag:**
1. Validate user owns tag
2. Delete tag (cascades to tag_relations)

#### Frontend Responsibilities

**What Frontend Renders:**
- Tag list with color chips
- Tag creation form
- Tag multi-select on entity forms
- Tag filters on list pages
- Remove tag button per entity

**What Frontend Triggers:**
- Create tag API call
- Apply tag to entity
- Remove tag from entity
- Delete tag on confirmation

**What Frontend Must NOT Compute:**
- Which entities can be tagged (backend defines entity_type enum)
- Tag name uniqueness (backend enforces)

**Current State:**
- Models and repository exist
- Handler/routes not yet implemented
- Feature planned but not exposed via API

---

### 🔹 Feature: Stats Sharing (`modules/sharing`)

#### Purpose
Let users publish a read-only snapshot of their job search statistics (overview incl. rejected count + funnel) via a public link — a growth loop targeting job-seeker audiences on LinkedIn/Twitter.

Note: `rejected_applications` was added to the analytics overview (API + UI card) together with this feature — it is a subset of `closed_applications` (closed = rejected + offer + archived).

#### User Flow
1. User opens Analytics page and clicks "Share"
2. User sees a preview of exactly what will be published
3. User confirms → backend freezes current aggregates into a snapshot and returns a share link `/s/{token}`
4. User copies the link and posts it anywhere
5. Anyone opening the link sees the frozen stats (no auth required) with a "Track your job search with Cursopus" CTA
6. User can list and revoke share links; a revoked link stops working immediately

#### Business Rules

**Allowed:**
- Share on any plan (free included — growth feature, deliberately not plan-gated)
- Up to 20 active share links per user (`MaxActiveShares`)
- Multiple snapshots at different points in time

**Forbidden:**
- Personal identifiers in the public payload: no company names, resume titles, sources, user id, or email — aggregates only
- Guessable share URLs (token = 32 random bytes, base64url, 256-bit entropy)
- Search engine indexing of share pages (`noindex` meta + `X-Robots-Tag`)

**Edge Cases:**
- Snapshot is frozen at creation: later changes to jobs/stages do NOT update published shares
- Snapshot carries `schema_version` so future format changes can render old payloads
- Deleting a user cascades to their shares (FK `ON DELETE CASCADE`)
- Concurrent creates use single-statement check-and-insert against the cap
- Custom stage names ARE included in the funnel — the pre-publish preview is the user's consent step

#### API Endpoints

**Authenticated:**
- POST /api/v1/shares → freeze current stats, returns `ShareDTO {id, token, snapshot, created_at}` (409 `SHARE_LIMIT_REACHED` at cap)
- GET /api/v1/shares → list own shares
- DELETE /api/v1/shares/{id} → revoke (404 `SHARE_NOT_FOUND` if foreign/missing)

**Public (no auth, IP rate limit 30 req/min, key prefix `public_share`):**
- GET /api/v1/public/shares/{token} → `PublicShareDTO {snapshot, created_at}` (owner/id stripped)
- GET /api/v1/public/shares/{token}/preview-html → minimal HTML with Open Graph meta for social crawlers; humans hitting it directly are meta-refreshed to the SPA page `/s/{token}`

#### Backend Logic

**Create Share:**
1. Load overview + funnel from analytics repository (`StatsProvider` port, satisfied structurally)
2. Map into `StatsSnapshot` (schema_version=1, generated_at)
3. Generate token (crypto/rand 32 bytes → base64url, 43 chars)
4. Atomic insert while user is under `MaxActiveShares`, else `SHARE_LIMIT_REACHED`

**Storage:** `shared_stats` table (migration 000035): id UUID PK, user_id FK→users CASCADE, token TEXT UNIQUE, snapshot JSONB, created_at.

**OG preview:** nginx routes social-crawler user agents hitting `/s/{token}` to `preview-html`; og:title/description carry the headline numbers, og:image is the static `/og-image.png`.

#### Frontend Responsibilities

**What Frontend Renders:**
- Share button + modal on Analytics page (preview, create, copy link, list/revoke)
- Public page `/s/{token}` reusing Analytics presentational components, with CTA footer
- "Link revoked or not found" state for dead tokens

**What Frontend Must NOT Compute:**
- Snapshot contents (backend freezes them — frontend renders the returned snapshot verbatim)
- Token generation

---

### 🔹 Feature: In-App Support (`modules/support`)

#### Purpose
Let a signed-in customer send a message from inside the app; it is forwarded to
the support team over Telegram.

#### Business Rules

**Allowed:**
- Send a subject (min 3 chars) and message (min 10 chars), plus the page it was
  sent from
- Send at most 3 messages per 5 minutes (rate limited)

**Forbidden:**
- Sending anonymously — every route sits behind the auth middleware

**Edge Cases:**
- **A deployment can have no support channel at all.** The Telegram credentials
  are optional, and a self-hosted or preview environment usually has none.

#### API Endpoints

**GET /api/v1/support/status**
- **What:** `{ available: bool }` — whether this deployment has a support channel
- **State Read:** Configuration only
- **State Modified:** None
- **Why:** the UI calls it on mount to hide or disable the form, so the customer
  never composes a message that cannot be sent. Deliberately outside the
  submission rate limit — it is a cheap read.
- **Status:** ✅ IMPLEMENTED

**POST /api/v1/support**
- **What:** Send a support message. Body: `{ subject, message, page? }`
- **State Read:** User ID from the access token
- **State Modified:** None in this system; forwards to Telegram
- **Errors:** `400 VALIDATION_ERROR` · `401` ·
  `500 TELEGRAM_ERROR` (the channel exists but the send failed) ·
  **`503 SUPPORT_UNAVAILABLE`** (this deployment has no support channel)
- **Why 503 and not 404 or 500:** "there is no support channel here" is a
  first-class state, not a fault. It used to surface as a bare failure with the
  API URL in it; as its own status the UI can say so and point at email instead.
- **Status:** ✅ IMPLEMENTED

#### Frontend Responsibilities

**What Frontend Renders:**
- Support button and modal, hidden or disabled when `available` is false
- A localized "email us instead" message on `SUPPORT_UNAVAILABLE`

**What Frontend Must NOT Compute:**
- Whether support is configured (backend answers `/support/status`)

---

### 🔹 Feature: Cookie Consent (frontend only)

#### Purpose
Nothing analytics-shaped loads until the visitor has opted in. GA4, PostHog
and Metrilark are started from one place (`fe/src/shared/lib/consent.ts`) and are
gated on a decision stored in `localStorage` under `cookie-consent`.

#### Business Rules

- **Two answers, not one switch.** "Accept" starts the trackers; "essential
  only" is a *refusal* and starts nothing.
- **A stored decision names the policy it was given against**
  (`CONSENT_POLICY_VERSION`). Bumping it means the banner's description of what
  is collected has changed.
- **An acceptance does not carry over a policy change.** Consent has to be
  informed, and a yes given to a document that has since been rewritten was a
  yes to something else — so it is treated as undecided, the banner re-opens,
  and anything the old acceptance started is stopped and its identifiers
  cleared. The same applies to the two older storage formats (a bare
  `"accepted"` string, and a versionless object), neither of which can say what
  the visitor was shown.
- **A refusal does carry over — always.** Nothing about a rewritten policy turns
  "do not track me" back into an open question, so a stored `essential` is
  honoured whatever version it names, including the older formats. Re-asking
  everybody who had already declined, on every policy bump, is the nagging a
  stored refusal exists to end.
- **Withdrawal is as easy as consent** (GDPR art. 7(3)): the footer's "Cookie
  settings" link drops the decision, stops both vendors, and expires their
  first-party identifiers across every path and domain they could have been
  scoped to.
- **Unreadable or unrecognised values are treated as undecided.** That is the
  only safe direction to be wrong in.

#### Build-time note

The prerenderer seeds a refusal before rendering each route, so no snapshot
ships with the banner in it and nothing analytics-shaped runs during a build.
The seeded record deliberately carries **no** version — it is a refusal, so it
is honoured regardless — which removes the copy of `CONSENT_POLICY_VERSION` that
used to live in `fe/scripts/prerender.mjs` and drift silently.

---

## 5️⃣ State vs History (UNCHANGED PRINCIPLE - Updated Terminology)

### Current State Entities

**Purpose:** Represent "what is" right now

**Entities:**
- `Job.current_stage_template_id` → Which pipeline column the card is in. **This
  is the card's state**; the `status` enum it replaced is gone
- `Job.is_archived` → Is the card hidden from the active board and every metric?
- `Job.applied_at` → When the application went out (null = never applied). A
  display/measurement timestamp, not a status
- `Job.current_stage_id` → Which history row is the card's current one
- `JobStage.status` → `pending | active | completed | skipped | cancelled`
- `Reminder.is_done` → Is reminder complete?

**Characteristics:**
- Mutable (can be updated)
- Denormalized for performance
- Source of truth for queries like "show applied jobs in pipeline"
- Backend always provides current state, frontend never derives it

**Example:**
```json
{
  "id": "job-123",
  "is_archived": false,
  "applied_at": "2024-01-15T10:00:00Z",
  "current_stage_template_id": "col-applied",
  "current_stage_name": "Applied",
  "current_stage_id": "stage-456"
}
```
Frontend renders: the card in the "Applied" column, with its application date.

---

### Historical Record Entities

**Purpose:** Represent "what happened" over time

**Entities:**
- `JobStage` (renamed from ApplicationStage) → Timeline of interview stages (append-only)
- `Comment` → Timeline of notes (now job_id instead of application_id)
- `Reminder` → Scheduled future events (now job_id instead of application_id)

**Characteristics:**
- Append-only in practice (a row per column entry; only status/completion are edited)
- Never used to compute the card's current column
- Used for display, audit trail, the funnel and time-in-stage metrics
- Read by analytics as "the card reached this column", alongside the card's
  current column — a card created straight into Applied has a row for it

**Example:**
```json
[
  { "stage": "Applied", "started_at": "2024-01-15", "completed_at": "2024-01-16" },
  { "stage": "Phone Screen", "started_at": "2024-01-20", "completed_at": "2024-01-20" },
  { "stage": "Technical Interview", "started_at": "2024-01-25", "completed_at": null }
]
```
Frontend renders: Timeline showing progression

---

### How State Transitions Are Handled

**Adding a Stage:**
1. Create new JobStage record (history)
2. Update Job.current_stage_id (state)
3. Both operations in same transaction

**Completing a Stage:**
1. Update JobStage.status = "completed" (history)
2. Set JobStage.completed_at (history)
3. Job.current_stage_id unchanged (still points to this stage)

**Moving a card (the only state transition there is):**
1. Complete the card's active history row(s) — pending/skipped/cancelled rows untouched
2. Append an active history row for the target column (history)
3. Point `current_stage_id` / `current_stage_template_id` at it (state)
4. Stamp `applied_at` if it is NULL and the target column means the application
   is out; **an existing `applied_at` is never overwritten and never cleared** —
   moving a card back into the wishlist does not unsend the application
5. All of it in one transaction under the job's row lock

The old status transition — `saved → applied` stamping the date and a return to
`saved` clearing it — no longer exists; there is no status to transition.

---

### Why History Is NOT Source of Truth

**Anti-Pattern (Avoided):**
```typescript
// BAD: Computing state from history
const currentStage = stages
  .filter(s => s.status === 'pending')
  .sort((a, b) => b.started_at - a.started_at)[0];
```

**Correct Pattern:**
```typescript
// GOOD: State provided by backend
const currentStageId = job.current_stage_id;
const currentStage = stages.find(s => s.id === currentStageId);
```

**Rationale:**
- State is denormalized for performance (no joins needed)
- Business logic in backend only (frontend just renders)
- Clear contract: backend decides "what is," frontend displays
- Avoids ambiguity: "pending stages" could be interpreted multiple ways

---

## 6️⃣ Backend-First Contracts

### What Backend Guarantees

#### 1. Computed Fields

Backend provides derived fields so frontend doesn't compute them.

**Example: Stage Names**
```json
{
  "id": "stage-123",
  "stage_template_id": "template-456",
  "stage_name": "Technical Interview"
}
```
Frontend receives `stage_name`, not just `stage_template_id`.

**Example: Current Stage**
```json
{
  "id": "app-123",
  "current_stage_id": "stage-789"
}
```
Frontend uses `current_stage_id` directly, doesn't compute from stages.

---

#### 2. Referential Integrity

Backend enforces data relationships.

**Foreign Key Constraints:**
- `Job.resume_id` → `Resume.id` (SET NULL on delete)
- `Job.resume_builder_id` → `ResumeBuilder.id` (SET NULL on delete)
- `Job.current_stage_id` → `JobStage.id` (SET NULL on delete)
- `JobStage.stage_template_id` → `StageTemplate.id` (RESTRICT on delete)
- `Comment.job_id` → `Job.id` (CASCADE on delete)
- `Reminder.job_id` → `Job.id` (CASCADE on delete)

**Business Rules:**
- Cannot delete resume if used by active jobs
- Cannot delete stage template if used by job stages
- Deleting job cascades to job_stages, comments, reminders

---

#### 3. Validation Rules

Backend validates all inputs.

**Examples:**
- Email format validation (auth)
- Password strength (auth)
- Name not empty (companies, jobs, resumes, stage templates)
- Status enum validation (application.status must be "active" or "closed")
- Stage status enum validation (must be "pending" or "completed")

---

#### 4. Pagination

All list endpoints return paginated results.

**Format:**
```json
{
  "items": [...],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 45
  }
}
```

**Defaults:**
- limit: 20
- offset: 0
- max limit: 100

---

### What Frontend Relies On

#### 1. DTOs Include All Display Data

Frontend never fetches additional data to display entities.

**Example: Application DTO includes job and resume titles:**
```json
{
  "id": "app-123",
  "job_id": "job-456",
  "job_title": "Senior Engineer",
  "resume_id": "resume-789",
  "resume_title": "Technical Resume"
}
```
Frontend displays "Senior Engineer" without fetching job.

---

#### 2. Derived Flags

Backend provides boolean flags for UI decisions.

**Current Implementation:**
- `stage.status` → "pending" | "completed" (frontend renders badge)
- `application.status` → "active" | "closed" (frontend renders indicator)

**Potential Future Additions:**
- `can_delete` → Boolean indicating if user can delete
- `is_current_stage` → Boolean indicating if stage is current
- `has_comments` → Boolean indicating if entity has comments

---

#### 3. Error Codes

Backend returns structured error codes, not just messages.

**Format:**
```json
{
  "error_code": "APPLICATION_NOT_FOUND",
  "error_message": "Application not found"
}
```

**Error Codes:**
- `VALIDATION_ERROR` (400)
- `UNAUTHORIZED` (401)
- `{ENTITY}_NOT_FOUND` (404)
- `INTERNAL_ERROR` (500)

---

### Examples of Derived Fields

**Job List Response (enriched):**
```json
{
  "items": [
    {
      "id": "job-123",
      "title": "Senior Backend Engineer",
      "company_id": "company-456",
      "company_name": "TechCorp",
      "resume_id": "resume-789",
      "resume": {
        "id": "resume-789",
        "title": "Technical Resume",
        "type": "pdf"
      },
      "current_stage_id": "stage-111",
      "current_stage_name": "Technical Interview",
      "status": "applied",
      "applied_at": "2024-01-15T10:00:00Z",
      "last_activity_at": "2024-01-25T14:30:00Z",
      "is_favorite": true,
      "job_comments": [
        {
          "id": "comment-1",
          "content": "Great company culture",
          "created_at": "2024-01-15T10:05:00Z"
        }
      ]
    }
  ],
  "pagination": { "limit": 20, "offset": 0, "total": 45 }
}
```

**What Frontend Does NOT Do:**
- Fetch company to get name (backend provides `company_name`)
- Fetch resume to get details (backend provides nested `resume` object)
- Fetch stage to get name (backend provides `current_stage_name`)
- Compute current stage (backend provides `current_stage_id`)
- Compute last activity (backend provides `last_activity_at`)
- Fetch job comments separately (backend provides `job_comments` embedded)

---

### How Ambiguity Is Avoided

#### 1. Explicit State Fields

No implicit state derivation.

**Good:**
```json
{
  "current_stage_id": "stage-123",
  "status": "active"
}
```

**Bad (Avoided):**
```json
{
  "stages": [...]
}
// Frontend computes: "Latest stage with status=pending is current"
```

---

#### 2. Backend Validates Enums

Status values are validated server-side.

**Allowed:**
- `application.status`: "active" | "closed"
- `stage.status`: "pending" | "completed"
- `tag_relation.entity_type`: "application" | "job" | "company"

**Forbidden:**
- Any other string values
- Null where not allowed

---

#### 3. DTOs Are Explicit

Backend returns full DTO, not raw database models.

**DTO Transformation (Job Entity):**
```go
// Domain model (merged Job + Application)
type Job struct {
    ID string
    UserID string
    Title string
    CompanyID *string
    ResumeID *string
    ResumeBuilderId *string
    CurrentStageID *string
    Status string // saved|applied|on_hold|offer|rejected|archived
    AppliedAt *time.Time
    IsFavorite bool
}

// Enriched DTO (what API returns)
type JobDTO struct {
    ID string `json:"id"`
    Title string `json:"title"`
    CompanyID *string `json:"company_id,omitempty"`
    CompanyName string `json:"company_name"`
    Resume *ResumeDTO `json:"resume,omitempty"`
    CurrentStageID *string `json:"current_stage_id,omitempty"`
    CurrentStageName string `json:"current_stage_name,omitempty"`
    Status string `json:"status"`
    AppliedAt *time.Time `json:"applied_at,omitempty"`
    LastActivityAt *time.Time `json:"last_activity_at"`
    IsFavorite bool `json:"is_favorite"`
    JobComments []CommentDTO `json:"job_comments,omitempty"`
}
```

---

## 7️⃣ Cross-Feature Interactions

### Job → Stages → Comments

**Flow:**
1. User creates job (optionally links resume)
2. User transitions job to 'applied' → auto-stamps applied_at
3. User adds stage to job
   - Creates `JobStage` record
   - Updates `Job.current_stage_id`
4. User optionally adds comment when creating stage
   - Creates `Comment` with job_id + stage_id
5. User adds job-level comment later
   - Creates `Comment` with job_id, stage_id = null

**Dependencies:**
- Stages belong to jobs (FK cascade)
- Comments belong to jobs (FK cascade)
- Comments optionally link to stages (FK set null on delete)

**Data Consistency:**
- Deleting job → deletes job_stages and comments
- Deleting job_stage → orphans stage comments (sets stage_id = null)
- Comments persist even if stage deleted (job-scoped)

---

### Job → Company

**Flow:**
1. User creates company (optional, can exist standalone)
2. User creates job, optionally links to company
3. User can apply to job, adding resume and stages

**Dependencies:**
- Job can exist without company
- Job can exist without resume (in saved state)
- Applying job requires resume (enforced at application time)

**Data Consistency:**
- Deleting company → sets `job.company_id = null` (jobs remain, orphaned)
- Deleting job → cascades to job_stages, comments, reminders
- Jobs always have valid user_id

**Company Statistics (Enriched DTOs):**
- Companies aggregate job data via SQL JOINs
- Query chain: `company → jobs` (where jobs have applied_at IS NOT NULL for "applications")
- Aggregations computed at query time:
  - `applications_count`: COUNT WHERE applied_at IS NOT NULL
  - `active_applications_count`: COUNT WHERE status IN ('applied', 'on_hold')
  - `last_activity_at`: MAX of job updates, job_stages, comments (where applied_at IS NOT NULL)
- Status derived from aggregated data:
  - `idle`: No applications (applied_at IS NULL jobs don't count)
  - `active`: Has active applications (status IN ('applied', 'on_hold'))
  - `interviewing`: Applied jobs with multiple stages (> 1 stage)

---

### Stage Templates → Application Stages

**Flow:**
1. User creates reusable stage templates
2. User adds stage to job, selects template
3. Job stage references template via `stage_template_id`
4. Template provides stage name, order suggestion

**Dependencies:**
- Job stages reference templates (FK restrict)
- Cannot delete template if used by job_stages

**Data Consistency:**
- Updating template name doesn't affect existing job_stages
- Stage records are immutable snapshots

---

### Reminders → Jobs/Stages

**Flow:**
1. User creates or applies to job
2. User adds reminder for future follow-up
3. Reminder links to job (required)
4. Reminder optionally links to stage (e.g., "Prepare for technical interview")

**Dependencies:**
- Reminders belong to jobs (FK cascade)
- Reminders optionally link to job_stages (FK set null on delete)

**Data Consistency:**
- Deleting job → deletes reminders
- Deleting job_stage → orphans stage reminders (sets stage_id = null)
- Reminders persist at job level

---

### Tags → Multiple Entities (Polymorphic)

**Flow:**
1. User creates tag (e.g., "urgent")
2. User applies same tag to job
3. User applies same tag to company

**Dependencies:**
- Tags polymorphically link to entities via `tag_relations`
- One tag can link to multiple entity types (job | company)
- "application" entity_type removed in migration 000034 (merged into jobs)

**Data Consistency:**
- Deleting tag → cascades to all tag_relations
- Deleting entity → cascades to its tag_relations
- Tags are independent across entity types

---

### Pagination Affects All List Operations

**All list endpoints return paginated results:**
- GET /api/v1/jobs (unified, supports status filtering)
- GET /api/v1/companies
- GET /api/v1/resumes
- GET /api/v1/stage-templates

**Format:**
```
GET /api/v1/jobs?limit=20&offset=40&status=applied
```

**Backend Logic:**
- Default limit: 20
- Max limit: 100
- Offset: defaults to 0
- Returns total count for pagination controls

**Frontend Interaction:**
- Fetch page 1 on load (offset=0)
- User clicks page 2 → fetch with offset=20
- Display total pages: Math.ceil(total / limit)

---

## 8️⃣ Permissions & Constraints

### Authentication & Authorization

**Authentication:**
- JWT-based (access token + refresh token)
- Access token: short-lived (configurable, default 15min)
- Refresh token: long-lived (configurable, default 7 days)
- Bearer token in Authorization header

**Authorization:**
- All endpoints (except auth) require authentication
- User ID extracted from JWT access token
- All data scoped to user_id
- No cross-user data access
- No admin/roles (single-tenant per user)

---

### Data Ownership Rules

**Who Can Do What:**

| Action | Allowed | Forbidden |
|--------|---------|-----------|
| Create entity | Own user only | For other users |
| Read entity | Own data only | Other users' data |
| Update entity | Own data only | Other users' data |
| Delete entity | Own data only | Other users' data |

**Enforcement:**
- All service methods accept `user_id` parameter
- Repositories filter by `user_id`
- Foreign keys enforce referential integrity

---

### Implicit Assumptions

1. **Single User Mode:**
   - No sharing/collaboration features
   - No team workspaces
   - No permissions beyond user-level

2. **English Only (for now):**
   - User has `locale` field (prepared for i18n)
   - Frontend not localized yet
   - Backend not localized yet

3. **No File Storage:**
   - Resume file_url is string (external URL)
   - No file upload feature
   - User stores files elsewhere (Google Drive, Dropbox, etc.)

4. **No Email/Notifications:**
   - Reminders stored but not sent
   - No email integration
   - No push notifications
   - User checks app manually

5. **No Background Jobs:**
   - Reminder firing requires background worker (not implemented)
   - No scheduled tasks
   - All operations synchronous

---

### Current Limitations

#### 1. ✅ Comments Fully Implemented (Updated)

**Status:**
- ✅ Models exist (Comment with job_id, stage_id)
- ✅ Repositories exist (CRUD operations)
- ✅ Handlers registered in main.go
- ✅ API routes exposed
- ✅ Full CRUD available
- ✅ Embedded job comments in Job DTO

**Available Endpoints:**
- POST /api/v1/comments (Create comment on job or stage)
- GET /api/v1/jobs/{id}/comments (List all comments for job)
- DELETE /api/v1/comments/{id} (Delete comment)
- Inline comment support in POST /api/v1/jobs/{id}/stages

#### 2. Reminders Handlers Not Implemented

**Status:**
- Models exist (Reminder)
- Repositories exist (CRUD operations)
- Handlers NOT created
- API routes NOT exposed

**Future Work:**
- Create reminder handler
- Register in main.go
- Add routes to API
- Implement notification system

---

#### 3. Tags Not Implemented

**Status:**
- Models exist (Tag, TagRelation)
- Repositories exist
- Handlers NOT created
- API routes NOT exposed

**Future Work:**
- Create tag handler
- Create tag relation handler
- Register in main.go
- Add routes to API

---

#### 4. No Filtering/Search

**Status:**
- List endpoints return all user's data (paginated)
- No query params for filtering
- No search functionality

**Future Work:**
- Add query params (e.g., `?status=active`)
- Add search (e.g., `?search=engineer`)
- Add sorting (e.g., `?sort=applied_at:desc`)

---

#### 5. No Aggregations/Statistics

**Status:**
- No dashboard endpoint
- No summary statistics (total applications, active, closed)
- No timeline aggregations

**Future Work:**
- Add dashboard endpoint
- Add statistics (counts, averages, trends)
- Add timeline summary

---

#### 6. Limited Validation

**Status:**
- Basic validation (required fields, length limits)
- No advanced validation (URL format, date ranges)
- No cross-field validation

**Future Work:**
- Validate URL format for job.url, resume.file_url
- Validate date ranges (applied_at not in future)
- Validate stage order (must be sequential)

---

#### 7. No Bulk Operations

**Status:**
- All operations single-item only
- No batch create/update/delete

**Future Work:**
- Bulk stage creation (apply template sequence)
- Bulk application updates (close multiple)
- Bulk tag application

---

## 9️⃣ Known Trade-offs & Technical Debt

### MVP Shortcuts

#### 1. Entity-Based Timeline (Not Event-Based)

**Current:**
- Timeline derived from entities (stages + comments)
- No explicit `events` table
- No event types, actors, metadata

**Why:**
- Simpler to implement
- Sufficient for manual user actions
- No integrations yet (no system events needed)

**Risks:**
- Not truly immutable (stages can be deleted)
- No audit trail for entity changes
- Cannot track automated actions

**Migration Path:**
- See ADR-001 in ARCHITECTURE_DECISIONS.md
- Phase 1 (v1.5): Add events table, dual-write pattern
- Phase 2 (v2.0): System events for integrations

**Trigger:**
- When adding integrations (email, calendar, ATS)
- When compliance/audit trail required

---

#### 2. Application-Scoped Comments (Not Generic)

**Current:**
- Comments have `application_id` + nullable `stage_id`
- Not polymorphic (entity_type + entity_id)

**Why:**
- Strong referential integrity (FK to applications)
- Better performance (indexed FK)
- Simpler queries
- Only 2 entity types need comments (application, stage)

**Risks:**
- Schema change needed per new entity type
- Doesn't scale beyond 3-5 entity types

**Migration Path:**
- See ADR-002 in ARCHITECTURE_DECISIONS.md
- Option A: Add explicit FK columns (job_id, company_id)
- Option B: Migrate to generic model (entity_type + entity_id)

**Trigger:**
- When ≥4 entity types need comments
- When building "universal notes" feature

---

#### 3. ✅ Backend-Split Comments (Implemented)

**Current Implementation:**
- ✅ Backend embeds application-level comments in Application DTO
- ✅ Frontend receives `application_comments` array directly
- ✅ No client-side filtering needed for application comments
- ✅ Stage comments can be fetched separately or embedded with timeline

**Benefits:**
- Eliminates client-side filtering for application comments
- Single API call for application + comments
- Better performance (no separate fetch)
- Fully "backend-first" approach
- Clear separation of concerns

**Remaining:**
- Stage comments still fetched separately (acceptable for performance)
- Could embed stage comments with stages in future if needed

**Status:** Migration to backend-split comments completed as of Feb 1, 2026

---

### Deferred Architectural Decisions

#### 1. Event Sourcing

**Deferred:**
- Full event-sourced architecture
- Events as source of truth
- Projections from events

**Why Deferred:**
- Significant complexity
- Requires event versioning strategy
- Requires team training
- Current approach sufficient

**When to Revisit:**
- Need time travel (replay to any point)
- Need what-if analysis (replay with changes)
- Need perfect audit trail (compliance)
- Phase 5 (v4.0) in roadmap

---

#### 2. Notification System

**Deferred:**
- Email notifications
- Push notifications
- Reminder firing

**Why Deferred:**
- Requires background workers
- Requires email service integration
- Requires frontend notification UI
- MVP doesn't require it

**When to Revisit:**
- User feedback requests notifications
- Reminder feature needs to be actionable

---

#### 3. Real-Time Updates

**Deferred:**
- WebSocket connections
- Real-time timeline updates
- Collaborative editing

**Why Deferred:**
- Single-user system (no collaboration)
- Polling sufficient for now
- Additional infrastructure complexity

**When to Revisit:**
- Adding team/workspace features
- Need instant updates across devices

---

#### 4. Advanced Search & Filtering

**Deferred:**
- Full-text search
- Faceted filtering
- Advanced query builder

**Why Deferred:**
- Pagination sufficient for MVP
- User data volume low (<100 applications typically)
- Basic filtering can be added incrementally

**When to Revisit:**
- Users have 100+ applications
- User feedback requests search
- Need to filter by multiple criteria

---

### Areas Intentionally Simplified

#### 1. No Soft Deletes

**Current:**
- Hard deletes (records removed from database)
- No `deleted_at` timestamp
- No "undo delete" feature

**Why:**
- Simpler queries (no `WHERE deleted_at IS NULL` everywhere)
- Smaller database (no zombie records)
- GDPR-friendly (data actually deleted)

**Trade-off:**
- Cannot restore deleted data
- No audit trail of deletions

**Future:**
- Could add soft deletes if undo feature requested
- Could add delete events to events table (Phase 1)

---

#### 2. No Optimistic Locking

**Current:**
- No `version` field on entities
- No concurrent edit detection
- Last write wins

**Why:**
- Single-user system (no concurrent editors)
- Low risk of conflicts

**Trade-off:**
- If two devices open, second save overwrites first

**Future:**
- Add `version` field if concurrent editing becomes issue

---

#### 3. No Database Migrations Rollback

**Current:**
- Migrations run on startup (automatic)
- No rollback mechanism
- No versioned migration history

**Why:**
- Simpler deployment
- Forward-only database changes
- Rollback rarely needed in practice

**Trade-off:**
- Cannot easily rollback schema changes

**Future:**
- Could use migration tool (golang-migrate, goose)
- Could add versioned migrations with rollback

---

#### 4. No Rate Limiting

**Current:**
- No API rate limits
- No throttling
- Open to abuse

**Why:**
- Single-user deployment context
- No public API
- Low abuse risk

**Trade-off:**
- Could be overwhelmed by accidental loops or malicious use

**Future:**
- Add rate limiting middleware if deployed publicly

---

### Risks If System Grows

#### 1. Timeline Query Performance

**Risk:**
- Fetching all stages + comments for application
- N+1 queries if not optimized
- Performance degrades with 50+ stages

**Mitigation:**
- Currently: Queries are simple (indexed FK)
- Future: Add eager loading, query optimization
- Future: Pagination for timeline if needed

---

#### 2. Comment Filtering at Scale

**Risk:**
- Fetching all comments and filtering client-side
- Performance degrades with 100+ comments

**Mitigation:**
- Currently: Acceptable for <50 comments per application
- Future: Backend pagination/filtering (Phase 4)

---

#### 3. No Caching

**Risk:**
- Every request hits database
- No caching layer (Redis used for refresh tokens only)

**Mitigation:**
- Currently: Queries are fast (indexed, user-scoped)
- Future: Add caching for read-heavy endpoints

---

#### 4. No Background Jobs

**Risk:**
- Reminders stored but not fired
- No scheduled tasks for email, notifications

**Mitigation:**
- Currently: Feature not active (users check manually)
- Future: Add background worker (cron, celery, etc.)

---

#### 5. Frontend Coupling to API Structure

**Risk:**
- Frontend tightly coupled to API DTOs
- API changes require frontend updates

**Mitigation:**
- Currently: Acceptable for monolith
- Future: Introduce API versioning (v2, v3)
- Future: GraphQL for flexible queries

---

## 🔟 Future Extension Points

### How Current Design Supports Future Features

The current architecture is designed to support evolution without rewrites. Below are planned extensions with clear implementation paths.

---

### 1. Event-Based Timeline

**Current State:**
- Entity-based timeline (stages + comments)
- No events table

**Extension Path:**

**Phase 1: Add Events Table**
```sql
CREATE TABLE application_events (
    id UUID PRIMARY KEY,
    application_id UUID NOT NULL,
    event_type VARCHAR(50) NOT NULL,
    actor_id UUID,
    actor_type VARCHAR(20) DEFAULT 'user',
    payload JSONB,
    created_at TIMESTAMP NOT NULL
);
```

**Phase 2: Dual Write**
- Keep current entity updates (stages, comments)
- **Also** write corresponding events
- Timeline can read from either source

**Example:**
```go
func (s *JobService) AddStage(...) {
    // 1. Create stage (as before)
    stage := &JobStage{...}
    s.stageRepo.Create(ctx, stage)
    
    // 2. NEW: Log event
    event := &Event{
        JobID: jobID,
        EventType: "STAGE_ADDED",
        ActorID: userID,
        ActorType: "user",
        Payload: map[string]interface{}{
            "stage_id": stage.ID,
            "stage_name": template.Name,
        },
    }
    s.eventRepo.Create(ctx, event)
}
```

**Benefits:**
- Immutable audit trail
- Track system-generated events
- No breaking changes (additive only)

**Effort:** 2-3 days backend, 1 day frontend

**Trigger:** When integrations, compliance, or audit trail needed

---

### 2. System Events & Notifications

**Extension Path:**

**Phase 1: Expand Event Types**
```typescript
type EventType =
  | 'STAGE_ADDED' | 'COMMENT_ADDED'  // user actions
  | 'REMINDER_SENT' | 'EMAIL_OPENED'  // system actions
  | 'ATS_SYNC_COMPLETED' | 'CALENDAR_EVENT_CREATED'; // integrations
```

**Phase 2: Background Workers**
```go
// Cron job: Check reminders every minute
func (w *ReminderWorker) FireReminders(ctx context.Context) {
    reminders := w.repo.FindDue(ctx)
    for _, r := range reminders {
        // Send notification (email, push, etc.)
        // Log event
        w.eventRepo.Create(ctx, &Event{
            Type: "REMINDER_SENT",
            ActorType: "system",
            Payload: map[string]interface{}{
                "reminder_id": r.ID,
                "message": r.Message,
            },
        })
        // Mark reminder as done
        r.IsDone = true
        w.repo.Update(ctx, r)
    }
}
```

**Benefits:**
- Automated reminder notifications
- Email integrations
- System-generated timeline events

**Effort:** 3-4 days backend, 2-3 days frontend

**Trigger:** When automation or integrations added

---

### 3. Richer Collaboration

**Extension Path:**

**Phase 1: Add User Roles**
```sql
ALTER TABLE users ADD COLUMN role VARCHAR(20) DEFAULT 'user';
-- roles: 'user', 'coach', 'admin'
```

**Phase 2: Add Workspace/Team Concept**
```sql
CREATE TABLE workspaces (
    id UUID PRIMARY KEY,
    name VARCHAR(255),
    created_at TIMESTAMP
);

CREATE TABLE workspace_members (
    workspace_id UUID REFERENCES workspaces(id),
    user_id UUID REFERENCES users(id),
    role VARCHAR(20),
    PRIMARY KEY (workspace_id, user_id)
);

-- Scope entities to workspace
ALTER TABLE applications ADD COLUMN workspace_id UUID REFERENCES workspaces(id);
```

**Phase 3: Shared Comments**
```sql
ALTER TABLE comments ADD COLUMN visibility VARCHAR(20) DEFAULT 'private';
-- visibility: 'private', 'shared', 'public'
```

**Benefits:**
- Career coaches can view/comment on applications
- Team workspaces for job clubs
- Mentorship features

**Effort:** 2-3 weeks (major feature)

**Trigger:** User feedback requests collaboration

---

### 4. Advanced Filtering & Search

**Extension Path:**

**Phase 1: Query Parameters**
```
GET /api/v1/jobs?status=applied&company=TechCorp&stage=Interview
```

**Backend:**
```go
func (r *ApplicationRepository) List(ctx context.Context, userID string, filters Filters, limit, offset int) {
    query := "SELECT * FROM applications WHERE user_id = $1"
    args := []interface{}{userID}
    
    if filters.Status != "" {
        query += " AND status = $2"
        args = append(args, filters.Status)
    }
    // ... more filters
}
```

**Phase 2: Full-Text Search**
```sql
-- Add tsvector column
ALTER TABLE applications ADD COLUMN search_vector tsvector;

-- Create GIN index
CREATE INDEX idx_applications_search ON applications USING GIN(search_vector);

-- Update trigger
CREATE FUNCTION update_search_vector() RETURNS trigger AS $$
BEGIN
    NEW.search_vector := to_tsvector('english', 
        COALESCE(NEW.notes, '') || ' ' || 
        COALESCE((SELECT title FROM jobs WHERE id = NEW.job_id), '')
    );
    RETURN NEW;
END;
$$ LANGUAGE plpgsql;
```

**Benefits:**
- Find applications by keyword
- Filter by multiple criteria
- Advanced search UX

**Effort:** 1 week

**Trigger:** Users have 100+ applications, need to find specific ones

---

### 5. Integrations

**Extension Path:**

**Phase 1: Email Tracking**
```go
// Webhook from email service (SendGrid, Mailgun)
func (h *IntegrationHandler) EmailWebhook(c *gin.Context) {
    var webhook EmailWebhook
    c.BindJSON(&webhook)
    
    // Log event
    s.eventRepo.Create(ctx, &Event{
        ApplicationID: webhook.ApplicationID,
        EventType: "EMAIL_OPENED",
        ActorType: "integration",
        Payload: webhook.Data,
    })
}
```

**Phase 2: Calendar Integration**
```go
// Google Calendar API
func (s *ReminderService) CreateCalendarEvent(ctx context.Context, reminder *Reminder) error {
    event := &calendar.Event{
        Summary: reminder.Message,
        Start: &calendar.EventDateTime{DateTime: reminder.RemindAt},
    }
    _, err := s.calendarClient.Events.Insert("primary", event).Do()
    // Log event
    s.eventRepo.Create(ctx, &Event{
        EventType: "CALENDAR_EVENT_CREATED",
        ActorType: "integration",
    })
    return err
}
```

**Phase 3: ATS Integration (Greenhouse, Lever)**
```go
// Sync applications from ATS
func (s *ATSService) SyncApplications(ctx context.Context, userID string) error {
    atsApps := s.atsClient.GetApplications(userID)
    for _, atsApp := range atsApps {
        // Create or update local application
        // Log sync event
    }
}
```

**Benefits:**
- Email tracking in timeline
- Calendar sync for interviews
- ATS bi-directional sync

**Effort:** 1-2 weeks per integration

**Trigger:** User requests integration

---

### 6. Analytics & Dashboard

**Extension Path:**

**Phase 1: Add Dashboard Endpoint**
```go
type DashboardStats struct {
    TotalApplications int `json:"total_applications"`
    ActiveApplications int `json:"active_applications"`
    ClosedApplications int `json:"closed_applications"`
    
    AverageStages float64 `json:"average_stages"`
    AverageDaysToHire float64 `json:"average_days_to_hire"`
    
    TopCompanies []CompanyStat `json:"top_companies"`
    StageDistribution map[string]int `json:"stage_distribution"`
}

func (s *ApplicationService) GetDashboard(ctx context.Context, userID string) (*DashboardStats, error) {
    // Aggregate queries
}
```

**Phase 2: Timeline Aggregation**
```sql
-- Most active application periods
SELECT DATE_TRUNC('week', applied_at), COUNT(*)
FROM applications
WHERE user_id = $1
GROUP BY DATE_TRUNC('week', applied_at)
ORDER BY DATE_TRUNC('week', applied_at);
```

**Phase 3: Insights**
- "You're most successful with companies in X location"
- "Your average time to offer is Y days"
- "Your response rate is Z%"

**Benefits:**
- Visual dashboard
- Progress tracking
- Insights and recommendations

**Effort:** 1-2 weeks

**Trigger:** User wants analytics and trends

---

### 7. Mobile App

**Extension Path:**

**Phase 1: API Already Ready**
- REST API is device-agnostic
- JWT tokens work on mobile
- Pagination optimized for mobile

**Phase 2: Push Notifications**
```go
// FCM (Firebase Cloud Messaging)
func (s *NotificationService) SendPush(userID string, message string) error {
    tokens := s.getUserDeviceTokens(userID)
    for _, token := range tokens {
        s.fcmClient.Send(&messaging.Message{
            Token: token,
            Notification: &messaging.Notification{
                Title: "Reminder",
                Body: message,
            },
        })
    }
}
```

**Phase 3: Offline Support**
- Local storage on mobile
- Sync when online
- Optimistic UI updates

**Benefits:**
- Mobile access
- Push notifications
- Offline capability

**Effort:** 4-6 weeks (full mobile app)

**Trigger:** User requests mobile app

---

### Summary: Extension Readiness

| Feature | Current Support | Effort | Trigger |
|---------|----------------|--------|---------|
| Event-based timeline | Models ready | 2-3 days | Integrations, audit trail |
| System events | Event types expandable | 3-4 days | Automation |
| Notifications | Reminder model ready | 1-2 weeks | User requests |
| Collaboration | User model ready | 2-3 weeks | Career coaches |
| Search/filtering | Query patterns ready | 1 week | Large data volumes |
| Integrations | Webhook patterns ready | 1-2 weeks per | User requests |
| Analytics | Aggregation queries ready | 1-2 weeks | User wants insights |
| Mobile app | API device-agnostic | 4-6 weeks | User requests |

**Key Principle:** Build incrementally based on actual needs, not theoretical features.

---

## 📋 Appendix H: Recent Implementation Updates (February 2026)

### Companies Page Refactor

**Date:** February 1, 2026

**Overview:** Complete refactor of Companies List page with backend-first architecture, adding enriched DTOs, sorting, statistics, and improved UX.

#### Backend Enhancements

**CompanyDTO Enriched Fields:**
```go
type CompanyDTO struct {
    ID                      string     `json:"id"`
    Name                    string     `json:"name"`
    Location                *string    `json:"location,omitempty"`
    Notes                   *string    `json:"notes,omitempty"`
    CreatedAt               time.Time  `json:"created_at"`
    UpdatedAt               time.Time  `json:"updated_at"`
    ApplicationsCount       int        `json:"applications_count"`        // NEW
    ActiveApplicationsCount int        `json:"active_applications_count"` // NEW
    DerivedStatus           string     `json:"derived_status"`            // NEW
    LastActivityAt          *time.Time `json:"last_activity_at,omitempty"` // NEW
}
```

**Status Derivation Algorithm:**
```go
if applications_count == 0 → "idle"
else if max_stages > 1 → "interviewing"
else if active_applications_count > 0 → "active"
else → "idle"
```

**SQL Aggregation Pattern:**
- Uses CTE (Common Table Expression) to pre-compute application metrics
- LEFT JOINs: companies → jobs → applications
- Aggregates: COUNT(DISTINCT a.id), COUNT with FILTER
- Last activity: MAX(GREATEST()) across application updates, stages, comments
- Validates relationship chain: `a.user_id = j.user_id` (not `c.user_id`)

**New Endpoints:**
- `GET /api/v1/companies/:id/related-counts` - Returns jobs and applications counts for delete warnings

**Sorting Support:**
- Fields: `name`, `last_activity`, `applications_count`
- Directions: `asc`, `desc`
- Query params: `sort_by`, `sort_dir`

#### Frontend Features

**Company Cards Display:**
- Company name and location
- Status badge with color coding (idle=gray, active=green, interviewing=blue)
- Statistics: Total applications, Active applications
- Last activity timestamp (relative, e.g., "3 days ago")
- Notes preview (line-clamped to 2 lines)
- Quick action: "View Applications (N)" button

**Context Menu (⋮):**
- Edit action → Opens modal pre-filled with company data
- Delete action → Opens context-aware confirmation dialog

**Delete Confirmation:**
- Fetches related counts before showing dialog
- Shows warning if jobs or applications exist
- Specific messaging: "X jobs will lose company reference, Y applications affected"
- Prevents accidental data loss

**Sorting Controls:**
- Visual indicators for active sort
- Toggle between ASC/DESC on same field
- Persists sort state in component

**Empty States:**
- No companies: "Create your first company" with CTA
- Company with no applications: "No applications yet" message

**Navigation:**
- Clicking "View Applications" navigates to `/app/applications?company_id={id}`
- Provides filtered view of company's applications

#### Technical Details

**SQL Performance:**
- Single query returns all enriched data
- No N+1 queries
- Efficient aggregation with LEFT JOINs
- CTE pattern for complex calculations

**Frontend Architecture:**
- Zustand for state management
- React Query for data fetching
- No frontend computation of statistics
- Backend-first principle maintained

---

### Auth Persistence Implementation

**Date:** February 1, 2026

**Overview:** Implemented persistent authentication state across page refreshes using Zustand persist middleware and localStorage.

#### Problem Solved

Before: Users redirected to login on page refresh because auth state was stored in memory only.

After: Auth state persists across refreshes, with automatic token refresh on app load.

#### Implementation

**Auth Store with Persistence:**
```typescript
export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({ /* state */ }),
    { name: 'jobber-auth' } // localStorage key
  )
);
```

**localStorage Structure:**
```json
{
  "state": {
    "accessToken": "eyJhbGc...",
    "refreshToken": "eyJhbGc...",
    "user": { "id": "...", "email": "...", "name": "...", "locale": "en" },
    "isAuthenticated": true
  },
  "version": 0
}
```

**AuthProvider Component:**
- Wraps entire app (inside QueryClientProvider)
- Runs on app startup before rendering routes
- If a user is persisted, verifies the session via GET /api/v1/session (authenticated; the apiClient 401 interceptor transparently refreshes an expired access token and retries)
- Clears the session ONLY on an explicit 401/403 from the server; network failures, 404 and 5xx keep the user logged in (prevents logout on page reload during transient errors)
- Shows loading spinner during initialization
- Redirects to login if refresh fails

**Token Refresh Flow:**
1. App loads, AuthProvider checks localStorage
2. If refreshToken exists but accessToken expired → refresh
3. POST /api/v1/auth/refresh with refresh_token
4. Update localStorage with new tokens
5. Continue to app seamlessly

**API Client Enhancement:**
- Stores both access and refresh tokens
- On 401 response → attempts token refresh
- Retries original request with new token
- Clears auth and redirects to login if refresh fails

#### Benefits

✅ Users stay logged in across page refreshes  
✅ Automatic token refresh when expired  
✅ Seamless UX with loading states  
✅ Secure token rotation maintained  
✅ Multi-tab support via shared localStorage  

#### Security Considerations

- Tokens stored in localStorage (acceptable for this app's threat model)
- Refresh token rotation prevents replay attacks
- Backend still validates all tokens
- Users can manually logout to clear all tokens

---

## 📋 Appendix I: Current Implementation (October 2026)

Sections 1–10 of this document are the historical record and still describe the
phase-based board and the `status` enum in places. **Where they disagree with
this appendix, this appendix is what the code does.** It is deliberately
limited to the areas that changed: the pipeline model, the applied date,
field-scoped PATCH, analytics semantics, document autosave, list/board paging
and cache keys.

### I.1 The pipeline: a column, a kind, an archived flag

A card has exactly one position — `jobs.current_stage_template_id`, one of the
user's `stage_templates`. There is no `status` column, no `phase`, no derived
status and no base board columns. `jobs.is_archived` hides a card from the
active board and from every metric, orthogonally to its column.

Each column carries a `kind` — `saved | applied | response | interview | offer
| rejected | other` — which is the only thing any rule reads. The name and the
order stay purely the user's: renaming or dragging a column changes nothing
about what it means. `other` is the default for a column the user invented and
carries no analytics weight until they classify it in the stage UI. Migration
000047 added the column and backfilled only the names this app has ever seeded
itself (Wishlist · Applied · Screening · Technical/Final Interview · Offer ·
Rejected, matched case-insensitively); everything else stayed `other` on
purpose.

On the wire `kind` is **optional on input** (create and update) and **always
present on output** — a row with no stored kind is reported as `other`, so a
client can rely on the field.

### I.2 The applied date

`jobs.applied_at` is "when the application went out". One rule decides it
everywhere (`columnImpliesApplied`), and it is about meaning, not position:

| Target column's kind | Lands there → `applied_at` |
|---|---|
| `applied`, `response`, `interview`, `offer`, `rejected` | stamped (if not already set) |
| `saved` | not stamped |
| `other` / unset (legacy row) | stamped only if the column's `order > 0` |

The last row is deliberate backward compatibility: an unclassified column has
no meaning to read, so it behaves exactly as it did before kinds existed, and
classifying it takes over from the position. Every seeded column has a kind, so
this only affects columns the user invented.

Two properties hold everywhere:

- **An existing `applied_at` is never overwritten and never cleared.** Moving a
  card back into the wishlist does not unsend the application. (The old
  "returning to saved clears applied_at" behaviour is gone.)
- **A date the user supplied is always honored**, whatever the placement turns
  out to be.

**On create** (`POST /jobs`):

1. An explicit `stage_template_id` wins. The date is stamped if the column
   means applied; a supplied `applied_at` (RFC 3339) is kept as-is in UTC.
2. Otherwise a supplied `applied_at` places the card via a deterministic chain:
   the first `applied` column → else the first `response`/`interview`/`offer`
   column → else the first unclassified column after the initial one → else the
   first column that is not a rejection. A pipeline consisting of nothing but
   rejected columns falls through to its first column: the chain only ever
   places cards in columns the user owns, it never invents one, and failing the
   create would leave such an account unable to add a card at all. The supplied
   date is stored either way.
3. Otherwise the card was only bookmarked (the Chrome extension, and the create
   form with the toggle off), so it starts in the first `saved` column —
   wherever the user dragged it. Position cannot answer this either: taking the
   pipeline's first column stamped today's date on a bookmark as soon as the
   user pulled Applied to the front of their board. A pipeline with **no**
   `saved` column keeps the old placement, its first column, and is stamped
   when that column means the application is out — such a board has nowhere
   better, and the card's date must not disagree with the column it visibly
   sits in.

**Stage history on create.** A card whose starting column means applied gets its
first `job_stages` row right away, in the same transaction, dated from
`applied_at` when one was supplied — otherwise the funnel would only know the
card through its current position and time-to-response would have nothing to
measure from. A bookmarked card gets no history row, because nothing has
happened to it yet.

**Zero values.** `applied_at: "0001-01-01T00:00:00Z"` is treated as "not
supplied", so a client cannot date a card to year one.

### I.3 Field-scoped PATCH and clearing a field

`PATCH /jobs/{id}` writes **only the fields the request carries** and returns
the row the write produced. It is not a read-modify-write of the whole row: that
let two concurrent PATCHes overwrite each other's untouched fields, and let a
rename carry a stale `applied_at` / column over a move that had just committed.

- A field **absent** from the body is left alone.
- `company_id`, `resume_id`, `resume_builder_id`: an **explicit empty string
  clears** the link (written as SQL `NULL` — these are UUID columns, so writing
  `""` used to fail the cast and surface as a 500). A non-empty value is
  ownership-checked first.
- `resume_id` and `resume_builder_id` are mutually exclusive: setting one clears
  the other.
- The pipeline-owned columns (`current_stage_template_id`, `current_stage_id`,
  `applied_at`) are not in the statement at all. `POST /jobs/{id}/move`,
  `POST /jobs/{id}/stages` and `PATCH .../stages/{id}` own them.

**`PATCH /stage-templates/{id}` is field-scoped the same way.** `name`, `order`
and `kind` are three independent things — the user's label, the user's position
and the meaning every rule reads — so each is written only when the request
carries it, in one statement scoped to `id` + `user_id` that returns the stored
row. The whole-row version lost one of the two edits whenever a rename and a
reclassification overlapped: the statement that committed second carried the
other's pre-edit value back over the column, silently un-renaming a column or
restoring the kind the user had just changed. A body with no fields bumps
`updated_at` only; no row for this owner is a 404, decided by the write itself
rather than by a preceding read.

**Pipeline writes are serialized per card.** Move, AddStage, UpdateStage and
DeleteStage all begin by locking the job row (`SELECT … FOR UPDATE`, scoped to
`user_id`) and decide everything on the state read under that lock, never on a
copy fetched beforehand. Move also answers from a **fresh read taken after the
transaction ends**: the pre-transaction snapshot would otherwise report a title
a concurrent PATCH had already changed, and the frontend caches the move's
response. The re-read happens only after the lock is released, so it cannot hold
a pool connection while waiting for another.

### I.4 Analytics semantics

Every metric reads `stage_templates.kind`, never a name and never an order, and
excludes archived cards.

- A card **reached** a column when it sits there now (`current_stage_template_id`)
  **or** has a `job_stages` row for it — so progress still counts after the card
  moves on.
- **Response** = reached a column of kind `response`, `interview`, `offer` or
  `rejected`. A rejection is a response: it is the employer coming back, just
  with bad news. `applied` is not a response — sending the application is not a
  reply. One SQL predicate is shared verbatim by the overview, per-resume and
  per-source rates, so they cannot drift apart.
- **Interview** = reached a column of kind `interview`.
- **Rejected count** = non-archived cards whose *current* column is `rejected`.
- **Total = active + closed**, where closed is exactly the archived cards, so the
  headline numbers always add up.
- **Avg days to first response** = from `applied_at` (falling back to the card's
  creation for a card that was never applied to) to the first `job_stages` row in
  a response-kind column, clamped at 0 so a back-dated `applied_at` cannot go
  negative.
- **Funnel** buckets are the user's columns in order; each counts the cards whose
  furthest reached column is that one *or later*. The sets nest, so counts
  decrease monotonically and conversion stays inside 0–100%.

### I.5 Document autosave: serialize, flush, retry, recover

Resume-builder and cover-letter editing share `shared/lib/documentSync.ts`.

- **One save at a time per document.** The queue coalesces intermediate
  revisions: while a request is in flight, newer edits replace the pending
  snapshot instead of starting a second overlapping request. A request is only
  reported as synchronized when the editor still shows the same document and
  revision; otherwise the newest snapshot is persisted first.
- **Flush** (export, leaving the editor, an explicit save) awaits every
  registered write for that document — including section-level creates and
  deletes — via `allSettled`, not `Promise.all`, so a first rejection cannot let
  a document save start while a section write is still running.
- **Retry.** A failed section write is remembered with its retry closure;
  a user-requested flush or export retries it before giving up.
- **In-memory draft recovery.** A failed document save keeps the newest editor
  state as an unsaved draft (preferring the live document over the snapshot that
  failed). A refetch or a trip to another document merges that draft back on top
  of the fresh payload instead of silently replacing the user's work, and the
  save indicator reports `pending` / `failed` accordingly. The draft lives in
  module memory only — a page reload still loses it; persisting it is not
  implemented.
- **A stored save marks the document's own cache entry stale, and never
  refetches it.** `invalidateQueries({ refetchType: "none" })` on
  `["cover-letter", id]` / `["resume-builder", id]` means the next time the
  document is opened it is fetched again, while the open editor is left alone —
  refetching on every debounced save would replace the document under the
  cursor and clear the undo history. Without the invalidation the five-minute
  `staleTime` kept serving the pre-save payload, so reopening a document showed
  the revision from before the save and the next edit saved it back.
- **A payload is dated by when its request left the client, not by when it
  arrived.** Every read of a document's detail entry goes through the feature's
  tracked fetcher (`fetchCoverLetterDocument`, `fetchResumeDocument` — the
  resume thumbnails included, since they share the entry), which records the
  request's start time against the delivery. A payload whose request left at or
  before this client's last stored write cannot contain that write, so the
  editor opens the live document instead — or, with another document on screen,
  the revision the queue recorded as stored. Arrival time is not proof of
  anything: a GET issued before a save and delivered after it looks newer than
  the save, and adopting it undid work the server had already accepted
  (`pages/__tests__/EditorReopenFreshness.test.tsx`). When no tracked delivery
  matches the cache entry — data put there by hand, a response React Query
  discarded — the arrival time is used, which is all that is known then.
- **Dating, not cancelling.** Cancelling the in-flight GET when a write lands
  would also keep the pre-write response out, but React Query reverts a
  cancelled fetch, and a cancelled *first* load has no data to revert to — that
  would leave the editor on a document it never received. A GET issued after
  the write is always adopted, so the server stays able to tell the editor about
  changes made elsewhere.

### I.6 List URL state, board paging, cache keys

- The Jobs list state lives in the URL: `page` (1-based, capped at 10 000),
  `q` (trimmed, 100 chars max, debounced 300 ms), `sort`, `dir`, `archived`,
  `company_id` (dropped unless it is a UUID). Defaults stay out of the URL, so
  Back/Forward, refresh and copy-paste all restore the same list. Changing any
  filter resets to the first page.
- `GET /jobs` accepts `limit`/`offset` (default 20, capped at 500 by the shared
  pagination parser; the board asks for 100 a page), `status` as the
  archived filter (`""`/`active` = not archived, `archived`, `all`), `sort` as
  `field:dir` over `created_at | title | company_name | last_activity | status |
  applied_at`, `search`, `company_id`. Note the repository maps the column-order
  sort under the key `stage`, so `sort=status:*` currently falls back to
  `last_activity` — a known gap, not a contract.
- The **board pages like the list**: `useJobBoardQuery` is an infinite query of
  100 cards a page and reports how much of the pipeline is on screen. It used to
  ask for a flat 500 and render what came back, so card 501 existed in the list
  view and nowhere on the board. Duplicate ids across pages (a card whose
  `last_activity` changed under the offset window) are dropped, first occurrence
  winning, because dnd-kit cannot hold two draggables with one id.
- **Cache keys share one prefix.** The list query is
  `["jobs", "list", page, archived, sortBy, sortDir, search, companyId]` and the
  board query is `["jobs", "board", archived, sort, search, companyId]` — one
  entry per filter combination, both under `["jobs"]`, so every mutation that
  invalidates `["jobs"]` refreshes both views. Detail views use `["job", id]` and
  `["job-stages", id]`, which mutations invalidate alongside `["jobs"]`.
- **A document list key is never a prefix of a document detail key.** The
  factories are the single source of both spellings: `["cover-letters"]` /
  `["cover-letter", id]` and `["resume-builders"]` / `["resume-builder", id]`.
  React Query matches keys by prefix, so a shared one would mean every rename
  refetches the document the editor is showing, out from under the cursor. The
  rule is pinned against a real QueryClient in `coverLetterQueryKeys.test.ts`
  and `shared/lib/__tests__/resumeQueryKeys.test.tsx`.

### I.7 Billing in production: payments off, legacy rows preserved

Billing is implemented (Creem, ADR-0003) but **switched off in production**. The
deployment pins `FEATURE_PAYMENTS_ENABLED=false` and
`FEATURE_BILLING_WEBHOOK_ENABLED=false` in the `docker-compose.deploy.yml`
override it generates, and builds the frontend with `VITE_FEATURE_PAYMENTS=false`
— not via the server's `.env`, which CI never writes. With payments off only
`GET /api/v1/subscription` is registered; checkout, portal, change-plan and
cancel are not routes at all, and no webhook can write to a subscription row.
Plan limits and entitlement are unaffected: they read `plan` and `status`.

**Migration 000046 changes nothing.** It was written to reset every
`subscriptions` row whose `external_subscription_id` / `external_account_id` does
not look like Creem's (`sub_` / `cust_`) to the free plan, clearing the
identifiers, the period dates, `cancel_at` and `last_event_at`. Production holds
such a row, the reset is irreversible, and no one authorised destroying it, so the
migration is now an explicit no-op and every field of every row is preserved.
`be/tests/e2e/migration_creem_billing_test.go` runs the real migration files
45 → 46 → 47 and back against fixture rows and fails if any field moves; the
deploy workflow additionally compares a count and a full-record digest of those
rows before and after migrating, reporting only the count and a pass/fail verdict.

What to do with the legacy rows is **deferred** — a per-row decision, taken by a
person before go-live, not a side effect of a deployment. It matters then and not
now: the webhook's link guard refuses to replace a still-live
`external_subscription_id`, so a user whose row carries a legacy one could not
complete a first real Creem purchase. See ADR-0003, "Legacy billing rows".

---

### I.8 Free / Pro credits and bounded AI spending (2026-10-25)

Free grants **30 credits once per user**, without calendar resets. Pro costs
**$24 USD per month** and grants **500 credits per confirmed paid provider
period**. Credits do not roll over; opening Settings, recreating a subscription
row, replaying a webhook, upgrading or downgrading never creates another Free
grant. Enterprise is no longer sold. Existing documents and billing identifiers
are preserved. Resource caps are Free: 25 tracked jobs, 1 uploaded resume,
2 Builder Resumes, 1 cover letter; Pro: 100 / 10 / 10 / 10 respectively.

| AI operation | Credits per logical operation |
|---|---:|
| Resume tailoring (generation + independent audit) | 7 |
| Cover letter (generation + independent audit) | 5 |
| Resume / Job match | 5 |
| Resume import or extension Autofill extraction | 7 |
| Job-page parse, bullet suggestions, summary suggestions, improve text | 2 |
| ATS check | 3 |
| Interview plan / answer feedback / session summary | 8 / 3 / 5 |

Every application and extension AI start presents its credit cost and requires
explicit confirmation. The server remains authoritative. Cache hits and successful
workflow-result replays are free. The server reserves credits before preparation
or enqueue and charges once for a usable result. Stored workflows commit the
charge and result together. Synchronous requests commit the charge before
publishing a successful response. Failed or rejected results release reserved
credits, including when the server detects a disconnect before accepting a
synchronous result. Provider costs are accounted for separately.

User-requested interview retries keep the same credit operation but each new
provider attempt independently reserves dollars. SDK and automatic paid retries
are disabled. Legacy non-workflow requests accept an `Idempotency-Key` UUID bound
to method, path and actual body; another dispatch of that key fails with conflict.

**Provider spending is capped independently of credits.** Free retains its $3
lifetime allowance and each confirmed Pro period retains $5. The global provider
budget is **$10 per UTC calendar month**, set by `ai_budget.global_monthly_nanodollars`
in `be/config/plans.yaml`. A new month opens automatically at 00:00 UTC on the
first day. Restarts preserve spending. Missing or invalid policy provides zero
funding. A configuration failure disables the process's AI transport. This cap
bounds provider costs across all accounts. Taxes, fees and hosting remain separate.

Each provider stage atomically reserves its **full published context-window
liability plus server-capped output**, using integral nanodollars. There is no
approximate tokens-per-character admission claim. Sonnet 5.5 uses a 1,000,000-token
input ceiling at $2/M plus output at $10/M; Haiku 4.5 uses 200,000 input tokens at
$1/M plus output at $5/M. Only those model IDs and the operation-specific output
caps are admitted. Caching, tools, fast/priority/regional premium request fields
and unknown priced features are rejected. Sonnet tailoring preserves 1500 + 512
output tokens, cover letters 1500 + 768, low effort and the existing grounding
policy, with a shared 25-second deadline. Stage two is reserved only after stage
one; if its guard fails, unaudited output is not published. Large inputs,
concurrency and retained unknown costs can stop AI while credits remain.

Each attempt belongs to the UTC month of its reservation, timestamped after
locking the provider. Settlement (including zero), release, abort and recovery
adjust that original month. Unknown costs stay reserved there indefinitely
without reducing a later month's global budget. Grant spending still applies.
Accounting commits dispatch intent before HTTP can send any bytes. Provider
rejections (HTTP 4xx except 408, or 529), proven connection failures and
failures before the transport reads the complete request body settle to zero
against both global and grant spend. Dispatch history stays intact.

The transport wrapper seals the body against late reads before classifying
a failure. A request is possibly sent once the transport reads the declared
number of bytes or reaches EOF. With unknown length, any read counts.
Timeouts, cancellations and resets after that point retain the full reserve,
as do interrupted responses, HTTP 408 and all 5xx responses except 529.
Cover-letter generation can finish after disconnect within a 60-second work
deadline. The same result-based credit rules apply.

Monthly liability includes outstanding reservations. Each upward crossing of
50% ($5, WARN) or 80% ($8, ERROR) is logged once after commit and reported to
Sentry when enabled, with `budget_month` (`YYYY-MM`). Thresholds rearm after
a drop below them and at the start of each month.

A valid provider model and explicit input and output usage settle actual cost
even when later output validation or persistence fails. Missing, malformed,
premium or mismatched usage retains the full monetary reservation. A present, impossible response model/token/premium contract also persists a provider safety block across instances, restarts and budget reconfiguration until manual review; missing usage alone does not set that permanent block. Missing fields cannot mask other present contract violations. Token counts must be strict integral JSON numbers. Present but malformed optional cache/tool billing counters, their containers or service tier also retain the full reservation as unknown liability; omitted optional metadata remains allowed. Provider response failures count toward the circuit breaker; pre-dispatch allowance denials do not.
Monthly rollover leaves the provider block and circuit breaker unchanged. Five-minute
recovery releases **only undispatched** reservations via a state compare-and-set;
a late sender then cannot dispatch. Dispatched unknown liabilities have no TTL
refund. Pricing snapshot `anthropic-2026-10-25` records the assumptions; operators
must review current provider pricing before changing models/features or enabling
production. The guard cannot discover a future provider price change from token
counts alone.

`credit_grants`, `ai_credit_operations`, `ai_credit_attempts`,
`credit_payment_holds` and `ai_provider_budget` (migration 000052) are PostgreSQL
state. Migration 000061 adds `ai_provider_budget_months`, backfills all non-released
attempts by reservation month and assigns any excess cumulative liability from
deleted accounts to the migration month. The permanent provider row is locked
before the user and operation. Its limit applies monthly and its cumulative
allocation is maintained transactionally for rollback. Refund and dispute holds
serialize with paid grants. Account deletion preserves both ledgers and payment
holds. Rolling back 000061 drops only the monthly table. Rolling back 000052
still requires an empty, unblocked ledger under exclusive locks.

A Pro grant requires a signed matching-environment `subscription.paid`, the
server-owned customer/user/subscription link, the configured Pro product and a
valid UTC monthly period. Before each checkout the product is fetched and must
still be active, recurring every month, $24 USD, without a trial. Checkout pins
one unit and supplies no discount or custom-price input. A catalog price alone
never proves payment: the referenced transaction is fetched and must be a settled
USD subscription invoice, paid at least 2400 cents, with matching customer,
subscription and period, no discount and no refunded amount. Tax may increase
the total. Trials, zero/partial payments and discounts are not approved in this
policy. Grants deduplicate both transaction and subscription period independently
of lifecycle timestamps, so a newer scheduled cancellation cannot hide a genuine
late paid grant. `checkout.completed`, active/update/trial events never grant
credits. Full/partial refunds and disputes freeze unspent credits conservatively;
already incurred spend is never erased. Legacy paid rows get no synthetic Pro grant.

`GET /api/v1/subscription` adds `credits` (granted, used/reserved, remaining,
kind, optional paid period end, monetary limit and allocation in nanodollars) and
`credit_costs`. Legacy `usage.ai_requests` mirrors weighted credit usage and
`limits.max_ai_requests` mirrors the current grant. User grants have no UTC-calendar reset.
Common errors are 403 `CREDIT_UNAVAILABLE`, 503 `AI_BUDGET_REACHED` and
409 `AI_OPERATION_CONFLICT`. `Idempotency-Key` is CORS-allowed.

Web and extension Resume / Job match first use authenticated cache-only
`GET /api/v1/match-score?job_id=<uuid>&resume_id=<uuid>`. It validates UUIDs and
checks ownership of both the Job and Uploaded Resume before reading the cache.
A hit returns the saved `MatchScoreResponse` with `from_cache: true`, without
credit confirmation, subscription lookup, allowance checks, downloads or AI.
It remains available at balances 0–4 and while AI/provider funding is unavailable.
All GET responses, including errors, are `Cache-Control: private, no-store`.
Only 404 `MATCH_SCORE_NOT_READY` means an owned cache miss; auth, ownership,
validation, storage, transport and malformed-response failures stop the client.
GET never generates or persists a result. On an exact miss clients retain the
normal 5-credit confirmation and guarded `POST /api/v1/match-score`: insufficient
balance or cancellation sends no POST, and explicit acceptance sends one logical
paid request. The POST remains registered only when AI is configured; its credit,
budget and idempotency guards are unchanged. Leaving the originating web route,
form, Job or resume selection cancels pending lookup/confirmation UI effects.
The extension also binds matching to its originating save form, selected resume,
active browser tab/page and authenticated session. Save Another, changing those
contexts or closing the panel suppresses late results/errors and prevents a
pending lookup or credit read from opening confirmation or sending a paid POST.
Cancellation after paid dispatch suppresses stale UI without aborting its transport.

Extension Autofill has a free cache-only
`GET /api/v1/resumes/:id/autofill-profile`: a cache miss returns 404
`AUTOFILL_PROFILE_NOT_READY` without AI. Explicitly confirmed
`POST` on the same path performs extraction for 7 credits on Free or Pro; both
responses are private/no-store. Ownership is checked before cache or allowance.
Payment feature flags remain off in deployment; this implementation does not
activate checkout, edit secrets, touch a provider dashboard or send paid test calls.

---


## 📋 Appendix A: Complete API Endpoint Reference

### Authentication Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/auth/register | No | Create new user account |
| POST | /api/v1/auth/login | No | Authenticate and get tokens |
| POST | /api/v1/auth/refresh | No | Refresh access token |
| POST | /api/v1/auth/logout | Yes | Revoke refresh tokens |
| POST | /api/v1/auth/verify-email | No | Confirm an address with the emailed code |
| POST | /api/v1/auth/resend-verification | No | Re-issue the verification code |
| POST | /api/v1/auth/forgot-password | No | Email a password-reset code and deep link |
| POST | /api/v1/auth/reset-password | No | Set a new password from `{ email, code }` |

---

### Company Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/companies | Yes | Create company (returns enriched DTO) |
| GET | /api/v1/companies | Yes | List companies (paginated, sortable, enriched) |
| GET | /api/v1/companies/{id} | Yes | Get company details (enriched) |
| GET | /api/v1/companies/{id}/related-counts | Yes | Get counts of related jobs/applications |
| PATCH | /api/v1/companies/{id} | Yes | Update company (returns enriched DTO) |
| DELETE | /api/v1/companies/{id} | Yes | Delete company (orphans related jobs) |

**Enriched CompanyDTO Fields:**
- `applications_count`: Total applied jobs (WHERE applied_at IS NOT NULL) across all company jobs
- `active_applications_count`: Applied jobs with status IN ('applied', 'on_hold')
- `derived_status`: "idle" | "active" | "interviewing"
- `last_activity_at`: Latest activity from applied jobs/job_stages/comments

**Sorting Support:**
- Query params: `sort_by` (name|last_activity|applications_count), `sort_dir` (asc|desc)
- Default: name ASC

---

### Job Endpoints (Unified: Job + Application)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/jobs | Yes | Create job (saved card) |
| GET | /api/v1/jobs | Yes | List jobs (paginated, filterable by status, sortable) |
| GET | /api/v1/jobs/{id} | Yes | Get job details with timeline and comments |
| PATCH | /api/v1/jobs/{id} | Yes | Update job (auto-stamps applied_at on status transition) |
| DELETE | /api/v1/jobs/{id} | Yes | Delete job (cascades to stages, comments, reminders) |
| POST | /api/v1/jobs/{id}/favorite | Yes | Toggle favorite flag |

**Status Filter Backward Compatibility:**
- Empty status or `status=active` → `status != 'archived'` (Chrome extension compatibility)
- `status=all` → no filter
- `status={exact}` → exact match (saved|applied|on_hold|offer|rejected|archived)

**Sort Parameter:**
- Format: `sort=field:dir` (e.g., `sort=created_at:desc`)
- Fields: created_at, title, company_name, last_activity, status, applied_at
- Directions: asc, desc

---

### Resume Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/resumes | Yes | Create resume |
| GET | /api/v1/resumes | Yes | List resumes (paginated) |
| GET | /api/v1/resumes/{id} | Yes | Get resume details |
| PATCH | /api/v1/resumes/{id} | Yes | Update resume |
| DELETE | /api/v1/resumes/{id} | Yes | Delete resume |

---

### Job Stage Endpoints (Renamed: formerly Application Stage)

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/jobs/{id}/stages | Yes | Add interview stage to job |
| GET | /api/v1/jobs/{id}/stages | Yes | List stages for job (append-only history) |
| PATCH | /api/v1/jobs/{id}/stages/{stageId} | Yes | Mark stage completed |
| DELETE | /api/v1/jobs/{id}/stages/{stageId} | Yes | Delete stage (rarely used for cleanup) |

---

### Stage Template Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| POST | /api/v1/stage-templates | Yes | Create stage template |
| GET | /api/v1/stage-templates | Yes | List stage templates (paginated) |
| PATCH | /api/v1/stage-templates/{templateId} | Yes | Update stage template |
| DELETE | /api/v1/stage-templates/{templateId} | Yes | Delete stage template |

---

### Comment Endpoints

| Method | Path | Auth | Description | Status |
|--------|------|------|-------------|--------|
| POST | /api/v1/comments | Yes | Create comment on job or stage | ✅ IMPLEMENTED |
| GET | /api/v1/jobs/{id}/comments | Yes | List comments for job | ✅ IMPLEMENTED |
| DELETE | /api/v1/comments/{id} | Yes | Delete comment | ✅ IMPLEMENTED |

**Note:** Job-level comments are also embedded in GET /api/v1/jobs/{id} response as `job_comments` field.

---

### System Endpoints

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | /health | No | Health check (Postgres, Redis) |
| GET | /ping | No | Simple ping (returns pong) |
| GET | /api/v1/session | Yes | Session check for the SPA; 401 triggers the client-side token refresh flow. Deliberately not under /auth/* (the frontend 401 interceptor skips refresh for auth endpoints) |
| GET | /swagger/index.html | No | Swagger UI (dev only) |

---

### Planned Endpoints (Not Implemented Yet)

**Reminders:**
- POST /api/v1/reminders (link to job, not applications)
- GET /api/v1/reminders
- PATCH /api/v1/reminders/{id}
- DELETE /api/v1/reminders/{id}

**Tags:**
- POST /api/v1/tags
- GET /api/v1/tags
- PATCH /api/v1/tags/{id}
- DELETE /api/v1/tags/{id}
- POST /api/v1/tags/{id}/apply (job|company only; applications removed in 000034)
- DELETE /api/v1/tag-relations/{id}

**Subscriptions:**
- GET /api/v1/subscriptions (unified "jobs" limit; applications limit removed)

**Dashboard:**
- GET /api/v1/dashboard

---

## 📋 Appendix B: Database Schema Summary

### Core Tables

**users**
- id, email (unique), name, password_hash, locale
- Owns: all other entities

**companies**
- id, user_id, name, location, notes
- Relationships: jobs (optional)

**jobs** (CORE AGGREGATE - Merged; formerly "Job" + "Application")
- id, user_id, company_id (nullable), title, source, url, description, is_favorite
- is_archived (bool, default false — the only "closed" flag; the `status` enum was dropped)
- applied_at (nullable timestamp — when the application went out)
- resume_id (nullable), resume_builder_id (nullable; mutually exclusive)
- current_stage_template_id (nullable FK to stage_templates — **the card's state**)
- current_stage_id (nullable FK to job_stages — the current history row)
- Relationships: company (optional), job_stages (many, cascade), comments (many, cascade), reminders (many, cascade)
- `current_stage_template_id`, `current_stage_id` and `applied_at` are
  pipeline-owned: only Move/AddStage/UpdateStage write them, under the row lock.
  A `PATCH /jobs/{id}` never lists those columns at all

**resumes**
- id, user_id, title, file_url, is_active
- Relationships: jobs (many, set null on delete)

**stage_templates** (the user's pipeline columns)
- id, user_id, name, order
- kind ('saved'|'applied'|'response'|'interview'|'offer'|'rejected'|'other', NOT NULL default 'other', CHECK constraint; migration 000047 — replaced the dropped `phase`)
- Index: (user_id, kind) — every analytics metric filters on it
- Relationships: job_stages (many, restrict delete), jobs (many, via current_stage_template_id)

**job_stages** (Renamed: formerly "application_stages"; one row per column entry)
- id, job_id, stage_template_id, status, order, started_at, completed_at
- status CHECK: 'pending'|'active'|'completed'|'skipped'|'cancelled' (migration 000002)
- At most one row per job is 'active'; several may be 'pending'
- Relationships: job (required, cascade), template (required, restrict delete)

**comments**
- id, user_id, job_id, stage_id (nullable to job_stages), content
- Relationships: job (required, cascade), job_stage (optional, set null on delete)

**reminders**
- id, user_id, job_id, stage_id (nullable to job_stages), remind_at, message, is_done
- Relationships: job (required, cascade), job_stage (optional, set null on delete)

**tags**
- id, user_id, name, color
- Relationships: tag_relations (polymorphic)

**tag_relations** (polymorphic; entity_type removed 'application' in 000034)
- id, tag_id, entity_type ('job'|'company'), entity_id
- Relationships: tag (required, cascade), job/company (required, cascade)

**refresh_tokens** (auth)
- id, user_id, token_hash, expires_at, revoked_at
- Relationships: user

---

### Foreign Key Cascade Rules

**Cascade Delete:**
- user → companies, jobs, resumes, stage_templates, tags, comments, reminders
- job → job_stages, comments, reminders
- tag → tag_relations

**Restrict Delete:**
- resume → jobs (cannot delete if used; enforce resume XOR resume_builder_id at application time)
- stage_template → job_stages (cannot delete if used)

**Set Null on Delete:**
- company → job.company_id
- resume → job.resume_id (SET NULL, was RESTRICT on applications)
- resume_builder → job.resume_builder_id (SET NULL)
- job_stage → comment.stage_id, reminder.stage_id
- job_stage → job.current_stage_id

---

## 📋 Appendix C: Error Code Reference

### HTTP Status Codes

| Code | Meaning | Usage |
|------|---------|-------|
| 200 | OK | Successful GET, PATCH, DELETE |
| 201 | Created | Successful POST |
| 400 | Bad Request | Validation error, invalid input |
| 401 | Unauthorized | Missing or invalid token |
| 404 | Not Found | Entity not found |
| 409 | Conflict | Duplicate entity (e.g., email exists) |
| 500 | Internal Server Error | Unexpected server error |

---

### Error Code Strings

**Authentication:**
- `UNAUTHORIZED` (401)
- `INVALID_CREDENTIALS` (401)
- `INVALID_EMAIL` (400)
- `INVALID_PASSWORD` (400)
- `USER_ALREADY_EXISTS` (409)

**Validation:**
- `VALIDATION_ERROR` (400)
- `INVALID_PAGINATION_PARAMS` (400)

**Entities Not Found:**
- `JOB_NOT_FOUND` (404)
- `COMPANY_NOT_FOUND` (404)
- `RESUME_NOT_FOUND` (404)
- `COMMENT_NOT_FOUND` (404)
- `REMINDER_NOT_FOUND` (404)
- `STAGE_TEMPLATE_NOT_FOUND` (404)
- `JOB_STAGE_NOT_FOUND` (404)

**Business Logic Errors:**
- `COMPANY_NAME_REQUIRED` (400)
- `JOB_TITLE_REQUIRED` (400)
- `RESUME_TITLE_REQUIRED` (400)
- `CONTENT_REQUIRED` (400)
- `STAGE_NAME_REQUIRED` (400)
- `INVALID_STATUS` (400)

**Generic:**
- `INTERNAL_ERROR` (500)

---

## 📋 Appendix D: Pagination Format

### Request

```
GET /api/v1/{resource}?limit={limit}&offset={offset}
```

**Query Parameters:**
- `limit` (optional, default: 20, max: 100)
- `offset` (optional, default: 0)

---

### Response

```json
{
  "items": [...],
  "pagination": {
    "limit": 20,
    "offset": 0,
    "total": 45
  }
}
```

**Fields:**
- `items`: Array of DTOs
- `pagination.limit`: Items per page (as requested)
- `pagination.offset`: Starting index (as requested)
- `pagination.total`: Total count of items (all pages)

---

### Frontend Calculation

```typescript
const totalPages = Math.ceil(pagination.total / pagination.limit);
const currentPage = Math.floor(pagination.offset / pagination.limit) + 1;
const hasNextPage = pagination.offset + pagination.limit < pagination.total;
const hasPrevPage = pagination.offset > 0;
```

---

## 📋 Appendix E: Authentication Flow

### Registration Flow

```
1. User submits: email, name, password
2. Backend validates:
   - Email format
   - Email uniqueness
   - Password strength
3. Backend hashes password (bcrypt)
4. Backend creates user record
5. Backend generates JWT tokens:
   - Access token (short-lived)
   - Refresh token (long-lived)
6. Backend stores refresh token hash in database
7. Backend returns:
   {
     "user": { id, email, name },
     "tokens": { access_token, refresh_token }
   }
8. Frontend stores tokens in localStorage via Zustand persist:
   - Key: "jobber-auth"
   - Persists: accessToken, refreshToken, user, isAuthenticated
```

---

### Login Flow

```
1. User submits: email, password
2. Backend looks up user by email
3. Backend compares password hash (bcrypt)
4. If valid:
   - Generate new JWT tokens
   - Store refresh token hash
   - Return user + tokens
5. If invalid:
   - Return 401 INVALID_CREDENTIALS
```

---

### Token Refresh Flow

```
1. Frontend detects access token expired (401 response)
2. Frontend retrieves refresh token from localStorage
3. Frontend sends refresh token to /api/v1/auth/refresh
4. Backend validates refresh token:
   - Signature valid
   - Not revoked in database
   - Not expired
5. If valid:
   - Generate new access token
   - Generate new refresh token (rotation)
   - Revoke old refresh token
   - Return new tokens
6. Frontend updates localStorage with new tokens
7. Frontend retries original request with new access token
8. If invalid:
   - Clear localStorage
   - Redirect to /login
```

**App Initialization:**
- On app load, AuthProvider checks localStorage for tokens
- If refresh token exists, attempts to refresh access token
- Shows loading spinner during token validation
- Seamlessly continues to app if valid, redirects to login if invalid

---

### Logout Flow

```
1. User clicks logout
2. Frontend clears localStorage (tokens and user data)
3. Frontend sends access token to /api/v1/auth/logout
3. Backend extracts user_id from token
4. Backend marks all user's refresh tokens as revoked
5. Backend returns success
6. Frontend clears tokens from storage
```

---

## 📋 Appendix F: Frontend-Backend Contract Examples

### Example 1: Job List (with status filter)

**Frontend Request:**
```
GET /api/v1/jobs?limit=10&offset=0&status=applied&sort=created_at:desc
Authorization: Bearer {access_token}
```

**Backend Response:**
```json
{
  "items": [
    {
      "id": "job-123",
      "title": "Senior Backend Engineer",
      "company_id": "company-456",
      "company_name": "TechCorp",
      "resume": {"id": "resume-789", "title": "Technical Resume", "type": "pdf"},
      "current_stage_id": "stage-111",
      "current_stage_name": "Technical Interview",
      "status": "applied",
      "applied_at": "2024-01-15T10:00:00Z",
      "last_activity_at": "2024-01-25T14:30:00Z",
      "is_favorite": false,
      "created_at": "2024-01-15T10:00:00Z",
      "updated_at": "2024-01-25T14:30:00Z"
    }
  ],
  "pagination": {
    "limit": 10,
    "offset": 0,
    "total": 1
  }
}
```

**Frontend Display:**
- Renders job list in kanban or table view
- Shows status badge in column (applied, on_hold, offer, etc.)
- Shows enriched data (company_name, resume details, last_activity)
- Pagination controls (1 of 1 pages)

---

### Example 2: Job Detail with Timeline and Comments

**Frontend Request:**
```
GET /api/v1/jobs/job-123
GET /api/v1/jobs/job-123/stages
GET /api/v1/jobs/job-123/comments
```

**Backend Responses:**

**Job (with embedded job_comments):**
```json
{
  "id": "job-123",
  "title": "Senior Backend Engineer",
  "company_id": "company-456",
  "company_name": "TechCorp",
  "status": "applied",
  "applied_at": "2024-01-15T10:00:00Z",
  "resume": {"id": "resume-789", "title": "Technical Resume", "type": "pdf"},
  "current_stage_id": "stage-111",
  "current_stage_name": "Technical Interview",
  "last_activity_at": "2024-01-25T14:30:00Z",
  "is_favorite": true,
  "job_comments": [
    {
      "id": "comment-1",
      "stage_id": null,
      "content": "Great company culture",
      "created_at": "2024-01-15T10:05:00Z"
    }
  ]
}
```

**Job Stages:**
```json
[
  {
    "id": "stage-100",
    "stage_name": "Applied",
    "status": "completed",
    "started_at": "2024-01-15T10:00:00Z",
    "completed_at": "2024-01-16T09:00:00Z"
  },
  {
    "id": "stage-111",
    "stage_name": "Technical Interview",
    "status": "pending",
    "started_at": "2024-01-20T14:30:00Z",
    "completed_at": null
  }
]
```

**Comments (all):**
```json
[
  {
    "id": "comment-1",
    "stage_id": null,
    "content": "Great company culture",
    "created_at": "2024-01-15T10:05:00Z"
  },
  {
    "id": "comment-2",
    "stage_id": "stage-111",
    "content": "Prepare LeetCode problems",
    "created_at": "2024-01-20T14:35:00Z"
  }
]
```

**Frontend Display:**
- Details block: Shows job-level comments from embedded `job_comments` array
- Timeline: Shows job_stages with stage-specific comments
- Current stage indicator (uses current_stage_id = stage-111)
- No need to filter comments (backend provides pre-split data)

---

### Example 3: Add Job Stage with Inline Comment

**Frontend Request:**
```
POST /api/v1/jobs/job-123/stages
Authorization: Bearer {access_token}
Content-Type: application/json

{
  "stage_template_id": "template-456",
  "comment": "Scheduled for next Tuesday"
}
```

**Backend Logic:**
1. Create JobStage
2. Update Job.current_stage_id
3. Create Comment linked to job_stage (if comment provided)
4. Return stage DTO

**Backend Response:**
```json
{
  "id": "stage-222",
  "job_id": "job-123",
  "stage_template_id": "template-456",
  "stage_name": "Onsite Interview",
  "status": "pending",
  "order": 2,
  "started_at": "2024-01-25T10:00:00Z",
  "completed_at": null,
  "created_at": "2024-01-25T10:00:00Z"
}
```

**Frontend Actions:**
- Invalidates job_stages query (refetch)
- Invalidates comments query (refetch)
- Shows success toast
- Timeline updates automatically

---

## 📋 Appendix G: Architecture Principles Summary

### 1. Backend-First
- Backend owns all business logic
- Frontend is thin presentation layer
- No computed state in frontend

### 2. State vs History
- State: current_stage_id, status (mutable)
- History: stages, comments (append-only)
- State never derived from history

### 3. Modular Monolith
- Clean domain boundaries
- Hexagonal architecture (ports/adapters)
- Repository pattern for data access

### 4. User Data Ownership
- All data scoped to user_id
- Multi-tenancy at application level
- No cross-user access

### 5. Explicit Over Implicit
- Backend provides derived fields (stage_name)
- No frontend computation of business logic
- Clear contracts (DTOs, error codes)

### 6. Incremental Evolution
- Build what's needed now
- Clear extension points
- Documented migration paths

---

## 📄 Document Changelog

| Date | Version | Changes |
|------|---------|---------|
| 2026-10-12 | 2.1.2 | **Appendix I.7 added** — billing is off in production (both backend flags and the frontend flag pinned in the deployment, not in the server's `.env`), and migration `000046` is now an explicit no-op: the `subscriptions` rows holding non-Creem identifiers are preserved in full instead of being reset to the free plan. What to do with those rows is deferred to a reviewed, per-row decision before go-live. Covered by `be/tests/e2e/migration_creem_billing_test.go` and by a before/after preservation check in the deploy workflow. |
| 2026-10-12 | 2.1.1 | `PATCH /stage-templates/{id}` is field-scoped like `PATCH /jobs/{id}`: `name`, `order` and `kind` are each written only when the request carries them, in one statement scoped to `id` + `user_id` that returns the stored row. The previous whole-row write lost a field when a rename and a reclassification overlapped. Ownership is enforced by the write itself (404 when no row matches); an empty body bumps `updated_at` only. See **Appendix I.3**. |
| 2026-10-10 | 2.1 | **Appendix I added** — the current implementation of the areas that moved on since 2.0, and the section the rest of the document yields to where they disagree. Single-axis pipeline: the card's column IS its state, `status`/`phase` and the derived board columns are gone, `is_archived` is the only closed flag, and `stage_templates.kind` (migration 000047) carries a column's meaning so renaming/reordering changes nothing. `applied_at` follows the target column's kind rather than its position, is never overwritten or cleared, and a supplied date is always honored; a create with neither a column nor a date is a bookmark and lands in the first `saved` column, so a reordered board no longer dates it. `PATCH /jobs/{id}` is field-scoped (empty string clears, omitted leaves alone) and never touches pipeline-owned columns; pipeline writes serialize on the job row lock and Move answers from a post-commit read. Analytics counts responses/interviews by kind, excluding archived cards. Stage history: `pending`/`skipped`/`cancelled` rows survive every pipeline write, at most one row is `active`. Document autosave: serialized per document, flush awaits section writes, failed section writes retry, and a failed save leaves an in-memory draft the next load merges back. List state lives in the URL, the board pages at 100, and list/board cache keys share the `["jobs"]` prefix. |
| 2026-08-03 | 2.0 | **PERMANENT ARCHITECTURAL MERGE:** Jobs and Applications unified into single Job entity. Migration 000034 completed. Status enum: saved\|applied\|on_hold\|offer\|rejected\|archived. applied_at markers "is an application" state. Tables renamed: application_stages→job_stages, comments/reminders application_id→job_id. Tag relations: removed 'application' entity_type (job\|company only). Subscriptions: unified "jobs" limit (free 25, pro 100). All endpoint paths updated: /api/v1/applications/* removed, /api/v1/jobs/* unified. Backend-first enriched DTOs now include company_name, current_stage_name, last_activity_at. State vs History principle preserved with updated terminology. |
| 2026-02-01 | 1.2 | Comments API fully implemented and documented, embedded application comments in DTO, stage numbering fix |
| 2026-02-01 | 1.1 | Added status change modal UI pattern, multi-line comment support with textarea |
| 2026-02-01 | 1.0 | Initial comprehensive specification |

---

**End of System Specification**

This document represents the complete canonical reference for the Cursopus system as of August 3, 2026 (merged Job + Application architecture). All features, business logic, and architectural decisions are documented here for current and future team members.

## Job-specific interview preparation (October 22, 2026)

A Job card opens Interview preparation using the attached Builder Resume by
 default, with an explicit EN/RU/UK preparation language. Uploaded Resumes are
not inputs. This feature never edits the Job, its description or source Builder
Resume. Existing design, keyboard focus trapping and mobile Dialog layout apply.

The AI-generated plan explicitly labels likely questions as assumptions. It
contains requirements and experience mapping, technical/behavioral/situational
questions with purpose, difficulty, advice and exact source citations, hypothetical
STAR prompts, prioritized gaps/actions and questions for the interviewer. Missing
facts require clarification rather than invented experience. Scores describe
content, specificity and structure on an explained 0–4 scale; they do not predict
hiring outcomes.

Backend responsibilities:

- Own every Job/version/session/answer/operation lookup, including parent binding.
- Read Job context and allowlisted visible Builder Resume content in one
  repeatable-read snapshot. Contact details, hidden section content/metadata and
  layout data are not sent. Both `custom` and `custom_sections` visibility keys
  hide custom content. Hash material visible input and source title for staleness.
- Keep immutable plan versions, provenance, timestamps and studied question IDs.
  Source deletion preserves history and marks it stale. New AI work against stale
  data is rejected with SOURCE_CHANGED; saved plans, feedback and answers remain
  available and save/pause/finish remain available. Refresh preparation and start
  a session from the new version for further AI feedback.
- Admit answers under the session row lock against a 120,000-byte serialized AI
  input budget before persistence, with exact JSON escaping and reserved capacity
  for every potential followup/skipped answer. Source input is at most 48,000 bytes,
  original question context at most 24,000 bytes, and each followup context at most
  2,048 bytes. Reviews use lossless answer/question projections without previous
  feedback or timestamps. All answers accepted by this release remain summarizable;
  no truncation occurs. Feature migration 049 has never been deployed, so there are
  no earlier production interview sessions requiring a different input contract.
- Save each practice answer before any separate AI request. Answers are immutable;
  one answer per question. Session revisions serialize updates. Followups are
  actual answerable questions, at most one per original, without recursion.
  Sessions can skip, pause, resume and finish. Final review is requested separately
  after finishing, including an explanatory insufficient-evidence review when no
  answers were supplied.
- Persist logical AI operations in PostgreSQL. Request UUID receipts and body
  fingerprints replay committed objects; changed bodies conflict. Active plan
  deduplication includes owner, Job, Builder Resume, language and snapshot hash.
  New terminal generations create new versions. Feedback/summary deduplicate by
  immutable answer/session. Two application workers claim at most two globally
  running operations; 90-second leases and fencing tokens reject late results.
  Each attempt has an 80-second operation bound and a 60-second provider bound.
  Client disconnects do not own execution. Expired leases become interrupted and
  need explicit retry, with at most three attempts; SDK retries are disabled on
  this path. Exactly-once external provider execution after a crash is not claimed.
- Lock owned source parents/content/visibility in a read-committed dispatch guard,
  recheck the source hash, and keep those locks until net/http confirms the request
  body was written. Release before model response wait. A five-second connect/write
  timer cancels stalled dispatch; cleanup waits for the call to return. Disable
  redirects, transport body replay and SDK retries. Persist send intent before
  acquiring source locks, so a single-connection pool remains safe; a crash after
  intent is conservatively ambiguous. Known pre-dispatch failure restores the prior
  send state and refunds unused capacity. Lock relevant source rows again
  for a final coherent hash check/publication. No newly hidden content is resent;
  stale late results are discarded. Validate strict required JSON fields, bounds,
  enums, exact fact IDs and exact quotes. Positive review scores need an answer
  quote; absent answers cannot produce positive scores/strengths.
- Reject known stale requests before reservation. Reserve credits atomically
  with enqueue and charge once when a usable result is saved. Failed operations
  release reserved credits, including when the source changes during a provider
  attempt. A retry reacquires released credits for the same operation.
  Each provider attempt is accounted for separately under Appendix I.8.
- Coordinate legacy AI consumers through the same lock and ledger, with durable
  temporary reservations counted against the allowance. Their enforced 90-second
  request deadline is below the 120-second pending lifetime. Record commits usage
  idempotently; unsuccessful/rejected requests release unconsumed reservations.
  A crash/cleanup failure expires pending capacity instead of consuming it forever.
  Failed commit attempts retain the pending receipt and emit a sanitized signal.
- Apply the existing Redis user limiter plus PostgreSQL pending/rate guards
  (three pending operations per owner, ten newly enqueued operations per minute).
  Redis outage cannot remove the durable guard.

Frontend responsibilities:

- Choose source/language, browse server history and request mutations with stable
  UUID identities. History pages contain only metadata: 20 versions/sessions and
  30 operations; plans/facts/answers are fetched only for selected detail objects.
  Retain returned receipts outside the page in a bounded recovery cache and poll
  their owned read-only operation endpoint. Failed feedback/summary offers an
  explicit Retry; fetching a receipt never automatically starts paid work.
  Older is available when any resource window is full. Offset steps are 20;
  30-operation windows overlap intentionally, with no missing history.
- Present saved/queued/running/failed/retry/unavailable/quota/stale/interrupted
  states. Saved viewing remains available with AI disabled. Retried failed
  operations never create duplicate answers or charge twice for the same result.
  Explain the three-attempt limit and recovery choices. Show remaining serialized
  answer capacity and preserve drafts when admission fails. Drafts are scoped to
  session/question; reconcile persisted answers after a lost response. Confirm
  before replacing an unsaved draft with a new practice session.
- Save answers independently, then offer feedback; finish independently, then
  offer a final review. Clearly distinguish unsaved local drafts from server
  answers and warn before discarding a draft. Render model/user text as escaped
  React text. Exclude the entire sensitive dialog from PostHog autocapture/replay
  through `ph-no-capture` and `ph-sensitive`.

Authenticated API prefix: `/api/v1/jobs/:id/interview-prep`.

| Method/path | Responsibility |
| --- | --- |
| GET `?offset=0` | Bounded metadata history and AI availability |
| GET `/versions/:versionId` | Owned plan/facts/progress with live stale check |
| POST `/generate` | `{resume_builder_id, locale, key}` → durable operation |
| PUT `/versions/:versionId/studied` | `{question_id, studied}` → version |
| GET `/operations/:operationId` | Owned receipt/status outside the history page |
| POST `/operations/:operationId/retry` | Explicit bounded same-operation retry |
| POST `/sessions` | `{version_id, key}` → saved session |
| GET `/sessions/:sessionId` | Owned questions, immutable answers and reviews |
| POST `/sessions/:sessionId/answers` | `{question_id,text,skip,revision,key}` → saved session; no AI |
| POST `/sessions/:sessionId/action` | `{action:pause/resume/finish,revision,key}` → saved session |
| POST `/sessions/:sessionId/answers/:answerId/feedback` | `{key}` → operation |
| POST `/sessions/:sessionId/summary` | `{key}` → operation for finished session |

Migration `000049_interview_preparation` is additive, after current main's
`000048_comments_touch_updated_at_on_content_only`. It creates only feature
history/operation/receipt tables and durable temporary AI reservations. It does
not change existing tariffs, source data or historical usage records. Deploy code
only with these tables available. The established GitHub deployment workflow uses
`.github/scripts/release.sh` (until October 2026 `interview-preparation-release.sh`): immutable image digests are
prepared before a bounded frontend SIGQUIT drain and backend shutdown. The entry
point stays closed through backup checksum and isolated PostgreSQL 15 restore,
backend migration, exact clean-schema and authorization checks; frontend starts
last. Public frontend activation and recovery require bounded exact HTTP 200
readiness; redirects fail validation. Payments remain disabled without rewriting
server environment files.

Since the AI-credits release the helper accepts any clean live schema from 52 up to the
release's newest migration. It writes one rollback override per clean schema in that range,
mounting migrations only through that schema, so the previous backend never advances the
schema it finds; a dirty or out-of-range schema keeps the entry point closed. After a
committed release it deletes CI database dumps beyond the five newest, because each one holds
personal data, and runs `scripts/release/server-cleanup.sh`, keeping the replaced images as the
rollback target. Manual backups in `backups/` are left alone. The history below describes the original 48→49 rollout.

For application rollback at clean schema 61, retain the monthly table and use
the previous image with its bundled policy. The legacy backend updates only the
cumulative balance. After legacy writes, reconcile attempts, monthly allocations
and cumulative totals under the provider lock before re-enabling monthly admission.
Migration 000061 will not rerun automatically on that schema.

Rollback depends on the observed clean schema. At 48, restart the previous image
with its original migration source. At 49, the old 22561cb image additionally
requires the complete migration directory through 49 mounted read-only at
`/app/migrations`; otherwise its automatic migration startup fails. The mount is
retained for a frontend-only redeploy after application rollback at clean 49. Retain additive
tables and history. Dirty, unreadable or unexpected schema keeps the entry point
closed for recovery; never force the version or automatically migrate down. The down migration destroys feature history
and requires a separate authorized maintenance decision after backup.

Operational signals use operation ID/kind/attempt/duration/outcome, validation
failure, timeout, interruption, fencing and storage failures. No raw provider
errors, resume text or answers are logged. Synthetic verification and safe
release/rollback details are recorded in
`docs/qa/interview-preparation-2026-10-22.txt`.


## Private Job contacts (October 23, 2026)

Each owned Job has a Contacts card below its tags for recruiters and other hiring
contacts. A contact belongs to exactly one Job; it is visible only to the Job's
owner. The backend joins the contact to its parent Job on every read and write,
returns CONTACT_NOT_FOUND for an absent, foreign or mismatched parent/contact,
and removes contacts through the Job foreign key's delete cascade. Contact writes
do not update the Job, Stage History, Builder Resume, subscription or AI usage.

Name is required (1–120 Unicode characters after trimming). Role is optional
(up to 120), email optional (254), Telegram and LinkedIn optional (512), and note
optional (2,000; line breaks and tabs allowed). The server validates all fields,
rejects control characters outside the multiline allowance, and normalizes
Telegram usernames/allowlisted t.me URLs and LinkedIn /in/ profile URLs to HTTPS.
Arbitrary schemes, credentials, ports, queries and encoded path separators are
rejected. Email is a validated address, never an arbitrary link. POST/PATCH bodies
are bounded to 32 KiB. PATCH replaces the displayed contact fields as one record.

Authenticated API prefix: `/api/v1/jobs/:id/contacts`.

| Method/path | Responsibility |
| --- | --- |
| GET collection | Owned contacts ordered by creation time and ID; empty list is valid |
| POST collection | Validate fields and create contact (201) |
| PATCH `/:contactId` | Replace fields on the owned Job's contact (200) |
| DELETE `/:contactId` | Delete owned contact after UI confirmation (204) |

The frontend provides add/edit dialogs, delete confirmation, loading/empty/error
states, explicit retry, and preserves form values after failed saves. Name receives
initial focus, Tab stays inside dialogs, Escape restores the opener, and layout
works on narrow screens. Channel links are user-initiated; no automatic mail,
Telegram or LinkedIn message is sent. Contact text renders through escaped React
text. The card and both dialogs carry PostHog ph-no-capture/ph-sensitive and Sentry
sentry-block boundaries; action labels contain no contact name or other PII.
English, Russian and Ukrainian strings are included.

Migration `000050_job_contacts` creates only job_contacts, its bounds, primary key,
Job cascade foreign key and parent/creation/ID index. It does not rewrite existing
rows. The production workflow retains its race, coverage, integration and frontend
gates and the established release helper. A verified compressed/checksummed backup
and isolated network-none PostgreSQL 15 restore precede new backend startup. The
old frontend drains and the old backend is proven stopped first; the frontend
starts last after clean schema 50, protected-route, environment and full-record
preservation checks. Billing remains off and .env is never rewritten.

At clean 49, recovery mounts a separate migration directory ending at 49, so a
backup failure cannot apply 50. At clean 50, the previous 24762c1 backend requires
the complete through-50 directory mounted read-only at /app/migrations; that mount
is retained on a later frontend-only redeploy. Frontend-only deployment at 49
keeps schema 49. Dirty, unreadable or unexpected schema keeps entry closed. No
migration down, schema force or automatic database restore runs during recovery.

## Forms and mobile editing corrections (October 23, 2026)

- `GET /jobs` serializes an empty result as `items: []`, including an offset past
  the end. List and Board tolerate legacy `null` collections; Board stops paging
  on an empty page even when the reported total is stale.
- Company edits send only changed fields. An omitted `location` or `notes`
  remains unchanged; an explicit empty string clears it. External Uploaded
  Resume edits likewise omit an unchanged `file_url` and send `""` to remove it.
  A removed URL is returned as `null`, and no View Resume link is displayed.
  Existing URL normalization, scheme protections and ownership checks remain.
- A Job's empty resume selector explicitly clears **both** `resume_id` and
  `resume_builder_id`. Selecting either kind clears the other. The displayed
  selection follows the stored response; a failed selection preserves the
  previous attachment. PATCH omission still leaves the corresponding field alone.
- Only Job Title is required on the compact create form; other fields are
  identified as optional. Create and edit trim titles and reject whitespace-only
  input on the client and server, with localized field feedback. The already
  applied branch retains its optional resume and date fields.
- Stage editing starts from persisted values on every open. Cancel, Close,
  Escape and backdrop dismissal discard the draft; a failed save retains it.
  A pending save cannot close a newer editing session. Stage forms show positions
  starting at **1**, translating to the unchanged zero-based stored `order`.
  The stage's semantic kind remains independent of its name and position.
- On phones below 768px, Builder offers **Edit text / Preview**. Text mode uses
  the same inline fields, entries, section actions, persistence and document
  store in a fluid single-column view with readable text and touch controls.
  Escape, dates, undo and autosave retain their existing behavior. Preview fits
  the selected document design to the available width. Switching modes does not
  change saved template, typography, margins, skill display, visibility or order.
- Modern displays each saved volunteering description below its role and
  organization in desktop and mobile Preview, including two-column placements.
  Description line breaks are preserved and content renders as escaped text.
  Empty descriptions remain hidden in Preview and editable in the document.
- Cover Letter Template, Color, PDF and DOCX controls have localized accessible
  names. PDF/DOCX labels remain visible on phones. Template uses the shared
  dialog focus/keyboard lifecycle; Color closes with Escape and restores focus.
- Authenticated `GET /features/ai` returns only `{ "available": boolean }`,
  using the same configured capability that enables the existing AI handlers.
  It grants no entitlement and does not promise that a later request succeeds.
  Builder AI/ATS, Builder text/PDF import, Cover Letter AI and Job resume tailoring
  use this shared runtime availability. Known unavailability is explained before
  submission and disables the action. A failed probe remains unknown. Transient
  request failures show safe localized retry feedback while retaining input;
  import errors stay visible inline. No provider settings or details are exposed.

- Async form results are scoped to the form instance that submitted them. Company,
  Job, Uploaded Resume and Stage saves may refresh their originating collection
  after dismissal, but cannot close/reset a new form, show a stale notification
  or invoke old create/navigation callbacks. Text/PDF imports likewise ignore UI
  effects after their route/form unmounts, while refreshing the Builder list for
  a successfully created document.
- Global AI availability changes only for explicit `AI_UNAVAILABLE` /
  `AI_NOT_CONFIGURED` errors or a legacy non-JSON missing-route 404. Structured
  document/Job 404s and permission/plan 403s remain request-specific errors and
  do not disable AI for other documents. The API client records whether an error
  body was unstructured; valid JSON without an error code is still structured.

## Resume template field visibility corrections (October 24, 2026)

- Modern and Minimal render a saved certification issue date. Minimal also
  renders experience location and education GPA; empty optional fields remain
  hidden in Preview and editable in the document. Dates use the existing
  document date representation, and Modern sidebar metadata inherits its color.
  Its active date input uses dark text on the pale editing background.
- Minimal renders language proficiency using the same readable labels as other
  templates, including Full Professional, and supports editing the proficiency.
- Template Default displays saved skill levels in every template: Minimal uses
  text with level, and Creative, Elegant, Iconic, Bold, Timeline and Vivid keep
  their pill badges with a level added. Explicit Text Only and Pill Badge
  choices retain their name-only behavior. Changing template or display format
  does not alter saved field values.


## Administrator registration dashboard and test accounts (October 29, 2026)

The existing `/app/admin` page shows three server-calculated cards: total accounts,
registrations in the last seven calendar days, and registrations in the last thirty
calendar days. Its daily chart defaults to thirty days and can switch to seven;
the card windows retain their fixed meaning. All dates use `Europe/Kyiv`, including
today plus the previous six or twenty-nine dates. Today is partial, and rows later
than the single server `as_of` instant are excluded from every aggregate. Empty
days are returned explicitly with count zero. PostgreSQL `users.created_at` is a
UTC timestamp without time zone: query bounds are UTC-naive timestamps and daily
buckets explicitly interpret stored values as UTC before converting to Kyiv.
Neither database session timezone nor DateStyle changes the result.

`GET /api/v1/admin/stats?days=7|30&include_test=false|true` returns
`total_users`, `registrations_7_days`, `registrations_30_days`,
`daily_registrations: [{date: "YYYY-MM-DD", count}]`, `days`, `include_test`,
`timezone`, and `as_of`. Defaults are thirty days and exclusion of test accounts.
One SQL statement reads a consistent aggregate snapshot, returns at most thirty
daily groups, and exposes no individual account data. The statistics checkbox
only changes metrics: the paginated/searchable user list always includes all
accounts, and search does not filter the statistics.

Migration `000054_test_accounts` adds `users.is_test boolean NOT NULL DEFAULT
false`; existing accounts keep their identity and stay included in statistics.
The down migration removes only this metadata column, preserving user and access
records. `is_test` is exposed only in administrator list/detail DTOs. It is not a
self-service profile field. The dedicated endpoint
`PATCH /api/v1/admin/users/:id/test-account` accepts exactly `{is_test: boolean}`
and returns `{saved: true, is_test: boolean}`. Omitted/null/non-boolean and unknown
fields are rejected; repeating a desired value is idempotent. Marking/unmarking
changes only the flag, with no sign-in, verification, plan, billing, credit,
entitlement or manual-access effects.

Both new routes use the existing current-database-identity administrator guard:
authenticated, verified email in the configured administrator allowlist. Responses
are non-cacheable. The write also requires JSON and the existing trusted-origin
cookie/CSRF check; user IDs and all SQL inputs remain validated/parameterized.

The frontend retains the existing theme and provides pending, failure/retry,
empty, saved and refreshing feedback. An always-visible refresh action reloads the
current metric filter/range, is guarded during reads or test-flag writes, and the
snapshot label includes its date and time in Kyiv. A test-account action captures
the desired flag at click time, including when offline execution is delayed. Test accounts have a visible badge and a
reversible action in their details. Chart values have keyboard/native title labels
and an expandable exact-value table. Admin metrics cache keys include actor,
session and capability/statistics revisions; permission loss or account changes
cancel and remove protected statistics along with list/detail data. A test-flag
write fences every earlier metric response, pauses metric reads until all current
writes settle, and reloads all filter/range variants. Late success/denial from a
previous account cannot repopulate or revoke the current account's cache.

## AI assistant connection over MCP (November 13, 2026)

Pro and Enterprise users can connect an MCP client (Claude Code, Cursor and
others) to their workspace. The server lives in `modules/mcp` and uses the
official Go SDK in stateless Streamable HTTP mode with JSON responses, mounted at
`POST /api/mcp`. The server identifies itself as `cursopus`.

**Personal access tokens** (`modules/apitokens`, migration `000055_api_tokens`)
look like `jbr_pat_` plus 43 base62 characters. Only the SHA-256 hash is stored;
the plaintext is shown once at creation. Users create, list and revoke tokens in
Settings → "AI assistants (MCP)" (`GET/POST /api/v1/api-tokens`,
`DELETE /api/v1/api-tokens/:id`). Free users see an upgrade prompt instead.

**Request pipeline:** origin check → 120 requests/min per IP → token
authentication → paid-plan check (403 `PAID_FEATURE`) → 60 requests/min per user
→ 1 MiB body cap (413). The user id reaches tools only through the verified
token, never through tool arguments.

**Tools:** `list_stages`, `list_jobs` (filter by `stage_id`; the older `stage`
name is still accepted), `get_job`, `create_job`, `move_job`, `archive_job`,
`parse_job_page`, `list_resumes`, `get_resume`, `update_resume_section`,
`list_resume_snapshots`, `restore_resume_snapshot`, `tailor_resume`,
`apply_tailoring`, `check_match`, `generate_cover_letter` and
`get_resume_pdf_link`. Nothing can be hard-deleted; Jobs are archived instead.
Job descriptions are treated as untrusted data.

**AI credits** are charged exactly as on the web (tailor 7, cover letter 5,
match 5, job parsing 2) through the shared `BeginAIRequestScope`. Only a usable
result incurs a charge. Failed saves and other unsuccessful or rejected results
release reserved credits even after dispatch. Provider costs follow Appendix I.8.

**Resume snapshots** (migration `000056_resume_builder_snapshots`): an MCP
resume edit snapshots the resume at most once per 30 minutes, keeping the last
20. Restoring is transactional and itself creates a snapshot, so it can be undone.

**Audit log** (migration `000057_mcp_audit_log`): one row per tool call (tool
name, outcome, duration, token), written off the request path by a bounded
queue and drained on shutdown; unknown tool names are stored as `unknown_tool`
and each user keeps at most 500 rows. `GET /api/v1/api-tokens/activity` feeds
the recent-activity list in Settings.

**PDF export:** `get_resume_pdf_link` renders the Builder Resume, stores it at
`mcp-exports/{user}/{resume}.pdf` in object storage and returns a presigned link
valid for 15 minutes.

### MCP OAuth (November 14, 2026)

MCP clients can also connect without a personal token, through OAuth 2.1
(`modules/oauth`, migration `000058_oauth`). Cursopus is both the authorization
server and the resource server; the resource (token audience) is
`<origin>/api/mcp`.

**Discovery:** an unauthenticated `POST /api/mcp` answers 401 with
`WWW-Authenticate: Bearer resource_metadata=...`. Protected resource metadata
(RFC 9728) is served at `/.well-known/oauth-protected-resource` and
`/.well-known/oauth-protected-resource/api/mcp`; authorization server metadata
(RFC 8414) at `/.well-known/oauth-authorization-server`. The frontend nginx
proxies `/.well-known/oauth-*` to the backend.

**Clients:** dynamic registration (`POST /api/oauth/register`, RFC 7591,
10 per hour per IP, public clients only, `jbr_client_` ids) and client ID
metadata documents (an `https` URL as `client_id`). Metadata documents are
fetched with an SSRF-safe client (public addresses only, size and time caps,
at most 4 fetches at once), cached for 24 hours, and expired unreferenced
entries are pruned. Free users get 403 `PAID_FEATURE` before any fetch.

**Authorization:** `authorization_endpoint` is the SPA page `/oauth/authorize`
(never framed: `frame-ancestors 'none'`, `X-Frame-Options: DENY`,
`Referrer-Policy: no-referrer`). It loads `GET /api/v1/oauth/authorize/preview`
and submits `POST /api/v1/oauth/authorize` with `allow` or `deny`; both are
limited to 30 requests per minute per user and 60 per IP and require a trusted
Origin. Only the `code` response type with PKCE `S256` is accepted; the redirect
carries `code`, `state` and `iss` (RFC 9207). Signed-out users sign in or
register in a modal and return to the consent page; Free users can upgrade and
come back to the same request after checkout.

**Tokens:** `POST /api/oauth/token` exchanges a code (single use, 10 minutes;
reuse revokes the grant) for an access token `jbr_oat_` (1 hour) and a refresh
token `jbr_ort_` (30 days). Refresh tokens rotate; presenting an old one revokes
the whole grant. `POST /api/oauth/revoke` (RFC 7009, `none` auth) revokes the
grant by either token. Only SHA-256 hashes are stored.

**Grants:** Settings → "AI assistants (MCP)" lists connected apps
(`GET /api/v1/oauth/grants`) and disconnects them
(`DELETE /api/v1/oauth/grants/:id`), which revokes all of their tokens at once.
MCP requests with an OAuth token go through the same pipeline as personal
tokens (plan check, limits, audit log); activity is attributed to the app.

