// Trust and verification facts. Nothing here is invented: every badge on the site is built from what you fill in below,
// and a badge that has no data simply does not appear. Fill a field only with something a customer can check themselves.
//
//  gstin           15-character GST number, e.g. '37ABCDE1234F1Z5'. Shown with a link to the GST portal's public search.
//  gstVerified     set true only after you have looked the number up on the GST portal. Until then the badge says
//                  "GST registered", not "GST verified".
//  iba.status      'approved' once the Indian Banks' Association approval is in hand, 'applied' while it is pending, '' to hide.
//  iba.memberNo    the approval / membership number printed on the certificate (required for the badge to show).
//  iba.validTill   YYYY-MM-DD, so an expired approval is never shown as current.
//  iba.verifyUrl   a public page where a customer can confirm the approval (optional).
export const trust = {
  legalName: '',
  gstin: '',
  gstVerified: false,
  gstVerifiedOn: '',
  iba: { status: '', memberNo: '', validTill: '', verifyUrl: '' },
  udyam: '',
  established: '',

  // What PackersHub checks before it lists a mover as "verified". Edit the list so it matches what you really do;
  // it is shown word for word on /trust/ and in llms-full.txt.
  checks: [
    'Business address and phone number confirmed',
    'GST registration looked up on the public GST portal',
    'IBA approval number and validity date checked (where the mover has one)',
    'Written quote practice confirmed',
    'Customer feedback reviewed; a mover with repeated complaints is removed',
  ],
};
