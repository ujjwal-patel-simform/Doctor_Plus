# 01: Admin sees who added and last updated each User

**What to build:** The Users list shows, on every row, who added the User and when and by whom they were last changed, as described under "Added by and Last updated" in the [spec](../spec.md).

**Blocked by:** None (can start immediately).

**Status:** ready-for-human

- [x] The list has "Added by" and "Last updated" columns, the second with date and name, such as "29 Dec 2026, Dr Meera Shah".
- [x] Adding a User sets both.
- [x] Edit, logo upload or removal, enable, disable, delete and restore each move "Last updated". None changes "Added by".
- [x] A save the app makes itself moves neither.
- [x] Names are the person's current name, including a disabled or deleted person's.
- [x] A User stored without them shows "—" in both, without using the record's stored timestamps.
- [ ] The columns are readable on a phone without sideways scrolling, in both themes.
- [x] Server tests through the HTTP API and client tests through the app's routes cover the above.

## Comments

Built and tested. Still to check by hand: the two columns on a phone, in both themes.
