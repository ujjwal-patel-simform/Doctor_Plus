# 01: Sign in with a username and password

**What to build:** A signed-out visitor to any address sees a plain login page with no sidebar, signs in with a username and password, and lands on System status. The first Users exist on a fresh install outside production, each with the Starting password. The session survives reloads and restarts. See the [spec](../spec.md).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

- [ ] The app refuses to start, with a clear message, when `STARTING_PASSWORD` is missing. There is no default in code.
- [ ] Outside production, a start with no Users creates `admin`, `manager` and `meera` in one transaction, each with their own salted scrypt hash. In production, or when any User exists, none are added.
- [ ] The README says how to set the variable for local development, and the env file holding it stays out of git.
- [ ] Create session and read session work as the spec describes. Usernames ignore capitals and surrounding spaces, and passwords match exactly.
- [ ] An unknown username and a wrong password give the identical response, after doing the same password-checking work.
- [ ] The session is stored server-side with only a hash of its token. The cookie is not readable by scripts, is same-site strict, and is secure in production.
- [ ] Every API route except the health check and the session routes requires a session by default.
- [ ] The login page is titled "Sign in - Doctor+" and shows the logo, username and password fields and a Sign in button, which is unavailable while a request is running.
- [ ] "Wrong username or password." shows in the form with no pop-up notice, and the typed username stays. An unreachable server still shows the pop-up notice.
- [ ] Signed-out visitors are sent to the login page, and signed-in Users who open it are sent to System status.
- [ ] The session check shows no pop-up notice.
- [ ] Tests cover this through the HTTP API and through the app's routes, and existing tests, lint and typecheck pass.
