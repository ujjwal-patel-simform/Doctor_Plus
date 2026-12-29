# 04: Doctor logo

**What to build:** Admin uploads, sees, replaces and removes a Doctor's logo on the form. See the [spec](../spec.md).

**Blocked by:** 03.

**Status:** ready-for-agent

- [ ] JPG, JPEG and PNG up to 2 MB are accepted
- [ ] Other types and larger files are refused with a message, checked by content on the server
- [ ] The logo is stored outside the users table and survives a restart
- [ ] Only a signed-in User with the right can read it
