# MyApp

Android app (also runs on iPhone and web) built with Expo / React Native.

## How to run
- Install packages: `npm install`
- Start: `npx expo start`, then scan the QR code with the Expo Go app on an Android phone (same Wi-Fi)
- Web preview: `npx expo start --web` (opens at http://localhost:8081)
- Android APK: GitHub Action `.github/workflows/android-apk.yml` builds a release APK and attaches it to a GitHub Release. Run it from GitHub -> Actions -> "Android APK" -> Run workflow, or push a tag like `v1.0.1`. Package id `com.studiopass.app`; signed with the template debug keystore (fine for testing/sideloading, needs a real upload key before the Play Store). Bump `android.versionCode` in app.json for each new APK so phones accept it as an update.
- Cloud (claude.ai/code) sessions: use the personal environment "MyApp" (allows mdqyopwdrvysiuxaiztg.supabase.co). Metro there does not hot-reload: restart `npx expo start --web --clear` after each change.

## Project layout
- `src/app/` - screens (Expo Router: each file is a screen/route). Route guards in `src/app/_layout.tsx` (Stack.Protected: sign-in -> onboarding -> app)
- `src/lib/` - Supabase client (`supabase.ts`), auth context (`auth.tsx`), `useLoad` data hook, formatting helpers, types
- `src/components/ui.tsx` - shared UI kit (Screen, Text, Button, Field, Card, Badge, Chip...). Colors in `src/constants/theme.ts`
- `supabase/migrations/` - database schema, RLS policies and RPC functions. Academies/students are created only via RPCs (create_academy, request_join, decide_student, invite_guardian, link_guardian_invites, find_academy). Attendance is written only via RPCs too (set_academy_location, check_in, mark_attendance, request_leave, cancel_leave, set_class_cancelled, register_push_token). Internal helpers live in the `private` schema (not exposed to the API).
- `assets/` - images, icons, fonts

## Backend setup (Supabase)
- `.env.local` (not committed) needs `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (publishable key). See `.env.example`. On a new laptop, copy them again from the Supabase dashboard.
- Sign-in is phone OTP (+91). During development use Supabase test phone numbers (Auth -> Phone provider -> test OTPs) so no real SMS is needed.
- Phone numbers are stored as digits with country code (e.g. 919876543210), matching auth.users.phone.
- Expo Go on Android can't receive remote push notifications (SDK 53+); push needs a development build (planned for Phase 2).

## Working across laptops
Code lives on GitHub. On a new laptop: install Git, Node.js and Claude Code, clone the repo, run `npm install`.
Keep the "Progress" section below up to date so any new Claude session can continue.
**Always push every update:** after each change (code, migrations, docs), update the Progress section, commit, and push to `main` on GitHub straight away, so the other laptop can `git pull` and continue. Never leave work only on one machine or in a cloud session.
On the other laptop, run `git pull` before starting work.

## App idea
Fee collection + attendance app for dance studios first (later gyms, tuition, training centres). India, prices in INR.
- One app, roles per academy: owner (admin), staff, student, parent. Phone OTP sign-in.
- Owner creates academy, batches, time slots, monthly fee; gets an academy code.
- Student enters academy code -> owner gets push to approve -> student sees that academy. Parents link to child (invite by phone, or code + owner approval).
- Attendance: student scans the academy's QR code (poster at the studio) during the class window. Owner can correct by hand. (Was GPS check-in until the 2026-12-03 redesign.)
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
- 2026-12-03: Phase 2 (attendance) built and applied (migrations `..._phase2_attendance.sql`, `..._pg_net_schema.sql`):
  - Owner: studio location screen (`academy/[id]/location`: current GPS or pasted Google Maps coordinates, radius 50-300 m); "Today" panel on the dashboard (`components/today-classes.tsx`) with live check-ins, manual Present/Late/Absent, cancel/restore today's class.
  - Student/parent: `components/student-attendance.tsx` on the student page: Check in (expo-location, mock GPS rejected), upcoming classes with "Not coming" leave + undo, attendance history with %.
  - Rules (per academy, India time): check-in opens 15 min before start, late after 10 min, closes 30 min after start; distance <= radius + GPS accuracy (max 50 m extra). All checked in the `check_in` RPC.
  - pg_cron job `studiopass-process-absences` (every 5 min) marks absent / leave after the window closes and alerts student + parents.
  - Alerts: `notifications` table + inbox screen (`/notifications`), "Alerts (n)" on home. Each insert also sends an Expo push via pg_net to tokens in `push_tokens`. Push registration (`lib/push.ts`) is skipped in Expo Go / web and until an EAS projectId exists.
  - Tested: all RPCs via SQL (location, window, distance, mock, late, absent job, leave, cancel, RLS), and the full flow in the web preview (GPS faked there, since the preview pane has no location).
  - Test data cleaned up; studio location left unset so it can be set on the phone.
- 2026-12-03: UI redesign (user asked for a premium, user-friendly look):
  - Light theme only, blue + white palette (`constants/theme.ts`: Colors is a single light palette). No dark mode.
  - Design rules from the user: no card tiles; use list rows with dividers and expandable rows (`Accordion`); hide less-used actions in the hamburger menu; don't show buttons the user doesn't need.
  - UI kit (`components/ui.tsx`): Hero, ListItem, Accordion, List, Segmented (tabs, `compact` toggle), OptionRow, Avatar, IconTile, Stat, Notice, EmptyState, IconButton, Ionicons via `@expo/vector-icons`.
  - Hamburger side menu (`components/app-menu.tsx`, MenuProvider): Home, Alerts, Create academy / Join / Add child (own role first), Sign out. Also owns the live unread-alerts count (bell in every header).
  - Home is role-based; create/join/add-child show only as an empty state, otherwise in the menu.
  - Academy dashboard: summary hero, join requests on top, tabs Today / Students / Batches / Studio. Today = expandable class rows with quick ✓ / late / ✗ marking.
  - Student page: hero with today's check-in, tabs Attendance (week/month calendar with ✓/✗ markers, `components/attendance-calendar.tsx`) / Leave / Details.
  - Test academy has sample attendance for Nov 2026 (14 rows) to show the calendar; delete before the pilot.
- 2026-12-03: Academy branding + keyboard fix (migration `..._academy_branding.sql`):
  - `academies.brand_color` (hex, null = StudioPass blue) and `academies.logo_path` (file in public bucket `academy-logos`, folder = academy id; only the owner can write, via `private.owns_logo_folder`).
  - Owner screen `academy/[id]/branding` (Studio tab -> "Logo and colour"): upload/change/remove logo (expo-image-picker, resized to 512 px with expo-image-manipulator), 10 colour swatches + custom hex. Saves straight away.
  - Theming: `lib/brand.tsx` holds the active brand (`useColors()`, `useApplyBrand()`); `brandPalette()` in `constants/theme.ts` derives the accent colours. Dashboard/student page use their academy's brand; home uses it when the user has exactly one academy. Sign-in/onboarding always StudioPass blue; last brand remembered in AsyncStorage and cleared on sign-out. Logo shows in heroes, lists and the side menu. Status colours (present/late/absent) never change.
  - Keyboard: `Screen` measures the keyboard and lifts the page, then scrolls the focused field (plus the button under it) into view. Needed because Android edge-to-edge doesn't resize the window.
  - Test academy is now Pink with a generated "TDS" test logo; change or remove it from the Logo and colour screen.
- 2026-12-03 (in progress): Rebuilding the app to the new design (green/coral, bottom tabs, Plus Jakarta Sans, QR check-in instead of GPS, fees/payments, leads, practice music, staff, notices). Database migrations `..._phase3_fees_qr_and_more.sql` and `..._academy_contact_phone.sql` applied. All screens written; type-check and lint clean; web testing next.
- 2026-12-03: Redesign done and tested in the web preview (owner, student and parent flows):
  - Design (replaces the older blue/hamburger rules above): green + coral palette, Plus Jakarta Sans, cards, bottom tabs per role (owner/staff: Home, Members, Fees, Attendance, More; student/parent: Home, Pay, Attendance, Messages, Me). Welcome screen first for new users; Telugu/Hindi only on welcome, sign-in and onboarding so far.
  - Check-in is QR (`checkin.tsx`, expo-camera + manual code; `academy/[id]/qr` shows/prints the poster, reset code). expo-location removed; GPS screens gone.
  - Fees: fee plans, monthly dues, record payment (cash/UPI) with receipts (PDF/print/WhatsApp), UPI deep-link pay + "I've paid" claim that the owner confirms, reminders (in-app + WhatsApp text), waive dues.
  - Also: leads + public booking page (`book/[code]`), staff, notices/templates, practice music (private bucket `practice-audio`, loop/speed player), reports, academy setup checklist, profile/contact phone, notification settings.
  - Supabase advisors: only expected warnings (security definer RPCs check permissions inside; anon allowed for the public booking RPCs).
- Not possible yet: Google login (no OAuth set up), card/netbanking/AutoPay (no payment gateway; UPI deep link only), automatic WhatsApp sending (needs WhatsApp Business API; app opens WhatsApp with the text), full Telugu/Hindi translation.
- Next: test QR check-in and UPI payment on a real phone in Expo Go; Expo account + EAS development build for real push; choose payment gateway (KYC decision) and build it in test mode; translate remaining screens; clean test data before the pilot.
- 2026-12-09: Added the Android APK GitHub Action (Releases). Cloud sessions can push branches but not tags, so start builds from the Actions tab (Run workflow, version e.g. v1.0.0).
