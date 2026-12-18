# Issues found and fixed

"Before" results were reproduced on the original code. "After" results come from rerunning the same checks on the fixed code, using an in-memory database and simulated AI replies.

**Found by** shows where the issue was first reported. All fixes were made with Claude after Code0 reached its monthly tool limit.

| # | Type | Severity | Issue | Found by |
| --- | --- | --- | --- | --- |
| 1 | Bug | High | Revision stops at 20 cards and says everything is done | Code0 and Claude |
| 2 | Bug | High | AI cards can be saved under the wrong topic | Claude |
| 3 | Bug | Medium | Edit form opens off screen | Claude |
| 4 | Security | Medium | No limit on login attempts | Code0 and Claude |
| 5 | Security | Medium | No limit on registration | Code0 |
| 6 | Security | Low | Server accepts invalid emails and returns error details | Claude |
| 7 | Bug | Medium | Unselected AI cards disappear after saving | Claude |
| 8 | Bug | Medium | Invalid requests use up the AI limit | Claude |
| 9 | Bug | Medium | One missing AI card discards the whole set | Claude |
| 10 | Bug | Medium | Expired login is not handled when saving | Claude |
| 11 | Bug | Medium | API address is hardcoded | Code0 |
| 12 | Bug | Low | Empty login or registration request returns 500 | Claude |
| 13 | Bug | Low | Misleading or repeated messages | Claude |

## 1. Revision stops at 20 cards

- **Where:** `cardRoutes.js` (`GET /due`), `Revision.jsx`, `Dashboard.jsx`
- **Before:** with 26 cards due, the dashboard said 20. After 20 reviews, Revision said all due cards were reviewed, but 6 were left.
- **Cause:** the route sent at most 20 cards and did not say how many more were waiting.
- **Fix:** the route returns `{ cards, totalDue }`. Revision loads the next batch when one is finished and keeps the progress count. If cards cannot be loaded, it shows an error instead of "complete".
- **Test:** add more than 20 cards. The dashboard shows the full number, and Revision continues until all are done.

## 2. AI cards saved under the wrong topic

- **Where:** `Library.jsx` (`handleSaveGenerated`)
- **Before:** cards generated for "Gravity" were saved as "Optics" if the topic box changed first. If the box was empty, every save failed.
- **Cause:** saving read the topic from the form, not from the generated set.
- **Fix:** the subject and topic returned by the API are stored with the generated cards and used when saving.
- **Test:** generate cards, change the topic box, then save. They keep the original topic.

## 3. Edit form opens off screen

- **Where:** `Library.jsx` (`handleEdit`), `Library.css`
- **Before:** Edit scrolled to the top of the page, but the form is lower down.
- **Fix:** scroll to the saved cards section, where the form is.
- **Test:** scroll down and click Edit. The form is visible.

## 4 and 5. No limit on login or registration

- **Where:** `authRoutes.js`
- **Before:** 25 wrong passwords in a row were all accepted as attempts.
- **Fix:** 10 failed logins, and 10 registrations, per IP address every 15 minutes. Correct logins are not counted.
- **Test:** enter a wrong password 11 times. The last attempt shows "Too many failed login attempts." Restart the server to clear it.

## 6. Invalid emails and error details

- **Where:** `authRoutes.js`, `server.js`
- **Before:** the API accepted `not-an-email`. Invalid JSON returned an error page that included internal file paths.
- **Fix:** check the email format on the server, and return all errors as short JSON messages.

## 7. Unselected AI cards disappear

- **Where:** `Library.jsx`
- **Fix:** only saved cards leave the preview. Unselected and failed cards stay.
- **Test:** untick one card and save the rest. The unticked card is still there.

## 8. Invalid requests use up the AI limit

- **Where:** `cardRoutes.js` (`POST /generate`)
- **Before:** 10 requests with no topic blocked the user for 15 minutes.
- **Fix:** validation now runs before the limiter, in `validateGenerateRequest`.

## 9. One missing AI card discards the set

- **Where:** `gemini.js`
- **Fix:** keep the valid cards. Fail only if there are none.

## 10. Expired login when saving

- **Where:** `api.js`
- **Before:** saving a card showed "Invalid or expired token" and stayed on the page.
- **Fix:** one response interceptor clears the token and opens the login page. Login errors are excluded, because a wrong password also returns 401.

## 11. Hardcoded API address

- **Where:** `api.js`
- **Fix:** use `VITE_API_URL`, or `http://localhost:5000/api` if it is not set.

## 12. Empty request returns 500

- **Where:** `authRoutes.js`
- **Fix:** treat a missing body as empty, so the normal 400 message is returned.

## 13. Messages

- A new user with no cards is told there is nothing to revise, instead of "That's a good day's work."
- A search with no results says "No matching flashcards."
- Success messages appear once, next to the form.
- Deleting the last card in a filtered subject shows all subjects again.

## Also changed

- The server stops with a clear message if `MONGODB_URI` or `JWT_SECRET` is missing.
- Removed `@google/genai` and `express-rate-limit` from the client, which never used them.
- Filled in `server/.env.example`.

## Not fixed

See "Known limitations" in the README.
