# Facts to confirm and add

The new pages (`src/copy/pages/payments-and-booking.md`, `transit-insurance-and-claims.md`, `moving-timeline.md`) state only what the site already says. These facts are not in the code or the copy, so the pages ask customers to request them in writing. When you confirm one, paste the matching text into the page and set `updated:` to today's date.

## 1. Resolved 
- The Chennai page no longer states an advance percentage. The standard advance is the one in `SITE.pay` (`src/config/site.js`, 20%, minimum ₹500). If the balance is due on a fixed day, add that sentence to step 5 of the payment page.
- No page says any more that transit insurance is included on every plan, or that PackersHub is IBA approved. Add either statement back only after the facts in sections 3 and 5 are confirmed.

## 2. Payment and booking
| Fact | Where to add it | Example sentence (edit to match your real rule) |
|---|---|---|
| Cancellation terms | Section "Can I change the date or cancel?" | "If you cancel more than __ days before the move, the advance is refunded in full / less __." |
| Refund time | Same section | "Refunds are paid within __ working days to the original payment method." |
| When the balance is due | Booking step 5 | "The balance is due __ (on loading / on delivery)." |
| Other payment methods (cash, bank transfer, cheque) | "How do I pay online?" | "You can also pay by __." |

## 3. Transit insurance and claims
| Fact | Where to add it |
|---|---|
| Insurer name and policy type | Section "What does transit insurance cover?" |
| Insured value (per move or per item) and any excess | Same section |
| Excluded items | Same section |
| Days within which damage must be reported | Claim step 2 |
| How long a claim takes and the documents needed | Claim step 5 |

## 4. Timing
| Fact | Where to add it |
|---|---|
| Typical transit days for long routes (for example 100, 500, 1,000 km) | Section "How long does a move take?" |
| How long a 2 BHK, 3 BHK or villa takes to pack and load | Same section |

## 5. Trust items that make these pages stronger (outside this release)
- Real customer reviews (`src/data/reviews.js`, 5 or more).
- IBA membership number in `src/data/trust.js`. Until then no page claims IBA approval.
- GST number in `src/data/trust.js`.
