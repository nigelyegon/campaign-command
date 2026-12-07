# Architecture decisions

1. Start with a modular monolith for the API.
2. Use PostgreSQL + PostGIS as the system of record.
3. Scope campaign-owned data by campaign ID and enforce tenant isolation in
   application services and PostgreSQL policies.
4. Treat administrative geography, electoral geography and campaign operational
   zones as distinct concepts.
5. Use offline-first mobile workflows with an idempotent sync outbox.
6. Keep demographic statistics aggregated by geography. Do not build individual
   political preference profiles or voter persuasion scoring.
7. Keep financial approval and audit records append-only and traceable.
8. Validate official geographic data provenance, dates, codes and licensing before import.
