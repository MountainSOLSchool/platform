# How the app sends email

Code adds a document to the `mail` collection. `sendQueuedMail` sends it through Amazon SES as info@mountainsol.org and records the outcome on the document.

Put `to` at the top and everything else in `message`: `subject`, `html`, `text`, `from`, `replyTo`, `headers`, `messageId`, `attachments`.

Only production emails families. Dev sends to mountainsol.org addresses and ignores the rest (`EMAIL_RECIPIENTS` in `.env.dev`), and the emulator sends nothing.

## When an email doesn't arrive

Look at `delivery` on its `mail` document.

| `delivery.state` | Meaning                                                                                                              |
| ---------------- | -------------------------------------------------------------------------------------------------------------------- |
| missing          | Not picked up. The login may be failing, which is tried again for up to a day. On dev, the address may not be staff. |
| `PROCESSING`     | Sending now. If it stays, the function stopped partway, and the email may or may not have gone.                      |
| `SUCCESS`        | Amazon accepted it. It can still bounce.                                                                             |
| `ERROR`          | Not sent, or not confirmed. `delivery.error` says why. It isn't tried again, because it may have gone.               |

To send one again, add a new document with the same contents.

## Changing the Amazon key

1. Create new SMTP credentials in Amazon SES.
2. Run `firebase functions:secrets:set SMTP_LOGIN --project <project>` and enter `{"user":"…","password":"…"}`.
3. Deploy the functions, check that an email arrives, then delete the old key in Amazon.

## Moving off the Trigger Email extension (#302)

Google freezes Firebase Extensions on **March 31, 2027**. Both senders can run at once: each claims an email before sending it, so only one of them sends. If ours can't log in, it claims nothing and the extension sends as before.

1. **Before merging,** create `SMTP_LOGIN` in both projects from the extension's login. A deploy fails without it. This prints nothing:
    ```bash
    bash tools/copy-smtp-login.sh
    ```
2. **Merge.** On dev, queue an email to yourself and check that it arrives.
3. **Release to production.** Check for a few days that emails arrive once.
4. **Uninstall the extension:** `firebase ext:uninstall firestore-send-email --project prod`. Check that one more email arrives.
5. **Change the Amazon key** (above). The old one is part of the extension's settings.
6. Delete this section, `tools/copy-smtp-login.sh`, and the `firestore-send-email-SMTP_PASSWORD` secret.

**To go back** before step 4, delete the `sendQueuedMail` function. The extension carries on.
