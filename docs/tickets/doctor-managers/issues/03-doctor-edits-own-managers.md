# 03: Doctor edits, disables and enables their own Managers

**What to build:** A Doctor can edit, disable and enable the Managers they added. Other Managers stay read-only. See the table under "What a Doctor may do" in the [spec](../spec.md).

**Blocked by:** 01, 02.

**Status:** resolved

- [x] A Doctor sees Edit, Disable and Enable on Managers they added, and can use them.
- [x] The Role of a Manager cannot be changed by a Doctor.
- [x] Managers added by another person, or with no "Added by", have no such buttons, and the server answers forbidden.
- [x] A Manager given another Role leaves the Doctor's list and is answered not found. Access returns if they become a Manager again.
- [x] A Doctor who is disabled, deleted or given another Role loses this access, checked in the same transaction as the save.
- [x] A Doctor's changes move "Last updated" and show the Doctor's name.
- [x] An Admin can still change any User, including a Doctor's Manager.
