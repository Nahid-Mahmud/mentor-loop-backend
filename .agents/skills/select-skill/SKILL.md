---
name: select-skill
description: >
  Analyze task requirements, inspect all available skills in the workspace and plugins,
  and select single or multiple relevant skills needed to complete the task.
  Use at task initiation, when starting non-trivial tasks, when deciding which skills
  apply, or when prompted to pick, find, or select skills.
---

# Select Skill

Systematic workflow to evaluate task requirements, discover available skills, and select single or multiple skills to guide task execution.

## When to Run

- At start of new tasks or features before writing code.
- When task spans multiple technical domains (e.g., schema migration + query optimization + API documentation).
- When user asks to pick, find, recommend, or load skills.
- When hitting unexpected domain-specific hurdles mid-task.

---

## Selection Workflow

### 0. Load Caveman First (Mandatory)

Before any other step, load the `caveman` skill in its default (full) mode, using the Skill tool if available, otherwise by reading `.agents/skills/caveman/SKILL.md`.

- Do this every time, even when no other skill matches the task.
- Already active in this session: keep it on, do not reload. If `ultracave` or `megacave` is active, keep that mode.
- User said "stop caveman" or "normal mode" in this session: respect it, skip this step.

### 1. Analyze Task Requirements

Break task into technical dimensions:

- **Data Layer:** Schema changes, relations, indexing, migrations, driver adapters.
- **ORM / Queries:** Prisma CRUD, transactions, aggregations, query tuning.
- **Authentication & Authorization:** JWT/bcrypt, Passport.js, OAuth, role checks.
- **API & Routing:** Express routes, controllers, services, OpenAPI/Swagger JSDoc.
- **Testing & Review:** Jest unit/integration tests, security review, audit logging.
- **Documentation & Architecture:** Technical guides in `docs/`, System Architecture Doc (`docs/sad.md`), READMEs.
- **Communication & UI:** Terse style, Chrome DevTools, accessibility, web standards.

### 2. Inspect Available Skills

Scan available skill directories and system registries:

- Workspace skills: `.agents/skills/` and `.claude/skills/`
- Plugin & global skills (e.g. `chrome-devtools`, `modern-web-guidance`, etc.)
- Review each skill's frontmatter `name` and `description`.

### 3. Match and Select Skills

Apply selection rules:

- **Single vs. Multi-skill:** Most real-world tasks require 2+ skills working together.
  - _Example:_ Adding a new Postgres table with Prisma requires:
    `database-design` (schema/indexes) + `prisma-cli` (migrate) + `prisma-client-api` (service queries).
  - _Example:_ Adding Google login requires:
    `passport-js` (strategy) + `database-design` (account table) + `prisma-cli` (migrate).
- **Rule of Specificity:** Prefer narrower, repo-tailored skills over generic skills.
- **Communication Mode:** `caveman` is always selected (see step 0) and does not count as a task skill match.

### 4. Load Selected Skills

For each selected skill:

- Read `SKILL.md` via `view_file` (or invoke skill tool if available).
- Extract mandatory rules, code patterns, and constraints.
- Announce selected skills to the user tersely before executing.

### 5. Dynamic Re-evaluation

If task scope changes or encounters new requirements during implementation, pause and evaluate whether an additional skill must be picked.

---

## Skill Selection Matrix (Repository Quick Reference)

| Task Domain                      | Primary Skill(s)                           | Secondary / Complementary Skill(s)     |
| :------------------------------- | :----------------------------------------- | :------------------------------------- |
| Database Schema / ERD Design     | `database-design`                          | `prisma-client-api`, `prisma-cli`      |
| Prisma CLI / Migrations          | `prisma-cli`                               | `database-design`, `prisma-upgrade-v7` |
| Prisma Queries / CRUD / Transact | `prisma-client-api`                        | `database-design`                      |
| Prisma Driver Adapters           | `prisma-driver-adapter-implementation`     | `prisma-postgres`                      |
| Prisma Postgres / Cloud DB       | `prisma-postgres`, `prisma-postgres-setup` | `prisma-client-api`                    |
| Prisma Compute Deployment        | `prisma-compute`                           | `prisma-cli`                           |
| Auth / OAuth / Social Login      | `passport-js`                              | `database-design`                      |
| Codebase Documentation / Guides  | `documentation`                            | —                                      |
| Communication Compression        | `caveman`                                  | —                                      |
