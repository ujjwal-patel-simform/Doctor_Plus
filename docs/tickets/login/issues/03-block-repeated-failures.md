# 03: Block repeated wrong passwords

**What to build:** After five failed sign-ins in a row for a username, further attempts are refused for 15 minutes and the login page says why. See the [spec](../spec.md).

**Blocked by:** 01

**Status:** ready-for-agent

- [ ] Five failures in a row block the username for 15 minutes, whether or not it exists. Usernames are matched as at sign-in.
- [ ] While blocked, the correct password is refused too, with status 429 and code `too_many_attempts`.
- [ ] A successful sign-in, or the end of a block, resets the count.
- [ ] The login page shows "Too many attempts. Try again in 15 minutes." in the form, with no pop-up notice.
- [ ] Counts are held in memory. Tests use the passed-in clock.
