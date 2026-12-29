# 02: Sign out and session expiry

**What to build:** A signed-in User can sign out from the sidebar, and a session ends by itself 12 hours after signing in. Either way the User is back at the login page. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] A Sign out button sits in the sidebar footer, beside the theme button, and takes the User to the login page.
- [ ] Signing out ends that session on the server and clears the cookie, leaving the User's other sessions alone. It succeeds even with no session.
- [ ] A session is refused 12 hours after sign-in, however much it was used. Tests use the passed-in clock.
- [ ] A request that answers "not signed in" after the session has ended sends the User to the login page.
- [ ] Expired sessions are removed when convenient.
