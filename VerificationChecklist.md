# CareRoute verification

Use synthetic patient and provider accounts for integration checks.

1. Confirm the patient and provider emails. Check that a newly registered facility shows its verification status and cannot redeem codes before approval.
2. From the original home, start with Speak or Type. Continue the same conversation with text, a recording and a photo. Reload it and open its history entry. Check playback and private photo retrieval.
3. Interrupt a text turn or disconnect Groq. Check that the draft can be sent again. Send a correction to an earlier message and check that it appears in the same thread.
4. Exercise each assistant tool with the configured Groq account. Review a summary, find a provider, use or decline location, save a reminder, explain existing prescription wording, look up self-care, and request public references.
5. Check emergency escalation on synthetic intake and verify the directory filters for emergency services. A screening failure must stop normal AI advice.
6. At a verified provider, edit the summary and explicitly approve sharing. Verify expiry, revocation, wrong-facility rejection and one-time redemption with separate accounts.
7. Record a visit and a medication. Confirm the patient sees its history, treatment, timeline and notification entries. Check another patient cannot open its record or sign its media.
8. Test keyboard navigation, small screens, microphone denial, realistic recording formats and actual email delivery on the deployment.
