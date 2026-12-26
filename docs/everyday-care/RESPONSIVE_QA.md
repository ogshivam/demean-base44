# Responsive QA

No visual pass was run for this release. The signed-in app cannot be rendered locally, so the changed screens have not been seen at any width.

Screens whose layout changed and must be checked at 320, 360, 375, 390, 412, 430, 600, 768, 820, 1024, 1280, 1366, 1440 and 1920, in all three languages and at the largest text size:

| Screen | What to look for |
|---|---|
| Patient shell header | The Help button is full width below the brand under 600 px and inline above it. It must not push Today's first card below the fold on a 320×568 screen. |
| Patient bottom bar | Four items in one row. "Talk to Ada" in Hindi and Marathi must not clip at 320 px. |
| Today card | Done, then later/help, then "Not today". Three rows of buttons on a small phone. |
| Today preview banner | Caregiver preview only. |
| Caregiver sidebar and drawer | Six headings; Reports is the longest group. |
| Observations | Earlier-observations list; Update button state. |
| Notification setup | The yes/no answer row wraps on a narrow phone. |

Status: REQUIRES REAL DEVICE VALIDATION.
