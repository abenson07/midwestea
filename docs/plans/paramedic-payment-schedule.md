# Build plan: Paramedic payment wording (display only)

Branch: `feat/paramedic-payment-schedule`. Price: $100, already agreed with the client.

## What changes, in one paragraph

The client sets the Paramedic class price to **$3,000** in their admin. The existing billing then charges $300 at sign-up, **$1,500** three weeks before class and **$1,500** one week after class starts, with **no billing code changes**. Staff work out each student's plan for the rest and use Void and reissue or Custom invoices. Our job is only what Paramedic visitors and students **see**: keep showing the real $8,800 total, replace "three easy payments" wording with a personalized-plan message, and stop telling Paramedic students they're "paid in full" or "All paid". Every change is Paramedic-only (course code `PARA`). Other programs must render exactly as before.

## Decisions (don't revisit)

| Topic | Decision |
|---|---|
| Billing code, Stripe, crons, admin | Untouched. |
| Which program | `PARA` only. Matched on course code, so future Paramedic classes are covered. |
| Program total on the site | Locked to $8,800 for Paramedic, no longer read from the class price. |
| $300 registration fee | Still read live from the class. |
| First payment amount ($1,500) | Read live as half the class price wherever a class is open, so the page always matches the real bill. Fixed "$1,500" only as the fallback when no class is open. |
| Representative wording | "A representative will contact you regarding your payment plan." (Alex's wording.) |
| "You will receive emails reminding you of these dates." on checkout | Leave as is (Alex: don't worry about it). |
| Stripe hosted invoice pages, reminder email | No change. Staff void the bills they don't want. |
| Student billing, invoices and class pages | No change. They list the real bills. |
| Old `/checkout/confirm` page | Being removed separately in PR #66. Not part of this work. |
| Same-day sign-up due-date bug (all programs) | Not fixing; it's billing code. Known risk for sign-ups on the last day (Jan 4 for PARA-003). |

## Decided after the plan checks (Alex, all yes)

1. **"$0" placeholders:** replace with $8,800 (Step 2, fallback text).
2. **Dashboard label:** ignore voided (cancelled) bills for Paramedic, so a paid-up student reaches "Up to date" (Step 8). Paramedic only.
3. **Voided bills in the student portal:** hide them from Paramedic students on the billing, invoices and class pages (Step 9). Paramedic only.

## Before starting

1. **Database:** switch `apps/webapp/.env.local` to the non-production Supabase project (Alex). Local Stripe is already a test key (`sk_test`).
2. **Branch:** `git fetch`, then rebase `feat/paramedic-payment-schedule` onto the latest `origin/main` (PR #66 may have merged).
3. **Test class price:** in the test database, set the Paramedic test class `price` to `300000` and `registration_fee` to `30000` (Alex runs it; SQL handoff, no direct DB access):
   ```sql
   update classes set price = 300000, registration_fee = 30000 where course_code = 'PARA' and class_id = '<test class id>';
   ```

## Step 1: Shared Paramedic constants

**New file** `lib/paramedic-display.ts`:

```ts
export const PARAMEDIC_COURSE_CODE = 'PARA';
export const PARAMEDIC_TOTAL_CENTS = 880_000;          // shown as the program total
export const PARAMEDIC_FIRST_PAYMENT_FALLBACK = '$1,500'; // only when no class is open
export const PAYMENT_PLAN_NOTE = 'A representative will contact you regarding your payment plan.';

export function isParamedic(courseCode: string | null | undefined): boolean {
  return (courseCode ?? '').toUpperCase() === PARAMEDIC_COURSE_CODE;
}
```

Every later step imports from here, so the wording and the $8,800 live in one place.

## Step 2: Paramedic page and /programs card keep showing $8,800

All in `lib/marketing/enrich-page-checkout.ts`. `pricing.courseCode` is the course code for the page (`/paramedic` → `PARA`, through `getCourseCodeFromRoute` in `lib/marketing/active-classes-server.ts:29`).

- **`applyPricingToProps` (line ~40).** When `isParamedic(pricing.courseCode)`, use `PARAMEDIC_TOTAL_CENTS` instead of `getProgramPriceCents(...)` for `programPrice` / `programPriceProse`. That covers:
  - Hero "…all for $8,800." (`priceNote`, lines ~92-96)
  - Sticky enrollment bar total (`totalPrice`, lines ~86-90)
  - Registration fee (`registerPrice`, `price`) stays live.
- **`applyParamedicPricingToProps` (line ~114).** "Total program cost" footer: always `$8,800.00` from `PARAMEDIC_TOTAL_CENTS`. Stop deriving it from `getInstallmentSchedule`.
- **`enrichProgramGallerySections` (line ~250).** For a `PARA` card, use `PARAMEDIC_TOTAL_CENTS` instead of the live price. The card's text in `lib/marketing/programs-gallery-data.ts:53` has a "$0." placeholder that this replaces.
- **Fallback text:** also replace the placeholders in the content files so Paramedic never shows "$0" if live data is missing: `lib/marketing/pages/paramedic-content.tsx:36` `totalPrice: "0"` → `"8,800"`, and `lib/marketing/programs-gallery-data.ts:53` "…all for $0." → "…all for $8,800." (The hero text at `paramedic-content.tsx:13` already says $8,800.)
- **Not affected:** home page slides (`enrichHomeCourseSlidesSections`) and `/courses` cards (`enrichCourseGallerySections`) show the registration fee only.

## Step 3: Paramedic pricing box wording

**File** `components/marketing/paramedic-pricing.tsx:130`, `ParamedicPricingDefaults` (only `/paramedic` uses this component).

- `heading`: "Personalized payment plans"
- `intro`: "Register today for $300. Your first tuition payment of $1,500 is due 3 weeks before class, and we'll build a plan for the rest that works for you."
- `payments`:
  1. "Due Today:" / "$300 registration fee" / note "Due at enrollment, non-refundable" (emphasized). Fixes the stale `$50` default.
  2. "First payment:" / "$1,500" / note "Due 3 weeks before class starts"
  3. "Remaining tuition:" / "Personalized payment plan" / note "A representative will contact you to set up your plan"
- `included` / `excluded`: unchanged (line items and the $8,800.00 total stay).

**File** `lib/marketing/enrich-page-checkout.ts`, `applyParamedicPricingToProps`:
- `payments[0]` amount: live registration fee (as today).
- `payments[1]` amount: live half of the class price (`Math.floor(price / 2)`, same as the bill), or `PARAMEDIC_FIRST_PAYMENT_FALLBACK` with no class. Keep the note "Due 3 weeks before class starts". No specific date.
- `payments[2]`: always the default text above. Never a dollar amount.
- `intro`: if the live first payment isn't $1,500 (the client hasn't changed the price yet), build the sentence from the live amount so the intro never contradicts the list.
- `getInstallmentSchedule` / `InstallmentSchedule` in `lib/marketing/marketing-pricing.ts:53-90` become unused. Delete them (enrich is the only caller).

## Step 4: Success-story preview page

**File** `app/(marketing)/_landing-pages/student-success-story/content.tsx:196` (served at `/preview-landing-pages/student-success-story`; Paramedic-only).
- Change the FAQ answer to: "$8,800 total. $300 to register, $1,500 before class, and a personalized payment plan for the rest."
- The "$8,800" figures in its comparison table (lines 47, 54) stay.

## Step 5: Checkout payment box

**File** `components/CheckoutPaymentSchedule.tsx`.
- Add an optional prop `courseCode?: string`.
- When `hasTuition && isParamedic(courseCode)`:
  - Keep the "$300.00 registration fee / Due today · non-refundable" block.
  - Replace "The remainder of your tuition will be {price} and due in two installments." (line ~219) with `PAYMENT_PLAN_NOTE`.
  - Keep the "First Payment {halfPrice} / Due {date}" row. With the price at $3,000 that's $1,500 and the real due date.
  - Keep "You will receive emails reminding you of these dates."
- Everything else renders as today.

**File** `app/(platform)/checkout/details/page.tsx:565`: pass `courseCode={classData.course_code || undefined}`. It's on the shared `Class` type (`packages/types/class.ts:7`) and returned by `/api/classes/by-class-id/[classId]`.

The checkout header ($300) and Stripe's own page ($300) need no change.

## Step 6: Enrollment confirmation email

- `emails/content/enrollment/default.ts`: add an optional `paymentNote?: string` to `CourseEnrollmentContent`.
- `emails/content/enrollment/paramedic.ts`: set `paymentNote: PAYMENT_PLAN_NOTE`. Content is picked by course code (`emails/content/enrollment/index.ts:7`).
- `emails/enrollment-successful.tsx` (payment block, line ~88): when `content.paymentNote` is set, render it under "Your registration fee is paid! Your next payment is {remainingCost}.", inside the `hasInstallments` block. If there are no installments, render it on its own so it still shows.
- Keep "Payment Due {date}" and "Your next payment is $1,500".
- Update the dev preview (`emails/dev-preview-registry.tsx:114`) with a Paramedic example so it can be checked at `/dev/email-preview`.

## Step 7: Payment receipt email

**File** `lib/tuition-receipt.ts`.
- Line 62: also select `course_code` from `classes`.
- Lines 101-104: when `isParamedic(course_code)`, set `balanceMessage` to `PAYMENT_PLAN_NOTE`. Never "remaining balance" or "paid in full" for Paramedic.
- Other programs unchanged. The template already ends with "Questions about your payment? Contact …", so nothing else is needed.
- The receipt is sent only for `tuition_a`, `tuition_b` and `custom` payments (line 24), not the $300.

## Step 8: Student dashboard label

**File** `lib/prerequisites.ts:467`, `derivePaymentStatusLabel`, shown as "Payment: {label}" in `components/ui/StudentClassRequirements.tsx:226`.
- For Paramedic (`isParamedic(invoices[0].course_code)`; `StudentInvoice` has `course_code`, `lib/student-billing.ts:7`):
  - Ignore `cancelled` bills before deciding (decided). The invoices come from `getMyProgramInvoices` (`lib/student-billing.ts:20`), which returns every row, voided ones included; `getInvoiceDisplayStatus` reports them as `cancelled` (line 56).
  - When every remaining invoice is paid, return "Up to date" instead of "All paid".
- The label is informational only (prerequisites and access never read it).

## Step 9: Hide voided bills from Paramedic students

Files: `app/(platform)/student/billing/page.tsx`, `app/(platform)/student/invoices/page.tsx`, `app/(platform)/student/classes/[classId]/page.tsx`. Each lists every invoice and shows cancelled ones with a grey "Cancelled" badge.
- Filter out invoices where `getInvoiceDisplayStatus(invoice) === 'cancelled' && isParamedic(invoice.course_code)` before rendering. Do it once where each page loads its list.
- Other programs keep seeing their cancelled bills as today.
- The student home page's to-do list already skips cancelled bills, so it needs no change.
- If a shared filter helper goes in `lib/student-billing.ts`, keep the word "prerequisite" out of that file; `npm run verify:separation` fails on it.
- "Pay All Remaining" / "Pay remaining" are unaffected; they only ever include pending bills.

## Not changing (checked)

- Billing (`lib/enrollments.ts`), Stripe, webhooks, crons, admin screens, refunds, void and reissue.
- Checkout header, Stripe Checkout page, success page.
- Reminder email (manual; uses the bill's own name and amount). Stripe hosted invoice pages.
- Student billing, invoices and class pages, and "Pay All Remaining": real bills only.
- Fully enrolled, class reminder, waitlist and prerequisite emails: no money.
- Home page slides and `/courses` cards: registration fee only.
- Voiding, reissuing, custom invoices, amount or date changes: none of them send the student an email from our code, and our code never asks Stripe to email invoices.
- Admin demo data (`classMocks.ts`) with "$8,800" / "$4,400": demo mode only, never shown to students.
- Paramedic page FAQ ("registration fee is non-refundable") and the site FAQ ("options vary by course"): still true.

## Testing

**Checks:** `npx tsc --noEmit` and `npm run build`. `npm run lint` can't run (no ESLint config in the repo, on `main` too).

**On screen (local, test DB, PARA test class at $3,000):**
1. `/paramedic`: hero "$8,800", sticky bar "$8,800", "Personalized payment plans", list $300 / $1,500 / personalized plan, "Total program cost $8,800.00".
2. `/programs`: Paramedic card says $8,800.
3. Another program page (EMT) and its card: unchanged.
4. Checkout for the PARA test class: $300 today, representative line, "First Payment $1,500 Due {date}". Checkout for EMT: unchanged.
5. `/dev/email-preview`: Paramedic confirmation shows $1,500 plus the representative line; default program unchanged.
6. With no PARA class open: pricing box falls back to "$1,500", total still $8,800.

**End to end** (test mode, `stripe listen` forwarding to local webhook):
1. Sign up for the PARA test class. Pay $300 on Stripe's test page.
2. Check the confirmation email, and that the portal shows two $1,500 bills.
3. Pay the first $1,500 from the portal. Check the receipt says the representative line, not a balance.
4. Check the portal pages and dashboard right after step 3 ("Partially paid" is correct here).
5. Alex does the void and reissue in admin (no destructive clicks by Claude). Pay the new bills; the final receipt must not say "paid in full", and the dashboard must say "Payment: Up to date".
   After the void: the voided bill is hidden, and the dashboard isn't stuck on "Partially paid" once everything is paid.
6. Repeat steps 1-3 quickly for an EMT test class: wording unchanged.

## Ship

Commit on the branch, then ask Alex before pushing or opening a PR. Check the PR is still open before any later push.

## Client setup (from the email already sent)

1. Change the Paramedic **class** price to $3,000.
2. Also change the Paramedic **course** price to $3,000, so new Paramedic classes default to it (`CreateClassModal.tsx:73` fills the price from the course).
3. Students already registered keep their $4,400 bills; staff use Void and reissue.
4. Admin revenue shows $3,300 per student until staff add the rest of each plan.
5. The second $1,500 is due 1 week after class starts. If staff haven't reissued it by then, the student sees it as past due in their portal, including a "Past due payment" item on their home page.
