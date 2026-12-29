# 01: Roles page with each Role's starting rights

**What to build:** Admin, Doctor and Manager exist as Roles, and each sample User holds one. Admin opens a Roles page from the sidebar and sees one tab for each Role, with a table of Modules showing that Role's View, Add, Edit and Delete ticks, read-only. The server works out each User's effective rights, so later features have one place to ask. See the [spec](../spec.md) for the Module list, the starting ticks and the fixed rules.

**Blocked by:** None (can start immediately).

**Status:** ready-for-agent

- [ ] The three built-in Roles are created at start if missing, in every environment, and are recognised by a fixed identity, not by name
- [ ] Outside production, `admin`, `manager` and `meera` hold Admin, Manager and Doctor, including when already stored without a Role
- [ ] A User with no Role has no rights
- [ ] Reading and creating a session return the User's Role and effective rights, with Admin's fixed rights and the prescription rule applied
- [ ] One function on the server answers whether a User may do an action in a Module
- [ ] The Roles route needs Admin: 401 when signed out, 403 for other Roles
- [ ] Each Role's tab shows every Module with all four boxes, matching the starting ticks
- [ ] The Admin tab has no tick boxes, only the sentence describing its fixed rights
- [ ] Other Users see no Roles link, and the page's address takes them to System status
- [ ] Tabs and boxes are labelled and keyboard usable, and the table fits a phone without sideways scrolling
