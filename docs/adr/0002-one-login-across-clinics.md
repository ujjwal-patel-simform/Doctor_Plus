# One login can belong to many clinics

A person signs in once and can belong to several clinics, with a separate role in each, so that a doctor working at two clinics does not need two accounts. We chose this over one login per clinic, which was simpler, because merging duplicate accounts later would be costly.

## Consequences

- A session acts in one chosen clinic at a time, and switching clinic changes what the user can see and do.
- Role and active or disabled status belong to the membership, not the user. A clinic's Admin can remove someone from that clinic but cannot lock them out of another.
