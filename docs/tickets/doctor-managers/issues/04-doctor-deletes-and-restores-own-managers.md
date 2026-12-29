# 04: Doctor deletes and restores their own Managers

**What to build:** A Doctor can delete the Managers they added and restore them, including after an Admin deleted them. See "What a Doctor may do" and "Refusals" in the [spec](../spec.md).

**Blocked by:** 03.

**Status:** resolved

- [x] A Doctor sees Delete on Managers they added. Deleting ends the Manager's sessions.
- [x] A Doctor sees all deleted Managers, listed separately, with Restore only on those they added. The server refuses the rest.
- [x] A Doctor can restore their Manager after an Admin deleted them.
- [x] Adding with the username or email of a deleted Manager the Doctor may restore offers Restore. Any other deleted User gives the ask-the-Admin message.
- [x] While the Manager Role is deleted, restoring is refused with a message to ask the Admin, and no other Role is offered.
- [x] Delete and restore move "Last updated" and show the Doctor's name.
