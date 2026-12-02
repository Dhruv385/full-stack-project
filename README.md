# Login and signup with httpOnly cookies, JWT, and refresh tokens

A small full-stack demo for learning authentication.

- **backend/**: NestJS with MongoDB/Mongoose (auth, users, protected admin user management)
- **frontend/**: React + TypeScript + Vite (login page, signup page, protected dashboard)

The backend was run and tested with curl (signup, expiry, refresh, rotation, reuse detection, logout, CORS).
The frontend type-checks and builds, but I could not click through it in a real browser here, so test it in yours.

## Run it

**1. Backend**
```bash
cd backend
npm install
cp .env.example .env        # configure MongoDB, JWT secrets, and bootstrap admin
npm run start:dev           # http://localhost:3001
```
Set `ACCESS_TTL_SECONDS=15` in `.env` while learning, so you can watch the refresh happen.
Start a local MongoDB server first, or set `MONGODB_URI` to your MongoDB Atlas connection string. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` (at least 12 characters) to create the first administrator. If that email already belongs to a user, startup promotes that account without changing its password.

Backend modules are organized under `backend/src`: `auth/` handles authentication routes, `users/` provides MongoDB user storage and profile routes, `admin/` exposes administrator APIs, and `common/` contains shared guards, email delivery, and environment configuration.

**2. Frontend**
```bash
cd frontend
npm install
cp .env.example .env        # Optional; defaults to the local backend
npm run dev                 # http://localhost:5175
```

Open http://localhost:5175, create an account, and you land on the dashboard.
Use `localhost` for both apps (not `127.0.0.1` for one and `localhost` for the other), otherwise the cookies will not be treated as same-site.

**3. Admin portal**
```bash
cd admin
npm install
cp .env.example .env        # Optional; defaults to the local backend
npm run dev                 # http://localhost:5177
```

Sign in using the configured administrator account. The portal checks access by requesting the protected admin users endpoint; regular accounts are not allowed into the admin area. Use **Users** to manage accounts, **Roles** to create roles and assign them to users, and **Permissions** to choose what each role can do.

## How the flow works

```
Signup / Login
  Browser ── POST /auth/login {email, password} ──► Server
  Browser ◄── Set-Cookie: access_token  (httpOnly, 15 min,  path /)
              Set-Cookie: refresh_token (httpOnly, 7 days,  path /auth)

Normal request
  Browser ── GET /profile/data (cookies sent automatically) ──► Server checks access token ──► 200

Access token expired
  Browser ── GET /profile/data ──► 401
  axios interceptor ── POST /auth/refresh (refresh cookie sent automatically)
  Server verifies refresh token, ROTATES it, sets new cookies ──► 200
  axios interceptor replays GET /profile/data ──► 200 (the user notices nothing)

Refresh token expired, revoked, or reused
  POST /auth/refresh ──► 401 ──► interceptor clears the user ──► ProtectedRoute sends them to /login
```

## Password reset API

The backend exposes these endpoints:

- `POST /auth/forgot-password` with JSON `{ "email": "you@example.com" }`. If the account exists, the server sends a reset link by SMTP and returns a generic response so the endpoint does not confirm whether the email is registered.
- `POST /auth/reset-password` with JSON `{ "token": "<token from the email link>", "password": "<new password>" }`. The password must be at least 8 characters. The link token expires after 30 minutes and can be used once.

Example requests:

```bash
curl -X POST http://localhost:3001/auth/forgot-password \
  -H 'Content-Type: application/json' \
  -d '{"email":"you@example.com"}'

curl -X POST http://localhost:3001/auth/reset-password \
  -H 'Content-Type: application/json' \
  -d '{"token":"<token-from-the-reset-link>","password":"new-password123"}'
```

Configure `FRONTEND_URL` and `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, and `SMTP_FROM` in `backend/.env`. Use credentials for a real SMTP account or a mail-testing service; never commit them. SMTP failures are logged by the backend and reported as an error response. After a successful reset, the refresh session is revoked; already-issued access tokens remain valid until they expire.

Users, password hashes, refresh-token hashes, and password-reset hashes are stored in MongoDB. Configure a persistent MongoDB instance and secure credentials before using the app beyond local development.

## Admin API

The admin module protects these endpoints with both the access-token cookie and the user's current MongoDB role:

- `GET /admin/users?page=1&limit=20&search=Jane` — paginated user list with case-insensitive partial name search; each user includes `name`, `email`, `lastLoginAt`, and `status` (`active` or `inactive`)
- `GET /admin/users/:id` — get a user
- `PATCH /admin/users/:id` — update `name`, `email`, `role` (`user` or `admin`), and/or `isActive` (`true` or `false`)
- `PATCH /admin/users/:id/permission-role` — assign a permission role using `{ "permissionRoleId": "<role-id>" }`
- `DELETE /admin/users/:id` — delete a user
- `GET /admin/roles` — list permission roles
- `POST /admin/roles` — create a read-only role using `{ "name": "Note Reviewer" }`
- `PATCH /admin/roles/:id` — rename a custom role using `{ "name": "Note Reviewer" }`; default roles cannot be renamed
- `PATCH /admin/roles/:id/permissions` — set `readNotes`, `createNotes`, `updateNotes`, and `deleteNotes` booleans
- `DELETE /admin/roles/:id` — delete an unassigned custom role; default roles cannot be deleted and roles assigned to users must be reassigned first

Sign in through the normal `/auth/login` endpoint as the configured administrator; the browser sends its httpOnly access cookie automatically. Admin responses never include password hashes or token hashes. An admin cannot delete or demote their own account, and the last administrator cannot be demoted or deleted.

New accounts receive the default **Viewer** role. The backend creates default Viewer, Note Writer, Note Editor, and Note Manager roles at startup. Existing users' note permissions are migrated into matching roles so their current access is preserved. The role's permissions are authoritative for authorization, and the user's `notePermissions` field is kept synchronized as a database snapshot when roles change or are assigned; startup also synchronizes existing users. Permission checks run on the backend, including note reads; changes to a role apply to all users assigned to it.

Users can upload or delete a PNG, JPEG, GIF, or WebP profile image up to 5 MB from the user portal's Profile section. Uploads use three steps: authenticated `POST /profile/image/upload-url` returns a five-minute presigned S3 PUT URL and an object key; the browser uploads the image directly to S3; then authenticated `POST /profile/image/complete` validates the uploaded object's size and image signature before saving its key to MongoDB. Authenticated `DELETE /profile/image` removes the current image from S3 and clears the user's image key. Images are stored under `profile-images/<user-id>/`; uploading a replacement removes the previous object.

Set `AWS_REGION` and `S3_BUCKET` in `backend/.env`; provide AWS credentials through the standard AWS SDK credential chain. For local development, use a configured `AWS_PROFILE`, or set both `AWS_ACCESS_KEY_ID` and `AWS_SECRET_ACCESS_KEY` in `backend/.env` (also set `AWS_SESSION_TOKEN` when using temporary credentials). Restart the backend after changing environment settings. Do not commit credentials; `backend/.env` is ignored by Git. In production, prefer an IAM role. The app's IAM identity needs `s3:PutObject`, `s3:GetObject`, and `s3:DeleteObject` for `arn:aws:s3:::<bucket>/profile-images/*`. The backend returns a one-hour presigned GET URL so profile images can display from a private bucket; the URL refreshes when the user data is reloaded. Do not grant public write access.

Because uploads go directly from the browser to S3, configure the bucket's CORS rules to allow `PUT` from the exact frontend origin (for example `http://localhost:5175`) and allow the `Content-Type` and `Cache-Control` request headers. For example:

```json
[
  {
    "AllowedOrigins": ["http://localhost:5175"],
    "AllowedMethods": ["PUT"],
    "AllowedHeaders": ["Content-Type", "Cache-Control"],
    "MaxAgeSeconds": 3000
  }
]
```

Keep the bucket's write access private; the presigned URL grants temporary access only to the generated object key.

S3 configuration and object operations are centralized in `backend/src/common/storage/`: `StorageModule` provides `StorageService`, which creates presigned upload URLs, inspects uploaded objects, deletes objects, and builds public image URLs. `CommonModule` exports the storage module for application modules that need it.

The admin portal sends `X-Auth-Client: admin` and uses separate `admin_access_token` and `admin_refresh_token` cookies plus a separate refresh-token hash. The user frontend uses its own cookie and refresh-token hash. Logging out of one portal therefore clears only that portal's session; after upgrading, sign in again in both portals to establish the separate sessions.

## Why it is built this way

| Decision | Reason |
|---|---|
| Tokens in **httpOnly cookies** | JavaScript cannot read them, so an XSS bug cannot steal them. The frontend never sees or stores a token. |
| Short **access token** (15 min) | If it leaks, it is useful only briefly. |
| Longer **refresh token** (7 days) with `path=/auth` | It is sent only to `/auth/*`, not on every request. |
| **Rotation**: every refresh issues a new refresh token | A stolen refresh token stops working after the real user refreshes. |
| **Reuse detection** | If an old refresh token is presented, the session is revoked entirely. |
| Refresh token stored as a **SHA-256 hash** | A leaked database cannot be used to refresh sessions. (bcrypt is wrong here: it only reads 72 bytes and every JWT starts almost the same.) |
| `sameSite: 'lax'` | The browser does not send the cookies on cross-site POSTs (basic CSRF protection). |
| One shared `refreshPromise` in the interceptor | Several parallel 401s trigger a single refresh. With rotation, a second parallel refresh would be rejected and log the user out. |
| Same error for wrong email and wrong password | Stops attackers from discovering which emails are registered. |

## Try these experiments

1. Set `ACCESS_TTL_SECONDS=15`, log in, wait 15 seconds, click **Call protected API**. In the browser Network tab you will see: `401`, then `refresh` (200), then the retried request (200).
2. In DevTools, Application, Cookies: notice `access_token` and `refresh_token` are marked **HttpOnly**. Run `document.cookie` in the console: you will not see them.
3. Click **Log out**, then press the browser back button. The protected route sends you to `/login`.
4. Delete only the `refresh_token` cookie, wait for the access token to expire, and click the button. The session ends and you return to the login page.
5. Restart the backend (the in-memory users are wiped) and refresh the page. You are logged out.

## Before using this in production

- Serve over **HTTPS** and set `NODE_ENV=production` (turns on the `Secure` cookie flag).
- Use long random secrets (`openssl rand -hex 32`) and keep them out of Git.
- If the frontend and API live on different sites (not the same registrable domain), `sameSite: 'lax'` will not send the cookies on fetch requests. Put them under one domain (for example `app.example.com` and `api.example.com`) or add proper CSRF protection.
- Add **rate limiting** to `/auth/login`, `/auth/signup`, `/auth/refresh`, `/auth/forgot-password`, and `/auth/reset-password` (for example `@nestjs/throttler`).
- Consider **multiple devices**: this demo keeps one refresh-token hash per user, so logging in on a second device logs out the first. Store one row per session in a `RefreshSession` table to support several devices.
- Opening the app in two tabs can race on rotation (both tabs refresh at once). The shared promise handles one tab; for several tabs, add a short grace period for the previous token on the server.
- Add email verification and password reset for a real product.
- The server must enforce permissions on every endpoint. Hiding buttons in React is only a UX feature.
