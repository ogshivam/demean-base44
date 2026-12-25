# Device testing matrix

What has to be looked at before a route is called done, and — kept honest —
what has actually been looked at.

## Viewports

| Category | Viewport | Stands for |
| --- | --- | --- |
| Small phone | 320 × 568 | The worst case for a six-item nav bar |
| Android compact | 360 × 800 | The common budget Android |
| iPhone standard | 390 × 844 | |
| Android large | 412 × 915 | |
| iPhone large | 430 × 932 | |
| Small tablet | 600 × 960 | |
| iPad portrait | 768 × 1024 | The likely family tablet |
| iPad Air | 820 × 1180 | |
| Large tablet | 1024 × 1366 | |
| Tablet landscape | 1180 × 820 | Home display, guided routines |
| Small laptop | 1280 × 720 | |
| Standard laptop | 1366 × 768 | |
| MacBook | 1440 × 900 | |
| Desktop | 1920 × 1080 | |
| Large monitor | 2560 × 1440 | Does the text run away? |

Also: landscape phones, a resized desktop window, tablet split screen, browser
zoom to 200%, the patient's large-text setting, and high contrast.

## Rule

A screenshot that was captured but not looked at proves nothing. Automated
checks catch overflow and missing controls; they do not catch a layout that is
merely bad. Every route marked verified in
`docs/adaptive-experience-inventory.md` has had its screenshots opened and read
by a person or by an agent that reported what it saw.

Browser emulation is not a physical device. Anything only ever seen in Chrome's
emulator is recorded as emulated, never as device-verified — notably the
software keyboard, iOS safe areas, and audio interruption by a phone call.

## Coverage so far

Updated 2026-12-25 (V3.2). Emulated means desktop Chrome at that viewport size.

| Surface | Emulated | Signed-in | Physical device |
| --- | --- | --- | --- |
| Public pages (`/`, `/features`, `/how-it-works`, `/for-families`, `/privacy`, `/terms`, `/unsubscribe`, `/oauth/consent`) | 15 viewports, en; 3 widths, hi and mr | n/a | no |
| Auth (`/login`, `/register`, `/forgot-password`, `/reset-password`, `/mfa`) | 15 viewports, en; 3 widths, hi and mr | n/a | no |
| Patient screens | no | no | no |
| Caregiver screens | no | no | no |
| Contributor | no | no | no |
| Admin | no | no | no |
| Onboarding, invitation, data | no | no | no |

Not run at all: 200% zoom, forced colours, reduced motion, large patient text, WebKit,
Firefox, installed PWA. The harness has flags for the first three.
