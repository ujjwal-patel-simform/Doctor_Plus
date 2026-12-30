# 05: Doctor deletes and restores medicines

**Spec:** [Medicine master](../spec.md)

**Blocked by:** 01

**Status:** ready-for-agent

**What to build:** a Doctor deletes a Medicine after confirming, finds it behind a Show deleted button, and restores it.

The present delete and restore confirmation popup serves only Diseases. Make it serve Medicines too, leaving Disease master behaving as before.

- [ ] Delete and Restore are offered only with the Delete right, and the server enforces it
- [ ] Both ask for confirmation in a popup naming the Medicine
- [ ] Delete is soft: the record is kept, and leaves the tree and its category's count
- [ ] Show deleted opens a list with a section for Medicines, each with its category name
- [ ] A restored Medicine comes back with the details and status it had
- [ ] A Deleted Medicine cannot be edited
- [ ] Its name, Strength and Form cannot be used for another Medicine
- [ ] The result is announced, focus goes somewhere sensible, and a stale page reloads the list
