# $STUCK claim activation

The existing pilot stays free unless CLAIM_CHECKOUT is set to paid. A claim keeps the terms in place when its proof code was generated. Review outstanding free drafts and applications before any launch. This is a one-time studio fee. MAXI+ and Community Pro are separate and unchanged.

## Before enabling paid claims

- Review the $49.99 USD amount, tax configuration, billing disclosures, refund process and Stripe account eligibility. Run the tests and complete a separate Stripe sandbox validation first. The production adapter rejects test keys and events.
- Store a dedicated restricted live key with Checkout Session read and write permissions as the Worker secret CLAIM_KEY. Keep it separate from MAXI+.
- Register checkout.session.completed and checkout.session.expired as snapshot events for the same Stripe account at https://maxi-friends-beta.foolyonsol.workers.dev/token/stuck/webhook using version 2026-11-18.endive. Save that destination’s signing secret as CLAIM_WEBHOOK_SECRET.
- Set CLAIM_TAX to automatic after Stripe Tax setup or off after tax review. Set CLAIM_CHECKOUT to paid only after approval. Removing credentials while in paid mode pauses new claims. Preserve credentials and webhook delivery so existing payments can settle.
- Review in Manager Tools under Community claims. A paid reservation blocks other claims. The applicant can resume an existing checkout. A manager can check payment status or release an unstarted or expired reservation. An interrupted session creation can be retried by the applicant with the same idempotency key. Investigate unresolved sessions in Stripe before manual changes.
- Refund and dispute review is manual. Review payment records in Stripe and revoke studio access separately where appropriate. Revoking resets the profile and does not issue a refund.
