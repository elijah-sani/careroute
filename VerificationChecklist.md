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

## Responsive regression checks

- At 320 CSS px, 390 px, phone landscape, tablet and desktop, verify that the main navigation and Speak/Type do not overlap or require horizontal scrolling.
- Open My care and conversation history with the keyboard. Tab stays within the open panel, Escape closes it, and focus returns to the opener. Closed panels must not receive focus.
- In chat, add three small synthetic images and enter a multiline draft. Open the keyboard on a phone: the composer and send control should stay visible, and the last message should scroll above them. Check a long unbroken string and a failed send that keeps the original draft.
- Test microphone denial and cancel from an existing conversation. Record and send another voice note without leaving the conversation. On iOS Safari verify MP4/M4A upload and on Android Chrome verify WebM upload.
- On a narrow viewport, check the patient summary/consent, provider code entry and visit form, and the returned note in the patient's visit history. Repeat with separate synthetic accounts against an isolated hosted project before calling the live integration verified.

## Chat delivery regressions

- Send from a new and existing conversation. The outgoing message should be visible while the reply is pending. Once the API confirms the turn, display both messages without waiting for history to reload.
- Simulate a failed message-history request after a successful turn. The confirmed reply (including any urgent notice or actions) must stay visible, and reloading saved messages must not resend the turn or duplicate it. Repeat for a voice note.
- Simulate a server error with no JSON body. The message and attachments must remain available to retry. Confirm that a correction cannot overwrite an unsent draft.

## Hospital search scenarios

- Ask for a dental clinic, then for hospitals in Jos in the same chat. The new hospital request must not inherit the dental filter. Verify the hospital link still works after reopening the chat.
- Ask for hospitals in another city. Never substitute Jos listings or claim the directory is comprehensive. Verify the empty state and the separate Maps link.
- Trigger the emergency flow with a synthetic message. The CareRoute directory should show only facilities tagged for emergency care. Normal public listings must not appear in this view or imply live capacity.
- Verify location denial leaves search usable. Public Jos listings must link to the hospitals' own websites and stay separate from CareRoute handoff partners.
