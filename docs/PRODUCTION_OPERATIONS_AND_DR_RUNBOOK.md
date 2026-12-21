# Gateway operations and disaster recovery

**Keep live purchases closed.** Follow the [deployment and device checklist](../Competition-Tracking-Hub/20_CODEX_CHECKPOINT_8_DEPLOYMENT_READINESS.md) and the [controlled pilot policy](../Competition-Tracking-Hub/19_CODEX_CHECKPOINT_7_CONTROLLED_PILOT.md). These instructions cover a locked deployment and incident response. They confer no release authority.

## Hosting and identity

- The [Render blueprint](../render.yaml) requests free plans, manual deployment, PostgreSQL with certificate verification and a disabled pilot. Check actual service settings independently. Free web services can sleep and free PostgreSQL has no backups. Use an always-on gateway with monitored recovery and managed database backups with point-in-time recovery for a money pilot. [Render free plan limits](https://render.com/docs/free)
- Isolate the rehearsal database, network and secrets from production. Deny carrier egress and omit live credentials. The recovery worker can reconcile existing work independently of new purchase admission. Never point a rehearsal at a live ledger.
- Use an HTTPS origin allowlist, a dedicated high-entropy session secret, verified proxy hop count, least-privileged service accounts, and a PostgreSQL URL with no query options. Keep `DATABASE_SSL=true` and `DATABASE_SSL_REJECT_UNAUTHORIZED=true`. Use the platform trust store, an inline PEM via `DATABASE_SSL_CA`, or a mounted file via `DATABASE_SSL_CA_FILE` or `PGSSLROOTCERT`. Resolve hostname or chain errors with the database provider before proceeding.
- Capture the approved Git SHA and artifact digest in the change record. Render provides [RENDER_GIT_COMMIT](https://render.com/docs/environment-variables). For Compose, supply `HOT_RELEASE_SHA` at deployment from the reviewed build. Compare the service record and image provenance independently. The public probes report configuration and cannot authenticate the build by themselves.
- Use `/api/ready` to admit traffic. A successful `/api/health` only establishes process liveness. Keep the Compose port behind a verified HTTPS reverse proxy and check the actual forwarding chain.

## Migration and recovery rehearsal

1. Agree recovery time and maximum acceptable data loss with finance before selecting a backup plan. Confirm backup retention, encryption, restore permissions, key availability and an on-call owner. Record the most recent successful recovery point.
2. Restore a provider backup to an isolated target. Separately restore to a specified point in time. Record timestamps, elapsed time, lost interval and any missing records. A local logical export alone cannot demonstrate managed point-in-time recovery.
3. Capture the schema history and account totals before migration. Test startup against the copy with external network access denied. Check `hot_ledger.schema_migrations` for [migrations 001 through 005](../server/migrations). Verify historical receipts with no processing time against independent records. Preserve idempotency keys, provider references and audit history.
4. Run [the read-only inventory](../server/ops/pilot-readiness.sql) with a certificate-verifying read-only connection. Require encryption, no existing release and zero unresolved work. Reconcile each currency and account type separately, including stock, wallet liabilities, pending debit exposure, refunds and actual deliveries. Investigate every unexplained difference.
5. Confirm access controls and audit immutability on the restored copy. Rehearse startup, a second application instance, manual pause, worker failure, recovery, alert delivery and rollback with synthetic data. Verify that pending work is neither lost nor dispatched twice. Compare the measured results to the agreed objectives.
6. Roll back to a compatible application image with purchases paused. Preserve newer ledger entries. Do not apply a down migration, delete migration history or replace a live database with an earlier copy as a routine rollback. If the ledger is impaired, isolate writes and have operations and finance reconcile all changes since the recovery point before deciding on cutover.

## Emergency response

Pause immediately for an ambiguous outcome, duplicate dispatch, unexplained balance change, recovery failure, client restart that sends a new purchase, stale monitoring or suspected credential exposure.

1. An authorized reconciler uses the authenticated operations client to send `POST /api/v3/admin/controls/purchases` with `{"purchasesPaused":true,"reason":"Incident review"}`. Preserve the incident ID and time in the secure operations system. Confirm the pause and cleared release on every instance via `GET /api/v3/admin/pilot`. Keep the deployment switch off during recovery.
2. Check `GET /api/v3/admin/metrics`, readiness, worker alerts, provider status and open orders. A dispatched request may still complete. Preserve the original reference and use status lookup. Never resend an uncertain payment under a fresh reference.
3. Claim ambiguous receipts and recovery exceptions for independent review. Verify actual delivery or refund and the corresponding ledger entries before recording evidence. Review records alone do not transfer money. Keep credentials, identification documents, payment details, numbers, balances and tokens out of public logs.
4. Keep purchases paused through the post-incident review. A future wallet pilot needs a separate approval, matching policy and finance release. Merchant collection, webhooks, local fiscal simulation, batches and reservations are outside this scope. No generic resume command is safe.

## Records to retain

Keep redacted deployment provenance, backup and restore results, database inventory, incident drills, alert delivery, QA evidence, operator approvals and closeout reconciliation in the authorized operations system. Document who reviewed each item and when. Reassess after any code, configuration, signing, policy or infrastructure change.
