# 01: Admin lists and adds Users

**What to build:** Admin opens a Users page from the sidebar, sees the Users, and adds one with name, username, email, phone, Role and status. The new User signs in with the Starting password. See the [spec](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] Only Admin sees the link, opens the page and can call the routes
- [ ] Required fields, email format and username without spaces are checked, with errors beside the field and announced
- [ ] Username and email are unique ignoring capitals
- [ ] The new User signs in with the Starting password and gets their Role's rights
- [ ] A User added as disabled cannot sign in and is told the login is disabled
- [ ] No response holds a password hash
- [ ] The sample Users have names and emails, including in an existing data folder
