# 02: Admin ticks and unticks rights

**What to build:** Admin ticks or unticks a box on a Role's tab and it is saved at once. The change applies on the next action of a User already signed in with that Role. See the [spec](../spec.md).

**Blocked by:** 01.

**Status:** ready-for-agent

- [ ] A tick or untick is saved at once, replacing the four actions of that Role and Module, so two quick ticks cannot leave a mixed result
- [ ] Ticking Add, Edit or Delete ticks View, and unticking View clears the row, enforced by the server
- [ ] A failed save puts the box back as it was
- [ ] Add, Edit and Delete on Prescriptions are shown but unavailable on Roles other than Doctor, and the server refuses them with their own error code
- [ ] Admin's rights cannot be changed, and the server refuses with its own error code
- [ ] Only Admin can change rights, and input is validated
- [ ] The change shows in an already signed-in User's session and survives a restart
