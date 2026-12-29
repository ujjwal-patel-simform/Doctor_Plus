# Login page

Status: ready-for-agent

## Problem Statement

Anyone who can reach Doctor+ can open every page, because the app does not know who is using it. A User needs to sign in with a username and password before using the app, and to sign out when they finish, on what is often a shared clinic computer.

## Solution

A login page with the Doctor+ logo and form on the right and a picture with a headline on the left. A User enters a username and password, can show or hide the password, and is taken into the app. Every other page requires a session, and a Sign out button ends it. A wrong username or wrong password gives the same message. Until Users can be created in the app, a few are created automatically outside production, each with the Starting password read from an environment variable.

## User Stories

1. As a User, I want to see the Doctor+ logo on the login page, so that I know I am signing in to the right app.
2. As a User, I want a picture and headline beside the form, so that the page looks like the approved POC.
3. As a User on a phone, I want the picture above a full-width form, so that I can sign in without zooming or scrolling sideways.
4. As a User, I want the login page to have no sidebar, so that I am not offered pages I cannot open yet.
5. As a User, I want to enter a username and password and press Sign in or Enter, so that I can get into the app.
6. As a User, I want my password hidden as I type, so that people nearby cannot read it.
7. As a User, I want to show and hide my password, so that I can check what I typed.
8. As a User, I want capitals and surrounding spaces in my username to be ignored, so that a phone keyboard does not stop me signing in.
9. As a User, I want my password to be matched exactly, so that it is not weaker than what was set.
10. As a User, I want to see "Wrong username or password." when either is wrong, so that I can try again.
11. As a User, I want that message to be the same for an unknown username and a wrong password, so that nobody can find out which usernames exist.
12. As a User, I want to be told "Too many attempts. Try again in 15 minutes." after repeated failures, so that I know why I cannot sign in.
13. As a User, I want repeated guessing of my password to be blocked, so that my login is harder to break into.
14. As a User, I want the username I typed to stay after a failed attempt, so that I only retype what I need to.
15. As a User, I want the Sign in button to be unavailable while a request is running, so that I do not send it twice.
16. As a User, I want to be told when the server cannot be reached, so that I do not think my password is wrong.
17. As a User, I want to land on System status after signing in, so that I can see the app is working.
18. As a signed-out visitor, I want any other address to take me to the login page, so that nothing is shown without signing in.
19. As a signed-in User, I want opening the login page to take me to System status, so that I do not sign in twice.
20. As a signed-in User, I want to stay signed in when I reload the page or the server restarts, so that my work is not interrupted.
21. As a signed-in User, I want a Sign out button, so that the next person at this computer cannot act as me.
22. As a User, I want my session to end 12 hours after signing in, so that a forgotten session does not stay open.
23. As a User whose session has ended, I want to be taken to the login page on my next action, so that I know to sign in again.
24. As a keyboard or screen reader user, I want labelled fields, visible focus and announced error messages, so that I can sign in unaided.
25. As a User who uses a password manager, I want it to recognise the fields, so that it can fill them in.
26. As a developer, I want `admin`, `manager` and `meera` created when there are no Users outside production, so that I can sign in on a fresh install.
27. As a developer, I want the Starting password read from an environment variable, so that it is not written into the code.
28. As a developer, I want the app to refuse to start with a clear message when that variable is missing, so that no User is created with an empty or guessed password.
29. As the Platform Owner, I want passwords stored only as hashes, so that reading the data files does not reveal them.
30. As the Platform Owner, I want no sign-in Users created automatically in production, so that no known login exists on the live system.
31. As the Platform Owner, I want the health check to work without a session, so that the server can still be monitored.

## Implementation Decisions

### Identity

- Sign-in identifies a User only. It does not choose a Clinic or read a Membership ([ADR 0002](../../adr/0002-one-login-across-clinics.md)).
- A username is unique across the whole app, contains no spaces, and is compared ignoring capitals and surrounding spaces.
- A User record holds a username and a password hash.

### Starting password

- Read from the `STARTING_PASSWORD` environment variable. There is no default in code. The app refuses to start without it, in every environment.
- It is copied into each User as their own salted hash (using Node's built-in scrypt) when the User is created. Sign-in compares against the User's hash, never against the variable. Changing the variable does not change existing Users.
- Outside production, if there are no Users at start, `admin`, `manager` and `meera` are created in one transaction. If any User exists, none are added.
- The README explains how to set the variable for local development. A local env file holding it stays out of git.

### API

- The routes follow the existing routes, controllers, services and repositories layers, and every input goes through request validation. Errors keep the existing shape with a code and a message.
- Create session: takes a username and password. On success it sets the session cookie and returns the signed-in User's username. A wrong username or password answers 401 with code `invalid_credentials`. A blocked username answers 429 with code `too_many_attempts`.
- Read session: returns the signed-in User's username, or 401 with code `unauthenticated`.
- Delete session: ends the session on the server and clears the cookie. It succeeds even if there is no session.
- Every API route except the health check and the session routes requires a session by default, so that routes added later are protected without extra work.
- A request with a missing or unknown username still does the work of checking a password, so that response time does not show which usernames exist.
- The app is created with the Starting password, the production flag and a clock passed in.

### Sessions

- Sessions are stored server-side in a new table, so they survive restarts. Only a hash of the session token is stored.
- The cookie is not readable by scripts, is same-site strict, and is secure in production.
- A session lasts 12 hours from sign-in and is not extended by use. Expired sessions are refused, and removed when convenient.
- Each sign-in creates its own session. Signing out ends only that one.

### Blocking repeated failures

- Five failures in a row for a username block it for 15 minutes, whether or not it exists. While blocked, the correct password is refused too.
- A successful sign-in, or the end of a block, resets the count.
- The counts are held in memory, so a server restart clears them.

### Client

- The login page is its own route, shown without the sidebar and titled "Sign in - Doctor+".
- The other routes are guarded: the client asks the API whether there is a session, and redirects to the login page if not.
- Sign out is in the sidebar footer, beside the theme button.
- The current error interceptor shows a pop-up notice for every failed request. It must not do so for the login page's own two errors, which show inside the form, or for the session check. A 401 on any other request sends the User to the login page. An unreachable server still shows the notice.
- The picture and headline ("From patient entry to printed prescription", with its supporting line) come from the removed POC (`git show 41deebd:docs/poc.html`). On a phone the picture is shorter and sits above the form, and the supporting line is hidden.
- The logo and theme tokens already in the client are reused.

## Testing Decisions

A good test uses only what a browser or caller can see: responses, cookies, what is on the page and where the app navigates. It does not check which internal functions were called.

- **Server, through the HTTP API.** Build the real app on a temporary data folder and send requests. Cover successful and failed sign-in, identical responses for unknown username and wrong password, username matching rules, reading and ending a session, expiry at 12 hours and a block at five failures (both using the passed-in clock), surviving a restart on the same folder, first-User creation and its absence in production, refusing to start without the variable, and that the data files hold no plain password or session token. Prior art: the existing API tests with their temporary-folder helper.
- **Client, through the app's routes.** Run the real router and pages with a faked server. Cover redirects both ways, Show / Hide, both error messages with no pop-up notice, the unreachable-server notice, landing on System status, Sign out, an ended session, and the absence of the sidebar on the login page. Prior art: the existing System status page tests.
- **By hand.** The picture, the phone layout, both themes, and the cookie working in a real browser through the development proxy.

## Out of Scope

- Changing or resetting a password, forced change at first sign-in, emailed passwords, and any "Forgot password" link.
- Creating, editing or disabling Users in the app.
- Clinics, Memberships, choosing or switching Clinic, roles and rights.
- The POC's demo account buttons and demo disclaimer.
- A theme button on the login page. It follows the saved or system theme.
- Logging sign-ins. The access log in [ADR 0004](../../adr/0004-shared-history-with-access-log.md) covers patient data and is a separate feature.
- How the first User is created in production.

## Further Notes

- **No real patient data may be stored until each User has their own password.** Anyone who knows the Starting password and a username can sign in as that User.
- A production install has no way to sign in until Users can be created there.
