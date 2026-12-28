---
status: database choice superseded by ADR-0006
---

# Managed cloud hosting in India

Doctor+ runs on a managed cloud in an India region, with a managed PostgreSQL database, automatic encrypted backups and private file storage. We chose this over a self-run server because one database holds several clinics' patient records, so a failed or missing backup would affect all of them. The provider is chosen at go-live, so the app must not depend on provider-specific services beyond these.
