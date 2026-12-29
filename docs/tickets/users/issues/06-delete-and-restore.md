# 06: Admin deletes and restores Users

**What to build:** Admin deletes a User after confirming. The User moves to a list of deleted Users and can be restored. See the [spec](../spec.md).

**Blocked by:** 02.

**Status:** ready-for-agent

- [ ] The record is kept, and the User is signed out and gets the usual wrong username or password message
- [ ] Admin cannot delete themselves but can delete another Admin
- [ ] Restore keeps details, password and status, and asks for a new Role if the old one is deleted
- [ ] A deleted User does not stop their Role being deleted
- [ ] A deleted User's username and email stay taken, and adding with either offers Restore
