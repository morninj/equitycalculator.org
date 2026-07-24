// The confidentiality notice, in one place. It appears on the printed report
// and on a share link — both hand someone's compensation to a third party, so
// the wording should never drift between them.

export type ConfidentialSubject = "report" | "link";

export function confidentialNotice(subject: ConfidentialSubject): string {
  return `This ${subject} contains highly sensitive and confidential information. Do not share it without company permission.`;
}
