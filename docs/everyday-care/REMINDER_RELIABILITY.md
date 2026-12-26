# Reminder reliability

## Lifecycle as implemented

| State | How it is recorded |
|---|---|
| Scheduled | `Reminder` row, `occursOn(reminder, date)` |
| Due | `reminderDue`: within 15 minutes after its time, or after a postponement ends |
| Notification sent | `last_delivered_on`, `last_delivery_outcome` = `provider_accepted` / `no_devices` / `suppressed` / `failed` |
| Delivery unconfirmed | `reminderDeliveryUnconfirmed`; shown on the caregiver overview |
| Acknowledged | `last_acknowledged_on`, by patient, or by a caregiver acting on their behalf (audited under the caregiver) |
| Snoozed | `snoozed_until`; shown at its return time on Today, Home Display and the overview |
| Not today | `dismissed_on`; patient may choose it unless the reminder is marked important |
| Help requested | notification to caregivers |
| Awaiting confirmation → caregiver told | `reminderNeedsFollowUp`: 30 to 180 minutes after last delivery, once per day per carer |

Not implemented: "caregiver following up", "confirmed by caregiver" as their own states; per-occurrence history; editing one occurrence of a series; reassignment.

## What the wording may and may not say

"Provider accepted" means the push service took the message. It is not shown as "delivered". An acknowledgement is never treated as proof the thing was done, and the follow-up notice says in its own text that unmarked does not mean missed. The notice names neither the reminder nor the person.

## Not evidenced

- That `DeliverDueReminders` runs every five minutes in production.
- That any push has reached any device. The workspace has had no subscriptions.
- The follow-up path end to end.

These are BLOCKED BY EXTERNAL CONFIGURATION or REQUIRE REAL DEVICE VALIDATION and must not be described as working.
