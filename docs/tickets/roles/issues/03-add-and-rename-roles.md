# 03: Admin adds and renames Roles

**What to build:** Admin adds a Role by name, and its tab opens with nothing ticked. Admin can rename any Role except Admin. See the [spec](../spec.md).

**Blocked by:** 01.

**Status:** ready-for-agent

- [ ] A new Role starts with nothing ticked, its tab opens at once, and it survives a restart
- [ ] Names are trimmed, not empty and unique ignoring capitals
- [ ] Errors show beside the name field and are announced
- [ ] Admin cannot be renamed, and only Admin can add or rename
- [ ] A renamed Doctor can still write prescriptions, and a new Role named "Doctor" cannot
- [ ] A renamed built-in Role is not recreated or reset at the next start
