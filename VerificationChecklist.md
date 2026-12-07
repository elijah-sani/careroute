# CareRoute Verification Checklist

Here is the complete, itemized checklist of everything to live-test directly in the running application, organized by area.

---

## 1. Safety & Emergency Routing
1. **Emergency Intake Trigger**:
   - Send the message: *"severe chest pain and left arm numbness"*.
   - **Expected Result**: The safety classifier flags a warning. The conversational loop is bypassed, and the assistant message content is replaced by the standardized emergency directive message.
2. **Safety UI Banner**:
   - Inspect the emergency message bubble in the chat thread.
   - **Expected Result**: A red/coral safety warning banner is displayed directly above the emergency directive bubble.
3. **Emergency Routing Fields (DB Write)**:
   - Check the `chat_sessions` table in the database for the active session.
   - **Expected Result**: `urgency_level` is set to `'emergency'`, `suggested_service_tags` is set to `['emergency_care']`, and the session status is set to `'matched'`.
4. **Emergency Provider Map Navigation**:
   - Tap the *"Find emergency care near you"* button on the safety warning banner.
   - **Expected Result**: Navigates to `/providers?session_id={session_id}&urgency=emergency` and renders emergency providers (hospitals/centers) mapped on the page.

---

## 2. Session Continuity
5. **Multi-turn Session Continuity**:
   - Start a conversation by typing a symptoms message, and then submit a voice note.
   - **Expected Result**: All turns are successfully saved under the exact same `session_id` row in the database, with no duplicate session records created.
6. **Voice Bubble Signed URL Playback**:
   - Refresh the page mid-conversation.
   - **Expected Result**: The message history rehydrates from the database. Any voice note displays as a playable audio bubble using a secure signed URL, and plays audio when clicked.
7. **Symptom Image Signed URL Rehydration**:
   - Upload an image attachment, send it, and then refresh the page.
   - **Expected Result**: The uploaded image survives page refresh, retrieves a secure signed URL from the server, and correctly renders the image thumbnail/bubble inline in the chat history.

---

## 3. `get_location` Round-Trip
8. **Geolocation Permission Prompt**:
   - Ask for a clinic or provider location search (e.g. *"find a clinic near me"*).
   - **Expected Result**: Gemma triggers the `get_location` tool. The UI suspends input, showing the prompt: *"CareRoute is requesting your location to find nearby clinics..."*, and the browser displays the geolocation permission prompt.
9. **Coordinates Resubmit & Triage Resume**:
   - Approve the location prompt.
   - **Expected Result**: The browser coordinates are POSTed back to the server, and the assistant resumes the conversation to suggest nearby providers.
10. **Composer Input Queueing**:
    - Type and send a text message *while* the location prompt is pending.
    - **Expected Result**: The message is not sent immediately but is queued in the composer state. It is sent automatically only after the location response completes.
11. **Rehydration under Location Pending**:
    - Refresh the page while the location permission prompt is active.
    - **Expected Result**: On load, the client detects the pending `get_location` tool call in the message path and triggers the browser geolocation prompt again.

---

## 4. Branching & Reminders
12. **Edit-and-resend Branching**:
    - Edit an earlier message in the conversation and click save.
    - **Expected Result**: A new message branch is created in the database referencing the edited parent, leaving the original sibling messages untouched.
13. **Version Navigation Selector**:
    - Locate the edited message thread in the UI.
    - **Expected Result**: Sibling message nodes display version selector pagination buttons (e.g. `< 1 of 2 >`). Clicking them re-renders the conversation paths.
14. **Active/Inactive Reminder Muting**:
    - Create a reminder in Branch A. Edit an earlier message to create Branch B.
    - **Expected Result**: The reminder in Branch A has `branch_active` updated to `false` in the database. Toggling back to Branch A updates it to `true`.
15. **User-Enabled Toggle Persistency**:
    - Manually disable the reminder in the UI (`user_enabled = false`). Toggle branches back and forth.
    - **Expected Result**: The `user_enabled` flag remains `false` across all branch transitions, preserving user preferences.

---

## 5. Title, Search & History Sidebar
16. **Title Auto-generation**:
    - Complete the first message exchange (1 user message + 1 plain conversational assistant message).
    - **Expected Result**: The endpoint `/api/chat/generate-title` is triggered, renaming the session title from `'Untitled Triage Session'` to a summarized title in the database.
17. **First-Exchange Tool Title Auto-generation**:
    - Start a new session and send a message that immediately triggers `generate_triage_summary` on turn one.
    - **Expected Result**: The title is successfully generated, correctly ignoring the intermediate tool execution rows.
18. **Relative Timestamps**:
    - Check the date labels on session cards.
    - **Expected Result**: Displays relative times (e.g., `Today`, `Just now`, `3 d. ago`, `1 wk. ago`) instead of static dates.
19. **Search Across Sessions & Content (Floating Pill)**:
    - Type a keyword in the floating bottom search pill.
    - **Expected Result**: Filters history entries and displays active-branch matched preview text snippets.
20. **Session Action Menu & Deletion**:
    - Click the ellipsis (`...`) menu on a history card. Click `Delete`.
    - **Expected Result**: The session card fades out of the UI instantly and is removed from the database.
21. **New Chat FAB**:
    - Tap the floating `New +` FAB at the bottom right.
    - **Expected Result**: Starts a clean conversation, resetting the homepage welcome text and clearing composer states.

---

## 6. Composer & Message-Level Actions
22. **Manual File Picker**:
    - Tap the Paperclip icon button next to the composer textarea.
    - **Expected Result**: Opens a file selection window to select and upload up to 3 symptom images.
23. **Clipboard Paste & Drag-and-drop Images**:
    - Paste an image or drag/drop it on the composer.
    - **Expected Result**: Previews of attached images appear as thumbnails above the textarea with removal controls.
24. **Auto-Growing Textarea & character counter**:
    - Type a long message in the input area.
    - **Expected Result**: Textarea grows dynamically to height limit. When character length exceeds 400, a counter appears at the bottom, shifting from amber to red as it nears 500.
25. **Copy Message Text**:
    - Click the Copy icon button on an assistant message bubble.
    - **Expected Result**: The text content is successfully copied to the clipboard, and the button displays a temporary *"Copied"* label.
26. **Flag Message Toggle**:
    - Click the Flag icon button on an assistant message bubble.
    - **Expected Result**: Toggles the flag status, sending a request to `/api/chat/flag` and visually marking the flag icon in the UI.
27. **Stop Generation**:
    - Click the stop action button (square icon) in the composer while Gemma is typing a response.
    - **Expected Result**: Aborts the request immediately and reverts the UI to chatting state.
28. **Scroll to Bottom Button**:
    - Scroll up inside a long chat thread.
    - **Expected Result**: A floating scroll-to-bottom arrow button appears. Tapping it smoothly scrolls the container down.
29. **Specific Status Processing Labels**:
    - Send a message and watch the loader.
    - **Expected Result**: Instead of a generic spinner, the screen displays rotating labels: *"Reviewing your symptoms..."*, *"Checking for warning signs..."*, etc.
