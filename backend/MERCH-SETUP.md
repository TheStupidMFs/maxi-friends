# MAXI Merch operator guide

The existing 13-item store uses its own checkout. This module is for new drops. Its tables and Stripe keys are separate from MAXI+ and claims. Keep the existing storefront, keys, webhooks and seller accounts intact.

## Sandbox

Use the Maxi Friends sandbox. Set Worker secrets MERCH_KEY (restricted test secret key), MERCH_PUBLIC (publishable test key), MERCH_HOOK (endpoint signing secret). Never put values in GitHub, chat, client code or logs. Configure the Stripe account event destination at https://maxi-friends-beta.foolyonsol.workers.dev/merch-api/events for checkout.session.completed, checkout.session.expired, charge.refunded, refund.created, refund.updated, charge.dispute.created and charge.dispute.updated. The endpoint checks account signatures and mode. Do not configure connected-account events here.

Provide Checkout Sessions read/write, Payment Intents, Charges and Balance Transactions read, connected account creation/read and links, and Transfers including reversals for community operation. Verify permissions with a sandbox seller. No bank credentials belong in Maxi Friends. Standard dashboard-managed bank payout timing is separate from the transfer to a connected account.

Set MERCH_MODE=test, MERCH_TESTERS to a comma-separated allowlist of numeric employee IDs without spaces, MERCH_US_SHIPPING=500 for a $5 test and MERCH_CHECKOUT=yes. Keep MERCH_PAYOUTS and MERCH_PUBLISH off. Only allowlisted accounts can see sample commerce. Existing concept votes are public, including during sandbox checkout testing. Use a real, approved public concept. Do not publish disposable votes on production.

Open /merch/ with an allowlisted account to use the two built-in samples without opening a public vote. Optional concept release tests use /merch/?manage=1 with the manager wallet. Check non-holder rejection, holder sign-in, cancel, decline, successful sandbox payment, reload, My merch orders, event deliveries, and a repeated event. Checkout uses one variant per order. Sample orders stop at test_paid. They never create Printify orders or transfers. Simulated fulfillment and transfer tests run with node --test tests/merch-commerce.test.mjs.

## Live readiness

Use a custom API Printify shop isolated from any other automatic storefront. Verify the shop ID and product visibility before setting MERCH_SHOP and secret MERCH_PRINTIFY_TOKEN with shops read, products read/write and orders read/write access. Review Printify order approval settings. This code submits paid orders and leaves production approval to the shop. Do not use an automatically syndicated catalog for exclusive items.

For live sales use separate live Stripe credentials and a matching live endpoint. Confirm Connect platform responsibility, tax registrations, a single applicable MERCH_TAX_CODE for the products offered, shipping rates (MERCH_US_SHIPPING in USD cents), returns policy and account onboarding. Use only one tax class per deployment. Set MERCH_MODE=live. MERCH_PUBLISH=yes enables manager publication. MERCH_CHECKOUT=yes opens eligible sales. MERCH_PAYOUTS=yes releases due transfers. Enable independently after verification. Keep mode and credentials stable while orders exist. Pause new sales by setting MERCH_CHECKOUT=no. Existing Stripe sessions can still finish. Pause transfers with MERCH_PAYOUTS=no.

A community owner connects Stripe through Community Studio. The manager prepares a print-ready product in Printify using original artwork, tags the unpublished draft maxi-<design number>, and enters its product ID in the release desk. Preview, verify rights, select public or holder-only access, then publish. A concept preview is low-resolution and must never be used as production artwork. Exclusivity is checked when opening checkout. Holders are Stupid MFs NFT owners or wallets with a positive balance of the approved Solana mint. Access is not continuously rechecked during an open Stripe session.

## Reconciliation

Check the release desk for exceptions. Match the Maxi order UUID against Stripe client_reference_id and Printify external_id. Review ambiguous submissions directly in both dashboards before any manual action. Avoid duplicate prints or transfers. Never assume a review state means no money moved. Resolve held orders with customer support. Verify fulfillment separately before refunding. A post-transfer dispute or refund including a partial refund requests a full transfer reversal for manual reconciliation. Failed reversals need follow-up. Do not automatically reinstate reversed transfers.

The community receives 80% rounded down to cents of the item plus shipping collected, less Printify production, shipping, supplier tax and the Stripe charge balance transaction fee. Customer sales tax is excluded. The remainder stays on the platform. House orders have no community transfer. The timer starts at the last confirmed shipment delivery. Missing delivery data prevents automatic payment. The scheduled worker processes a limited batch every ten minutes. Monitor backlogs and escalate review rows before scaling.
