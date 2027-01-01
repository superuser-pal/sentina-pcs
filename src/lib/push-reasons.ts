import { backupTexts } from "../text/status.ts";

export const RECORDED = backupTexts.all.en.reasons;
type Reason = keyof typeof RECORDED;
export const REASONS: ReadonlyArray<[RegExp, Reason]> = [
  [/\[rejected\]|non-fast-forward|fetch first/i, "behind"],
  [/Authentication failed|Permission denied|could not read (Username|Password)|\b(HTTP|error:?) 40[13]\b/i, "sign_in"],
  [/Could not resolve host|unable to access|timed out|timeout/i, "unreachable"],
];
export const reasonRecorded = (text: string): Reason | undefined => (Object.keys(RECORDED) as Reason[]).find((reason) => RECORDED[reason] === text);

export function saidPushReason(recorded: string): string {
  const reason = reasonRecorded(recorded);
  return reason === undefined ? recorded : backupTexts().reasons[reason];
}
