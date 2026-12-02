# MyApp

Android app (also runs on iPhone and web) built with Expo / React Native.

## How to run
- Install packages: `npm install`
- Start: `npx expo start`, then scan the QR code with the Expo Go app on an Android phone (same Wi-Fi)
- Web preview: `npx expo start --web` (opens at http://localhost:8081)

## Project layout
- `src/app/` - screens (Expo Router: each file is a screen/route). Route guards in `src/app/_layout.tsx` (Stack.Protected: sign-in -> onboarding -> app)
- `src/lib/` - Supabase client (`supabase.ts`), auth context (`auth.tsx`), `useLoad` data hook, formatting helpers, types
- `src/components/ui.tsx` - shared UI kit (Screen, Text, Button, Field, Card, Badge, Chip...). Colors in `src/constants/theme.ts`
- `supabase/migrations/` - database schema, RLS policies and RPC functions. Academies/students are created only via RPCs (create_academy, request_join, decide_student, invite_guardian, link_guardian_invites, find_academy)
- `assets/` - images, icons, fonts

## Backend setup (Supabase)
- `.env.local` (not committed) needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (publishable key). See `.env.example`. On a new laptop, copy them again from the Supabase dashboard.
- Sign-in is phone OTP (+91). During development use Supabase test phone numbers (Auth -> Phone provider -> test OTPs) so no real SMS is needed.
- Phone numbers are stored as digits with country code (e.g. 919876543210), matching auth.users.phone.
- Expo Go on Android can't receive remote push notifications (SDK 53+); push needs a development build (planned for Phase 2).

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
- 2026-12-03: Phase 1 code written (sign-in, profile/role, create academy + code, batches, join by code, owner approve/reject with live updates, parent invite by phone, add child). Type-check and lint clean.
- 2026-12-03: Supabase project `studiopass` created (ref mdqyopwdrvysiuxaiztg, ap-south-1, free, org "Rathan App"). Both migrations applied via the Supabase connector. Phone provider on with placeholder Twilio values + test numbers 919000000001/2/3 = OTP 123456 (valid until 2027-02-28). Full Phase 1 flow tested in web preview: owner creates academy + batch, student joins by code with parent number, owner approves, parent signs in and sees child as Active. Test academy "Test Dance Studio" code 9FS4N9.
- 2026-12-03: Confirmed working on the user's Android phone in Expo Go (`npx expo start --port 8083`, same Wi-Fi, no errors in Metro log).
- Next: Phase 2 (attendance: studio pin, location check-in, absent alerts, push via development build).
