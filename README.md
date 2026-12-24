# MentorLoop Backend

REST API for MentorLoop, a platform where instructors sell seats in live online courses and students enroll, pay and leave reviews.

![Node.js](https://img.shields.io/badge/Node.js-22%2B-5FA04E?logo=nodedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-6-3178C6?logo=typescript&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-7-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-4169E1?logo=postgresql&logoColor=white)

- Live app: <https://mentor-loop.nahid-mahmud.xyz>
- Live API: `https://mentor-loop.nahid-mahmud.xyz/api/v1` ([try `/courses`](https://mentor-loop.nahid-mahmud.xyz/api/v1/courses))

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Scripts](#scripts)
- [API Reference](#api-reference)
- [Architecture](#architecture)
- [Testing](#testing)
- [Deployment](#deployment)
- [Contributing](#contributing)
- [License](#license)

## Features

| Role       | What they can do                                                                                                      |
| :--------- | :-------------------------------------------------------------------------------------------------------------------- |
| Guest      | Browse, search, filter and sort courses; read reviews and instructor profiles                                         |
| Student    | Enroll, pay through Stripe Checkout, open meeting links after payment, cancel unpaid enrollments, review paid courses |
| Instructor | Manage own courses, meeting links and public profile; see enrollments, mark them as completed and view statistics     |
| Admin      | Manage categories, change user roles, block users, and view all payments and platform statistics                      |

Behavior worth knowing before you change the code:

- Sessions: JWTs live in `httpOnly` cookies. Each request reads the user from the database, so a block or role change applies at once.
- Seats: one database step checks and takes a seat, so two students cannot get the last one. A `CHECK` constraint backs this up.
- Payments: the Stripe webhook and the success page can both confirm a payment. The second confirmation changes nothing.
- Abuse protection: rate limits on the register, login and password reset routes, with optional reCAPTCHA v2.
- Course HTML: the server cleans it with `xss` before saving.

## Tech Stack

| Area              | Tools                                                    |
| :---------------- | :------------------------------------------------------- |
| Runtime           | Node.js, TypeScript, Express 5                           |
| Database          | PostgreSQL, Prisma 7 with the `pg` driver adapter        |
| Authentication    | Passport (local and Google OAuth 2.0), JSON Web Tokens   |
| Validation        | Zod                                                      |
| Security          | Helmet, CORS, `express-rate-limit`, bcrypt, reCAPTCHA v2 |
| External services | Stripe, Cloudinary, SMTP through Nodemailer              |
| Logging           | Pino                                                     |
| Quality           | Jest, Supertest, ESLint, Prettier, Husky, lint-staged    |

## Getting Started

### Prerequisites

- Node.js 22.22.1 or a later 22.x release, or Node.js 24 and up
- pnpm (the version is pinned in `package.json`)
- PostgreSQL, with one database for development and another for tests

### Installation

1. Clone the repository and install the packages. This also generates the Prisma client.

   ```bash
   git clone https://github.com/Nahid-Mahmud/mentor-loop-backend.git
   cd mentor-loop-backend
   pnpm install
   ```

2. Create the environment file, then set the database URLs, the three JWT secrets and `DEMO_PASSWORD`.

   ```bash
   cp .env.example .env
   openssl rand -hex 32 # run three times, once per JWT secret
   ```

3. Apply the migrations and add the sample data.

   ```bash
   pnpm db:deploy
   pnpm db:seed
   ```

4. Start the server.

   ```bash
   pnpm dev
   ```

The API runs at `http://localhost:5000/api/v1`. Check it with:

```bash
curl http://localhost:5000/api/v1/courses
```

### Demo Accounts

Use these accounts to try the [live app](https://mentor-loop.nahid-mahmud.xyz). The password for all three is `Demo-311ea7b7`.

| Role       | Email                    |
| :--------- | :----------------------- |
| Admin      | `admin@example.com`      |
| Instructor | `instructor@example.com` |
| Student    | `student@example.com`    |

On a local setup, `pnpm db:seed` creates the same accounts with the password from `DEMO_PASSWORD` in your `.env`. Set `DEMO_PASSWORD=Demo-311ea7b7` to use the same password as the live app. Running the command again resets the accounts.

## Environment Variables

[`.env.example`](.env.example) lists every variable with a comment. The server stops at startup if a required one is missing.

### Required

| Variable                                                                   | Purpose                                                         |
| :------------------------------------------------------------------------- | :-------------------------------------------------------------- |
| `PORT`                                                                     | Port of the HTTP server                                         |
| `NODE_ENV`                                                                 | `development`, `production` or `test`                           |
| `DATABASE_URL`                                                             | PostgreSQL connection string                                    |
| `FRONTEND_URL`                                                             | Allowed CORS origin, and the base of links back to the frontend |
| `ACCESS_TOKEN_JWT_SECRET`, `ACCESS_TOKEN_JWT_EXPIRATION`                   | Access token                                                    |
| `REFRESH_TOKEN_JWT_SECRET`, `REFRESH_TOKEN_JWT_EXPIRATION`                 | Refresh token                                                   |
| `FORGET_PASSWORD_TOKEN_JWT_SECRET`, `FORGET_PASSWORD_TOKEN_JWT_EXPIRATION` | Password reset token                                            |

The three secrets must all be different, or the server does not start.

### Optional

| Variable                                                               | Purpose                                        | When not set                                              |
| :--------------------------------------------------------------------- | :--------------------------------------------- | :-------------------------------------------------------- |
| `TEST_DB_URI`                                                          | Separate database for tests                    | Tests refuse to run                                       |
| `DEMO_PASSWORD`                                                        | Password of the demo accounts                  | `pnpm db:seed` fails                                      |
| `BCRYPT_SALT_ROUNDS`                                                   | Cost of password hashing                       | `12`                                                      |
| `LOG_LEVEL`                                                            | Pino log level                                 | `debug` in development, `info` in production              |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_CALLBACK_URL`      | Google login                                   | Google login is off                                       |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `MAIL_FROM`        | Password reset and enrollment emails           | Forgot password returns `503`; enrollments send no emails |
| `STRIPE_SECRET_KEY`, `STRIPE_WEBHOOK_SECRET`                           | Payments                                       | Checkout and the webhook return `503`                     |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Profile photos                                 | Photo uploads return `503`                                |
| `RECAPTCHA_SECRET_KEY`                                                 | Captcha on register, login and forgot password | The captcha is not checked                                |

### Stripe Webhook in Development

Use a test mode key, then forward events with the [Stripe CLI](https://docs.stripe.com/stripe-cli):

```bash
stripe listen --forward-to localhost:5000/api/v1/payments/webhook
```

Copy the printed `whsec_` value into `STRIPE_WEBHOOK_SECRET` and restart the server.

## Scripts

| Command             | Description                                 |
| :------------------ | :------------------------------------------ |
| `pnpm dev`          | Start the server and restart it on changes  |
| `pnpm build`        | Lint, then compile to `dist/`               |
| `pnpm start`        | Run the compiled server                     |
| `pnpm test`         | Run the tests against `TEST_DB_URI`         |
| `pnpm lint`         | Run ESLint                                  |
| `pnpm format`       | Format all files with Prettier              |
| `pnpm format:check` | Check the formatting without changing files |
| `pnpm db:generate`  | Generate the Prisma client                  |
| `pnpm db:migrate`   | Create and apply a migration in development |
| `pnpm db:deploy`    | Apply existing migrations                   |
| `pnpm db:studio`    | Open Prisma Studio                          |
| `pnpm db:seed`      | Add the demo accounts and sample data       |

## API Reference

All paths start with `/api/v1`. Login sets the `access_token` and `refresh_token` cookies; browser clients must send requests with credentials.

### Response Format

Success:

```json
{
  "success": true,
  "message": "Logged in successfully",
  "data": {},
  "statusCode": 200
}
```

Paginated lists also return `meta` with `page`, `limit`, `total` and `totalPages`.

Error:

```json
{
  "success": false,
  "message": "Log in to continue."
}
```

With `NODE_ENV=development`, errors also include `error` and `stack`.

### Authentication

| Method | Path                    | Access | Description                             |
| :----- | :---------------------- | :----- | :-------------------------------------- |
| POST   | `/auth/register`        | Public | Create a student or instructor account  |
| POST   | `/auth/login`           | Public | Log in with email and password          |
| GET    | `/auth/google`          | Public | Start Google login                      |
| GET    | `/auth/google/callback` | Public | Finish Google login                     |
| POST   | `/auth/refresh-token`   | Cookie | Renew both tokens                       |
| POST   | `/auth/logout`          | Public | Clear the cookies                       |
| POST   | `/auth/forgot-password` | Public | Email a reset link                      |
| POST   | `/auth/reset-password`  | Public | Set a new password with the reset token |

### Users

| Method | Path               | Access    | Description                                                 |
| :----- | :----------------- | :-------- | :---------------------------------------------------------- |
| GET    | `/users/me`        | Logged in | Get the current user                                        |
| PATCH  | `/users/me`        | Logged in | Change the name and photo (`multipart/form-data`, max 4 MB) |
| GET    | `/users`           | Admin     | List users; accepts `search`, `role`, `page`, `limit`       |
| PATCH  | `/users/:id/role`  | Admin     | Change a user's role                                        |
| PATCH  | `/users/:id/block` | Admin     | Block or unblock a user                                     |

### Categories

| Method | Path              | Access | Description       |
| :----- | :---------------- | :----- | :---------------- |
| GET    | `/categories`     | Public | List categories   |
| POST   | `/categories`     | Admin  | Create a category |
| PUT    | `/categories/:id` | Admin  | Update a category |
| DELETE | `/categories/:id` | Admin  | Delete a category |

### Courses and Reviews

| Method | Path                        | Access     | Description                                                                  |
| :----- | :-------------------------- | :--------- | :--------------------------------------------------------------------------- |
| GET    | `/courses`                  | Public     | List courses; accepts `search`, `category`, `level`, `sort`, `page`, `limit` |
| GET    | `/courses/:id`              | Public     | Get one course                                                               |
| GET    | `/courses/mine`             | Instructor | List own courses                                                             |
| GET    | `/courses/mine/:id`         | Instructor | Get one own course with its meeting links                                    |
| POST   | `/courses`                  | Instructor | Create a course                                                              |
| PUT    | `/courses/:id`              | Instructor | Update an own course                                                         |
| PUT    | `/courses/:id/meeting-link` | Instructor | Set the link of the course or of one session                                 |
| DELETE | `/courses/:id`              | Instructor | Delete an own course that has no seats taken                                 |
| GET    | `/courses/:id/reviews`      | Public     | List the reviews of a course                                                 |
| PUT    | `/courses/:id/reviews/mine` | Student    | Create or update own review of a paid course                                 |
| DELETE | `/reviews/:id`              | Student    | Delete own review                                                            |

`sort` accepts `price-asc`, `price-desc` or `seats`.

### Instructors

| Method | Path                                   | Access     | Description                                                        |
| :----- | :------------------------------------- | :--------- | :----------------------------------------------------------------- |
| GET    | `/instructors`                         | Public     | List instructor profiles                                           |
| GET    | `/instructors/me`                      | Instructor | Get own profile                                                    |
| PUT    | `/instructors/me`                      | Instructor | Update own profile                                                 |
| GET    | `/instructors/me/enrollments`          | Instructor | List enrollments in own courses; accepts `course`, `page`, `limit` |
| PATCH  | `/instructors/me/enrollments/complete` | Instructor | Mark paid enrollments as completed                                 |

### Enrollments

| Method | Path                                 | Access  | Description                                       |
| :----- | :----------------------------------- | :------ | :------------------------------------------------ |
| GET    | `/enrollments/mine`                  | Student | List own enrollments                              |
| GET    | `/enrollments/mine/summary`          | Student | Get course counts and total spent                 |
| GET    | `/enrollments/mine/course/:courseId` | Student | Get own enrollment in a course                    |
| GET    | `/enrollments/mine/:id`              | Student | Get one own enrollment                            |
| POST   | `/enrollments`                       | Student | Take a seat and create a pending enrollment       |
| POST   | `/enrollments/:id/checkout`          | Student | Get the Stripe Checkout URL                       |
| POST   | `/enrollments/:id/confirm-payment`   | Student | Check the payment with Stripe and save the result |
| PATCH  | `/enrollments/:id/cancel`            | Student | Cancel an unpaid enrollment and free the seat     |

### Payments and Statistics

| Method | Path                | Access           | Description                                 |
| :----- | :------------------ | :--------------- | :------------------------------------------ |
| GET    | `/payments/mine`    | Student          | List own payments; accepts `page`, `limit`  |
| GET    | `/payments`         | Admin            | List all payments; accepts `page`, `limit`  |
| POST   | `/payments/webhook` | Stripe signature | Receive `checkout.session.completed` events |
| GET    | `/stats/admin`      | Admin            | Get platform statistics                     |
| GET    | `/stats/instructor` | Instructor       | Get statistics for own courses              |

## Architecture

Each feature is a module under `src/modules`. A request passes through these layers:

```text
Route -> checkAuth -> validateRequest (Zod) -> Controller -> Service -> Prisma -> PostgreSQL
                                                                |
                                                                +-> Stripe, Cloudinary, SMTP

Any error -> globalErrorHandler -> JSON response
```

Public routes skip `checkAuth`, and routes without input rules skip `validateRequest`.

```text
.
├── prisma/
│   ├── migrations/      # SQL migrations
│   └── schema.prisma    # Models and enums
└── src/
    ├── config/          # Environment, Prisma, Passport, Stripe, Cloudinary, mailer, logger
    ├── errors/          # AppError
    ├── interfaces/      # Shared type declarations
    ├── middlewares/     # Auth, validation, rate limits, captcha, errors
    ├── modules/         # One folder per feature: route, controller, service, validation
    ├── routes/          # Mounts every module under /api/v1
    ├── seed/            # Demo accounts and sample data
    ├── tests/           # Jest and Supertest tests
    ├── utils/           # JWT, hashing, pagination, HTML cleaning
    ├── app.ts           # Express app
    └── server.ts        # Startup and graceful shutdown
```

### Enrollment Lifecycle

```text
PENDING --(Stripe confirms payment)--> PAID --(instructor marks it)--> COMPLETED
   |
   +--(student cancels)--> CANCELLED (the seat is free again)
```

## Testing

> [!WARNING]
> Tests delete data. `TEST_DB_URI` must point to a separate database. The test setup refuses to run if it equals `DATABASE_URL`.

Apply the migrations to the test database, then run the tests:

```bash
NODE_ENV=test pnpm db:deploy
pnpm test
```

Run one file:

```bash
pnpm test src/tests/auth.test.ts
```

The test setup replaces the Google, Stripe, Cloudinary, SMTP and captcha settings, so tests never use your real credentials.

## Deployment

The live API runs on Vercel. [`vercel.json`](vercel.json) sends every request to `dist/server.js`, so the project must be built first.

1. Set the [environment variables](#environment-variables) in the hosting dashboard, with `NODE_ENV=production`.
2. Run `pnpm db:deploy` against the production database.
3. Run `pnpm build`, then deploy.
4. In Stripe, add a webhook to `/api/v1/payments/webhook` for the `checkout.session.completed` event.
5. In the Google Cloud console, add the production `GOOGLE_CALLBACK_URL` as a redirect URI.

To host it on a regular Node.js server, run `pnpm start` after the build.

Rate limits are counted in memory. With several server instances, each one counts separately.

## Contributing

1. Create a branch from `main`.
2. Make the change and add tests for it.
3. Run `pnpm lint`, `pnpm format:check` and `pnpm test`.
4. Commit in the [Conventional Commits](https://www.conventionalcommits.org) style used in this repository, such as `feat: add course filters`.
5. Open a pull request.

A Husky pre-commit hook formats staged files with Prettier.

## License

No license has been granted. All rights reserved by the author.
