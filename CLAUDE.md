# MyApp

Android app (also runs on iPhone and web) built with Expo / React Native.

## How to run
- Install packages: `npm install`
- Start: `npx expo start`, then scan the QR code with the Expo Go app on an Android phone (same Wi-Fi)
- Web preview: `npx expo start --web` (opens at http://localhost:8081)

## Project layout
- `src/app/` - screens (Expo Router: each file is a screen/route)
- `assets/` - images, icons, fonts

## Working across laptops
Code lives on GitHub. On a new laptop: install Git, Node.js and Claude Code, clone the repo, run `npm install`.
Keep the "Progress" section below up to date so any new Claude session can continue.

## App idea
Fee collection + attendance app for dance studios first (later gyms, tuition, training centres). India, prices in INR.
- One app, roles per academy: owner (admin), staff, student, parent. Phone OTP sign-in.
- Owner creates academy, batches, time slots, monthly fee; gets an academy code.
- Student enters academy code -> owner gets push to approve -> student sees that academy. Parents link to child (invite by phone, or code + owner approval).
- Attendance: student taps Check in; GPS must be within ~100 m of studio pin during slot window (15 min before to 15 min after start). Reject mock locations. Owner can correct by hand. Optional rotating QR on owner's phone.
- When a slot's window closes, students without check-in or leave are marked absent; push alert to student + parents.
- Fees: monthly dues, reminders, pay online via gateway with split settlement straight to studio's bank (we never hold money); UPI AutoPay in v2; owner can record cash/direct UPI.
- Announcements, leave requests, reports (collected vs pending, attendance %).
- Stack: Expo app + Supabase (Postgres, Auth, Edge Functions, pg_cron) + Expo Push + Cashfree (or Razorpay).
- Our own subscription for studios is sold on a website, never in-app (avoids store billing/15% cut). Class fees owe 0% to stores (real-world service).
- Full analysis doc: https://claude.ai/artifact/M79LAVukq4DPuV79ipvNWn

## Decisions (2026-12-03)
- Market: India only, INR.
- App name: StudioPass (check Play Store for clashes before release; project folder/repo still called MyApp).
- Classes: fixed batches only (student belongs to one batch with fixed days/time). No slot booking or make-up slots.
- Pilot: user has 2-3 dance studios ready to test.
- Pricing for studios: decide before launch.
- Open: who does payment gateway KYC (individual vs registered business). Build payments in test mode until decided.

## Build phases
1. Accounts and academies (sign-in, roles, academy code, join approval, parent link)
2. Attendance (location check-in, absent job, push alerts, leave)
3. Fees (dues, reminders, manual record, gateway test mode with split)
4. Announcements and reports
5. Pilot with 2-3 studios, then Play Store release

## Progress
- 2026-12-03: Created Expo starter app (SDK 58), web preview working.
- 2026-12-03: Uploaded to private GitHub repo https://github.com/rathan-code/MyApp (branch `main`).
- 2026-12-03: App idea, market research and cost analysis done (see doc link above). Next: Phase 1.
