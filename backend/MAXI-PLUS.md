# MAXI+ release notes

This deployment stages the live integration with new sales closed. The sandbox branch and local launcher remain separate. No deploy step creates a customer, subscription or charge. For an existing subscriber the sales switch leaves Stripe billing management and daily rewards available.

## Before opening checkout

1. Use the Maxi Friends live account. The product is MAXI+ with a monthly USD 4.99 price and an annual USD 49.99 price. The server selects the verified IDs in plus.js. The seven-day trial applies at Checkout to the first subscription for a Maxi Friends account. Signing in with a second account can produce a separate membership.
2. Confirm the default Stripe customer portal configuration is saved and supports payment updates, invoices and cancellation at period end. Verify that the billing and support contact, trial reminders, cancellation disclosures, terms and privacy notice are ready. Decide whether to collect tax before opening sales. PLUS_TAX is intentionally unset. Use automatic only with Stripe Tax configured and reviewed. Use off only after confirming that choice.
3. Store PLUS_LIVE_KEY as a Cloudflare Worker secret for maxi-friends-beta. Use a restricted live key for this business only. The integration creates Customers, Checkout Sessions and Customer Portal sessions. It reads Subscriptions, Invoices, Invoice Payments, Payment Intents and Charges. Check Stripe permissions for the expanded resources. No connected account, payout or refund writes are used. Never put keys in source, chat, screenshots, public build variables or command history.
4. Create a live Stripe snapshot event destination on this account at https://maxi-friends-beta.foolyonsol.workers.dev/plus/webhook using 2026-11-18.endive. Subscribe to checkout.session.completed, customer.subscription.created, customer.subscription.updated, customer.subscription.deleted, invoice.paid, invoice.payment_failed and charge.refunded. Store its signing secret as PLUS_WEBHOOK_SECRET in the same Worker. Unconfigured deliveries return 503. Invalid signatures and sandbox events are rejected. Signed notifications trigger a fresh subscription lookup. Clock-in always verifies Stripe independently.
5. Verify live key permissions and portal configuration, webhook delivery and cancellation behavior under controlled conditions before public release. Run node --test tests/*.mjs from the repository root. The automated suite uses simulated Stripe responses and does not prove production credentials work.
6. After launch approval, change PLUS_CHECKOUT in wrangler.jsonc to open and update the staged-release assertion with the approved rollout. Closing it again stops new Checkout sessions. Already issued links can remain open for up to 35 minutes. Expire those separately in Stripe if needed. Closing sales never cancels a subscription.

## Support

A full refund, dispute, failed renewal or paused subscription stops the subscriber reward when verified. A refund by itself does not cancel future billing. Review the subscription separately. If a subscriber becomes a holder, the member page links to billing and explains that renewal continues until canceled. Rewards never stack. A second punch cannot replace an award already recorded for a Pacific date. No holder license or NFT career XP is included in a subscription.

## MAXI Desk rollout

The Desk is available to a verified Stupid MF holder or active MAXI+ account, including its trial. Original Floor posts and stream approvals retain their separate eligibility checks. The optional profile badge turns gold at seven clock-ins in the current season. Wallet and price checks run in the open Desk tab.

A member shares a Desk link or code. A new account accepts it during the first 24 hours before starting a subscription. The existing invitation attribution is respected. A signed invoice.paid event must match the current subscription invoice and pass the live charge checks. The first qualifying payment grants the eligible inviter 1,000 MAXI Bucks. Earlier credits keep their original amounts. This applies once per referred account across both intervals. Daily rates are unchanged. No recurring credit, cash payout or token conversion is configured. Before enabling checkout, review any refund reversal policy. Refunds after a completed bonus currently need manual review.

Community Pro is an owner preview for the existing STUCK pilot. No new subscription is sold. DESK_COFFEE_CODE and DESK_MERCH_CODE are optional codes to be created with fulfillment providers first. No code means no offer. Interest selections are private preferences.

DESK_SIMULCAST is unset. Keep forwarding closed until an operator confirms provider permissions, costs, key rotation, removal on membership expiry and end-to-end transmission on a test channel. The current adapter restricts outputs to Twitch and YouTube, never sends keys back to the client and permits removal after expiry. Chat monitoring uses separate MAXI and Twitch views. No cross-posting or Kick connection.
