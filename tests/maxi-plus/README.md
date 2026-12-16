# MAXI+ checkout test

This runs on a private, temporary local profile. Start with Node.js 24 or newer.
On Windows, extract the entire project and open `Start-MAXI-Test.cmd` in its top folder. Alternatively run `node tests/maxi-plus/start.mjs` from the project root.

1. On Windows, use Copy in Stripe for the restricted Maxi Friends sandbox key. Switch back to the launcher and press Enter. Each press reads the clipboard once. After the key is detected, you can copy something else. For hidden manual entry run `node tests/maxi-plus/start.mjs --manual`. Never put it in a command, a screenshot, the repository, or chat. The key is sent to Stripe by the local server. It is never sent to the browser.
2. Keep the window open. Use the one-time address if the browser did not open automatically. Don't share that address.
3. Pick a monthly or annual plan. Use only test data in [Stripe Checkout](https://docs.stripe.com/testing), such as card 4242 4242 4242 4242, a future expiry date, and any three-digit CVC.
4. Return to MAXI+ after checkout. Check that the card shows a trial and that Test clock-in gives 50 MAXI Bucks. A second click should leave the total at 50.
5. Use Manage test billing to schedule cancellation before shutting down if you want to stop simulated renewals. Press Ctrl+C to close the local server.

Closing the launcher clears the local test profile and key from the running application. Test data in Stripe stays in the sandbox. The next launch creates a new test identity. No live account or live payment is involved.
