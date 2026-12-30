# Network and MAXI Bucks

Send Bucks lets members send any positive whole amount within their spendable balance, including Bucks received from other members. Each review gets its own request ID. Duplicate confirmations cannot cause a second transfer. The ledger records matching debits and credits. Gift history includes both prior mf_buck_gifts and new mf_buck_transfers receipts.

Only active MAXI+ members, including verified NFT holders with MAXI+ access, earn platform rewards. Transfers move existing Bucks. New paid jobs use positive whole MAXI Bucks. Posting and applying are free. The poster confirms a member and amount to reserve Bucks. Only the selected worker submits, then the poster confirms approval and the server releases the entire reservation. Either can request cancellation. The other person must agree to return the reservation. Use My Work Desk to check the current state after a network interruption.

The worker installs mf_job_bucks lazily. The job key is unique and the financial entries are job-hold/<job>, job-payout/<job> or refund/job/<job> in shift_ledger. An atomic D1 batch ties each transition to its receipt. A job with a prior payment intent is ineligible. No points convert to cash or tokens. Work transfers do not increase lifetime earned totals or verified-payment XP.

Offer rates are descriptive. Free guides remain available. New hosted card payments, x402 funding, crypto job bonuses and payment verification are closed server-side. Prior records, reconciliation, confirmation of earlier transfers, refunds and releases remain. The isolated test Worker uses simulated payments only.

The following material describes the archived payment implementation. Changing keys alone does not restore hosted payments. Review outstanding commitments, user disclosures, security and provider requirements before any future rollout.

# Marketplace operations

The Work link opens /shop/. Existing job funding and release use USDC. Store orders are separate. A card charge never credits the USDC vault.

## Default deployment

Wallet sessions work for free listings, guides, services, session requests and swaps. Paid offers stay in private drafts. A creator can import a local Maxi Manual, review it and explicitly publish it. Public descriptions must not contain private delivery details. The manager wallet can archive listings. Archiving preserves existing orders. The dashboard displays the latest 150 orders and 150 listings.

## Optional hosted login

Use an Auth0 single-page application with authorization code and PKCE, email verification and the Google connection enabled. Set the exact callback https://maxifriends.com/shop/ and allow https://maxifriends.com as the web origin. Configure SHOP_AUTH_DOMAIN with the tenant hostname and SHOP_AUTH_CLIENT with the public client ID in the Worker. Never use a client secret in the browser. Marketplace identity stays separate from wallet permissions. Test a verified sign-in, expired session, incorrect state, sign-out and returning buyer. Review privacy disclosures before enabling a new provider.

## Stripe Connect

Obtain provider approval for the marketplace, services and crypto-related site. Check tax, refund, creator content and payout obligations before accepting charges. Configure Standard connected accounts with direct charges. Sellers pay processor fees. Stripe manages bank details. Charges are immediate with a 5% application fee. This is not an escrow product. Refunds and disputes require operator review in Stripe, including any application fee refund.

1. Set SHOP_STRIPE_MODE to test in an isolated staging Worker. Set SHOP_STRIPE_KEY and SHOP_WEBHOOK_SECRET through encrypted Worker secrets. Do not post credentials in chat or commit them.
2. Configure a connected-account webhook for /shop/stripe on the Worker for checkout.session.completed, checkout.session.expired, charge.refunded and charge.dispute.created. Use the endpoint signing secret for that mode. The production endpoint is https://maxi-friends-beta.foolyonsol.workers.dev/shop/stripe. Use an isolated checkout return origin when testing on staging.
3. Exercise onboarding, paid products, sessions, cancelled and expired checkouts, duplicate events, refunds, disputes, and payout reconciliation using Stripe test accounts. Check delivery on a different device and verify amounts against the Stripe dashboard. Test mode is intended only for staging.
4. After approval and sign-off use separate live credentials, SHOP_STRIPE_MODE=live and SHOP_LIVE_APPROVED=yes. Sellers must onboard in live mode. Monitor failed webhook delivery. Never mark an order paid from a redirect. Keep the webhook active while payments are pending.

## Job payout review

A payment marked review stays reserved. Match the recorded signature, job memo, amount, recipient and vault history at finalized commitment. A missing response does not prove failure. Escalate uncertain cases to the operator for ledger reconciliation. Never initiate a second transfer on the basis of a timeout. Test the complete deposit, release, refund and recovery flow with a dedicated devnet vault before increasing limits.
