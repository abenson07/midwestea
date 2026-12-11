/**
 * Paramedic-only display values. Billing is untouched: the Paramedic class is
 * priced at $3,000 in admin so the system bills $300 + $1,500 + $1,500, and
 * staff set each student's plan for the rest by hand. These values keep what
 * Paramedic visitors and students see consistent with that.
 */

export const PARAMEDIC_COURSE_CODE = 'PARA';

/** Real program total, shown on the site instead of the class price. */
export const PARAMEDIC_TOTAL_CENTS = 880_000;

/** First tuition payment, shown only when no Paramedic class is open. */
export const PARAMEDIC_FIRST_PAYMENT_FALLBACK_CENTS = 150_000;

export const PAYMENT_PLAN_NOTE =
  'A representative will contact you regarding your payment plan.';

export function isParamedic(courseCode: string | null | undefined): boolean {
  return (courseCode ?? '').toUpperCase() === PARAMEDIC_COURSE_CODE;
}

/**
 * Drops voided (cancelled) Paramedic bills from a student's list. Staff void
 * bills while setting each plan, and the old amounts shouldn't show.
 */
export function hideVoidedParamedicBills<
  T extends { transaction_status?: string | null; course_code?: string | null },
>(invoices: T[]): T[] {
  return invoices.filter(
    (invoice) => !(invoice.transaction_status === 'cancelled' && isParamedic(invoice.course_code)),
  );
}
