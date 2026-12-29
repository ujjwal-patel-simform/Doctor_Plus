# 04: Admin deletes and restores Roles

**What to build:** Admin deletes a Role after confirming. It loses its tab, moves to a list of deleted Roles, and can be restored with its ticks as they were. See the [spec](../spec.md).

**Blocked by:** 03.

**Status:** ready-for-agent

- [ ] Deleting asks for confirmation and keeps the Role's name and ticks
- [ ] Deleting is refused while any User holds the Role, with its own error code and a message fit to show
- [ ] Admin cannot be deleted, and only Admin can delete or restore
- [ ] Deleted Roles are listed separately with Restore, and restoring brings back the tab and ticks
- [ ] A deleted Role's name cannot be used for another Role
- [ ] A deleted built-in Role is not recreated at the next start
