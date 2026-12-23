---
name: documentation
description: Technical documentation guidelines, codebase guide writing for docs/, README standards, and anti-AI tone rules. Use when writing or updating guides in docs/ (e.g. SAD, architectural deep-dives, developer recipes) or writing READMEs.
---

# Codebase Documentation & Guide Writing Guidelines

Standard operating procedure for writing and maintaining architectural guides, feature documentation in `docs/`, and `README.md` files in this backend repository.

---

## 1. Documentation Types in This Repository

Documentation in this project is split into two distinct tiers:

### Tier 1: The System Architecture Doc (`docs/sad.md`)

- **Purpose**: Fast onboarding map for any new engineer to become productive within 7 days.
- **Rule**: Overwrite stale sections in place. It is an up-to-date system map, **never** a historical changelog.
- **Triggers to update**:
  - New or removed modules under `src/modules/*`
  - Route table changes in `src/routes/index.ts`
  - Prisma schema modifications (models, relations, enums)
  - New required environment variables in `src/config/env.ts`
  - Middleware chain modifications in `src/app.ts`
  - External dependency integrations or auth flow changes

### Tier 2: Dedicated Deep-Dive Architectural Guides (`docs/<topic>-guide.md`)

- **Purpose**: Definitive, beginner-to-senior architectural manuals for complex subsystems (e.g. `docs/auth-guide.md`, `docs/enrollment-and-payment-guide.md`).
- **Standard Structure**:
  1. **Title & Purpose**: Clear statement of what the subsystem solves and who it is for.
  2. **Table of Contents**: Linked anchor list for rapid navigation.
  3. **Big Picture & Problem-First Opening**: Why do we need this? Concrete real-world pain point (latency, blocking, data loss, security flaw) without abstract theory.
  4. **Comparison Matrix**: Plain table comparing naive/synchronous vs. robust implementation.
  5. **Architecture & Request Flow**: ASCII diagrams showing data/request flow across client, middleware, controllers, services, and DB.
  6. **Repository Directory & File Map**: Concrete table of files involved, their roles, and why they exist.
  7. **Granular Breakdown**: Walkthrough of key types, functions, and configs with actual code snippets.
  8. **Step-by-Step Developer Recipes**: Practical 1-2-3 copy-paste recipes showing how developers use it in daily work.
  9. **Testing Strategy**: How to mock and test the feature using Jest and Supertest.
  10. **Production Hardening & Common Pitfalls FAQ**: Real failure modes, concurrency issues, cache invalidation gotchas, and security considerations.

---

## 2. Writing Style: Developer-to-Developer Human Voice

Write like a seasoned tech lead explaining the system to a peer over lunch: direct, pragmatic, respectful of reader time, and zero fluff.

### Avoid AI-Generated Feel (The Red Flags)

- ❌ **Superlative hype**: "revolutionary", "game-changing", "seamlessly integrates", "empower", "blazing-fast", "unleash", "world-class".
- ❌ **AI adjectives**: "effortlessly", "perfectly", "beautifully", "elegantly", "robust solution".
- ❌ **Bold section titles**: Never use `**Bold Header**` inside paragraphs or as ad-hoc subheaders. Use clean Markdown headings (`### Heading`).
- ❌ **Space-hyphen-space artifact**: Replace `-` with proper punctuation:
  - Use colon (`:`) when introducing an explanation, list, or definition (`**Token**: JWT signed with secret`).
  - Use semicolon (`;`) when connecting related clauses (`The database stores the hash; Redis stores the token cache`).
  - Use em dash (`—`) without flanking spaces or standard comma for parenthetical remarks.
- ❌ **Generic abstractions without code**: Never say "implement appropriate error handling". Show `throw new AppError(StatusCodes.BAD_REQUEST, 'Email already registered')`.

### Human Technical Voice Principles

- **Problem-first opening**:
  - ❌ _"Message queues are an asynchronous communication mechanism enabling distributed processing..."_
  - ✅ _"Imagine a user registers on your site. If sending the welcome email takes 3 seconds synchronously, the user stares at a loading spinner and 500 concurrent signups will crash your Node event loop. Here is how we fix it."_
- **Explain the 'Why' before the 'How'**:
  - Explain why an architecture decision was made (e.g. _"Why functional objects instead of classes? Because functional objects are tree-shakable, simple to mock with `jest-mock-extended`, and avoid `this` binding bugs."_).
- **Show ❌ / ✅ comparison blocks**:
  - Give developers immediate clarity by contrasting anti-patterns with repository-approved patterns.

---

## 3. Grounding in Active Code (Mandatory Pre-Writing Rule)

Never write documentation from memory or assumption. Always inspect the active codebase first:

1. **Verify paths**: Check exact paths under `src/` (e.g. `src/config/prisma.ts`, not `src/utils/prisma.ts`).
2. **Verify exports**: Inspect whether modules export named const objects (`export const UserService = { ... }`), router instances (`export const userRouter = router`), or middleware functions.
3. **Verify types & signatures**: Use actual TypeScript types from the code, Prisma models from `prisma/schema.prisma`, or Zod schemas.
4. **Verify error handling**: Reflect `AppError` and `StatusCodes` from `http-status-codes`, never raw Express errors.

---

## 4. Documentation Template for New Feature Guides

When tasked with creating a new guide in `docs/<feature>-guide.md`, follow this blueprint:

```markdown
# Comprehensive Guide: <Feature Name> in MentorLoop Backend

Welcome to the definitive guide for <Feature Name> in this codebase.

---

## Table of Contents

1. [Big Picture: Why Do We Need This?](#1-big-picture-why-do-we-need-this)
2. [High-Level Architecture & Flow](#2-high-level-architecture--flow)
3. [File & Directory Map](#3-file--directory-map)
4. [Granular Code Breakdown](#4-granular-code-breakdown)
5. [Step-by-Step Developer Recipes](#5-step-by-step-developer-recipes)
6. [Testing Strategy](#6-testing-strategy)
7. [Production Hardening & FAQ](#7-production-hardening--faq)

---

## 1. Big Picture: Why Do We Need This?

### The Problem

[Describe concrete scenario, latency impact, security issue, or failure mode without this feature]

### The Solution

[Explain what this feature provides and how it works in production]

### Comparison Matrix

| Scenario | Naive / Previous Approach | Current Implementation |
| :------- | :------------------------ | :--------------------- |
| ...      | ...                       | ...                    |

---

## 2. High-Level Architecture & Flow
```

[ASCII flowchart showing data flow across components]

```

---

## 3. File & Directory Map

| Path | Primary Responsibility |
| :--- | :--------------------- |
| `src/config/<file>.ts` | ... |
| `src/middlewares/<file>.ts` | ... |

---

## 4. Granular Code Breakdown

### a. Configuration & Safety Defaults (`src/...`)
[Code snippet + explanation of options, security limits, MIME whitelists, etc.]

### b. Route & Controller Integration (`src/...`)
[Code snippet showing request validation, auth checks, and controller response]

---

## 5. Step-by-Step Developer Recipes

### Recipe 1: Standard Usage in Route / Controller
[Ready-to-use snippet with imports]

### Recipe 2: Custom Configuration / Edge Case
[Snippet showing custom options or override]

---

## 6. Testing Strategy

[Unit or integration test snippet using Jest and Supertest]

---

## 7. Production Hardening & FAQ

### FAQ 1: [Common failure mode or question]
[Direct, technical answer explaining trade-offs and precautions]
```

---

## 5. Punctuation & Formatting Checklist Before Saving

Before finalizing any `.md` file in `docs/`:

- [ ] Anchor links in Table of Contents work and match lowercase header slugs.
- [ ] No double spaces or `-` space-hyphen-space artifacts.
- [ ] No promotional or buzzword adjectives.
- [ ] Code snippets specify exact language tag (`typescript`, `bash`, `sql`, `json`).
- [ ] File paths match actual repository file locations.
- [ ] Run `pnpm format` to guarantee Prettier compliance.
