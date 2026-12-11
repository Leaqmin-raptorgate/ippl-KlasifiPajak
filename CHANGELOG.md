# Changelog

All notable changes to KlasifiPajak are listed here, newest first. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the
version numbers follow [Semantic Versioning](https://semver.org/) as described
in [CONTRIBUTING.md](CONTRIBUTING.md#releases-and-versioning).

The project is below 1.0.0, so a minor version may change the API contract or
stored data, and a patch version only fixes. Each release names the contract
documents it was built against: the SRS, the API specification
(`docs/api/KlasifiPajak_API_Specification.md`) and the ERD.

## [Unreleased]

Contract: API v1.3.4 (aligned with SRS v2.9 / SDD v2.2).

### Added

- Expose `receipt_image_id` on transaction payloads (`TransactionOut`) and render an authenticated receipt thumbnail + full-view modal on the transaction detail page.
- Extend OCR extraction (`POST /api/v1/transactions/ocr-upload`) with a concise 1-line Indonesian `description` candidate summary (`FR-06`) and pre-fill `#deskripsi` on `/transaksi/baru`.
- Add read-only `baca_ringkasan_tahunan` assistant tool (`"Rekap Tahun Pajak {tax_year}"` citations, plus statutory `free_band_limit_idr` / `gross_cap_limit_idr` limits), non-PII transaction metadata (`withheld_tax_amount_idr`, `source_channel`, `rule_id`), scaled Indonesian rupiah grounding (`ribu`/`juta`/`miliar`), and local pre-scrub `[Transaksi tx_...]` reference matching so yearly totals, threshold limits, and named-client questions answer accurately without leaking PII.
- Add bounded background AI polling (`2.5s` × 5) on `/transaksi/:id`, live debounced client search (`300ms`) on `/transaksi`, and XSS-safe Markdown rendering on `/asisten`.
- Refine workspace UI/UX to reduce cognitive load (`AiConsentNote` semantic states, collapsed `<details>` for assistant citations, `PanduanPanel`, transaction guides, and profile audit trail, bottom form save controls, `Rp` prefixes and `0` placeholders on prior-year/spouse inputs, read-view prior-year turnover summary in `/profil`, inline link styling, tactile press transitions, and sticky-topbar `scroll-margin-top`).
- The dashboard can open the active snapshot for a stored month, with its
  figures, full input hash, and ruleset stamp (FR-47).
- `docker compose up frontend` runs the Vite dev server on `127.0.0.1:5173`
  and proxies `/api` to the `api` service. See
  [frontend/README.md](frontend/README.md#running-with-docker-compose).
- `API_PROXY_TARGET` sets the Vite dev proxy target. It defaults to
  `http://127.0.0.1:8000` when unset or empty.

### Changed

- Send frontend finish and error return URLs in Midtrans Snap requests.

### Fixed

- Preserve stored 4-digit `nib_last_4` when updating an existing `has_nib` profile with omitted or empty `nib_last_4`, and pre-fill/validate the 4 digits in `/profil`.
- Enforce required `*` DOM indicator (`AppField` `required` prop) and client-side validation on `#deskripsi` in `/transaksi/baru`, reset stale `invoice_no` / `client_name` / `amount_idr` fields across consecutive OCR uploads, and replace blocking `<Transition mode="out-in">` route wrappers with non-blocking `.route-stage` CSS enter fades so SPA transitions between capture, classification, and ledger never stall.
- Distinguish `source: "ai"` classifications (`Keyakinan klasifikasi AI` meter and AI copy) from human overrides/clarifications on `/transaksi/:id`.
- Render `kurang_potong` as `"Kurang potong"` and replace literal `"terbelah pada"` copy on `/dasbor`, deduplicate concurrent `usePajakStore.muat()` reads, remove the trailing period on `/transaksi`'s `"Bukan omzet usaha"` filter pill, and clarify `"terpakai dari ... · sisa ..."` counts on `/kuota`.
- OCR normalizes valid Indonesian receipt dates (`DD/MM/YYYY`) to ISO dates.
- The annual workpaper and dashboard show the active ruleset’s KAP/KJS with the
  self-payment label. The bundled `411128-420` cites the DJP Coretax payment
  manual, Table 2; the recap reports source availability.
- A free account blocked from uploading a receipt can open
  `/kuota?alasan=ocr_berbayar` from that error and can still enter the
  transaction manually.
- Verify Midtrans webhook notifications with `MIDTRANS_SIGNATURE_KEY`, falling
  back to `MIDTRANS_SERVER_KEY` when unset or empty.
- The AI classification worker honors `RULESET_PATH` when it stores a result
  and rebuilds the month. An unset variable still uses the bundled ruleset.
- Ordinary bank-deposit or savings interest, personal dividends, and personal
  lottery prizes (`hadiah undian`) classify as `non_object`. They stay out of
  the 0,5% base and the Rp 4,8 miliar test. Rows already stored keep their
  category until the user reclassifies them.

### Documentation

- Align the API specification, README, backend README, backlog, roadmap and
  open decisions with the landed stack: the OCR, Midtrans, AI and recap
  features exist, the recap and webhook contracts are fully described,
  `PAYLOAD_TOO_LARGE`, `INVALID_ORDER_AMOUNT`, `PAYMENT_GATEWAY_UNAVAILABLE` and
  `VALIDATION_ERROR` are documented, and OD-13 records the open Pasal 58(1)(a)
  question.
- Record that classifier fallback, receipt OCR, and the assistant passed on
  `bf65f27` with model id `xai/grok-4.7` (issue #29), and correct the
  pre-freeze notes for Snap return URLs, the Midtrans Status API, and AI quota
  reservation.
- D-17 records the owner's 2026-11-23 disposition of #33 for the Friday 27
  November 2026 freeze: there is no lecturer confirmation and none is expected,
  individual UMKM owners who also freelance remain the adopted v1 audience, the
  classifier and the assistant both stay in scope, and the assistant is not cut
  because a lecturer did not reply. Rubric features are not added or removed
  because of this issue, `D-08` and `roadmap.md` clarify that the full-v1
  target records the owner's decision, and this is not a claim that a lecturer
  approved the rubric.

## [0.5.0] - 2026-11-07

Contract: SRS v2.7 (FR-20 and FR-22 superseded until SRS v2.8), API v1.3.2, ERD r3.

### Changed

- **Breaking:** a month's `input_hash` is now `v2:` and covers the combined
  gross and usaha omzet of the months before it (`carry_forward`). An
  unchanged hash now means unchanged figures. Stored `v1:` hashes never match,
  so a month is rewritten the next time a write reaches it (FR-22).
- `next_year_ineligible` on a stored month is cumulative through that month.
  The Bagian A top-level field keeps its whole-period meaning (FR-20).
- Every transaction write (create, clarify, edit, delete, override,
  reclassify) checks January through the Jakarta `as_of` month. A row whose
  date arrived since the last write is picked up, and months whose hash is
  unchanged keep their version (FR-08, FR-09, FR-23a).

### Fixed

- Editing, moving or deleting a transaction no longer leaves wrong tax in
  later months (D1). Moving Rp 200 juta from October to March used to understate
  tax by Rp 500.000, and deleting a row overstated it (PR #11).
- A write that waited on the profile lock could rebuild snapshots from a stale
  read view and overwrite a concurrent write's correct figures. The rebuild now
  reads transaction rows with a locking read (PR #11).

### Documentation

- API specification v1.3.2 (unreleased in the SRS), with the `v2:` hash format
  and a new normative digest.

## [0.4.0] - 2026-11-03

Contract: SRS v2.7, API v1.3.1, ERD r3.

### Added

- Frontend unit tests with Vitest, including the transaction-edit cases, and an
  `npm audit` gate in CI (PR #7).
- Per-field 422 errors mapped from `field_errors` onto the forms, a
  409 `VERSION_CONFLICT` reload that shows the API message first, and a guard
  against saving into an unmounted page (PR #8).
- Legal-basis copy in one shared module, quoted from SRS v2.7 (PR #8).

### Changed

- Transaction edit is wired to the API, and several UX and state-handling
  defects are fixed (PR #6).
- Repository docs are synced to SRS v2.7, API v1.3.1 and ERD r3 after the M50
  work (PR #5).

### Fixed

- Production now rejects the `.env.example` JWT placeholder and any secret that
  starts with `CHANGE_ME`. Development and test still accept it (HB-01, PR #9).
- Statutory citations in the legal-basis text corrected, and the backlog
  updated (PR #10).

## [0.3.0] - 2026-11-02

Contract: SRS v2.7, API v1.3.1, ERD r3. Milestone M50.

### Added

- Alembic migrations with an ERD r3 baseline. The schema is created only
  through migrations, never `create_all` at runtime. A one-shot `migrate`
  service runs before the API, with separate migrate and runtime database users
  (PR #1).
- Versioned `month_snapshots` (D-11): a change marks the current `berlaku` row
  `usang` and inserts `version + 1`. Reads show `berlaku` rows only (PR #1,
  PR #4).
- Transaction edit, delete, category override and reclassify-all, with a
  classification audit trail and monthly trace (FR-16a, FR-47). Edits use
  optimistic concurrency and return 409 `VERSION_CONFLICT` on a stale
  `version`. Lock order is profile, transaction, snapshots (PR #4).
- Monthly quota counters: free accounts get 10 AI classifications and 15
  assistant chats, paid accounts 200 of each (PR #4).
- Auth hardening: argon2id passwords with rehash from the legacy format, rate
  limits on login, register and reset, password reset, session list and revoke,
  and account delete with confirmation (HB-02 to HB-06, PR #3).
- Provisional transaction clarification flow and UI capability gating.
- CI gates: frontend build, `pip-audit` that fails closed on high and critical
  findings, and `gitleaks` (PR #2).
- A five-step API demo smoke test: register, profile, transaction, dashboard
  with the workpaper disclaimer, logout (HB-27).

### Changed

- Containers run as a non-root user with a `/health` check (HB-21).
- `transactions` uniqueness is null-safe, text columns are `utf8mb4_bin`, and
  timestamps are `DATETIME(6)` (ERD r3).

### Fixed

- Lost update on transaction edit (API §5.12): a conditional update on
  `version` replaces a read-then-write.
- Snapshot writes are race safe and no longer deadlock against profile writes.

## [0.2.0] - 2026-10-19

### Added

- Authenticated API with sessions, register and login.
- Demo accounts and a SQL reference.
- Profile, transaction and dashboard endpoints on the deterministic Final PPh
  engine, with the 0,5% rate, the Rp 500 juta free band and the Rp 4,8 miliar
  eligibility cap in a versioned ruleset file.
- Keyword classifier that sends an unrecognized row to a clarification question.

## [0.1.0] - 2026-10-05

### Added

- Project scaffold: FastAPI backend, Vue 3 frontend, pure Python tax engine.
- GitHub Actions test workflow with an 80% engine coverage gate, and lint and
  format gates.
- Conventional commits (commitlint), Husky hooks, Ruff and Prettier.
- Contributing guide, security policy and issue templates.

[Unreleased]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/compare/v0.5.0...HEAD
[0.5.0]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/Leaqmin-raptorgate/ippl-KlasifiPajak/releases/tag/v0.1.0
