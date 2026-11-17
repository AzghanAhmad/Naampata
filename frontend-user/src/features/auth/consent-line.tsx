import Link from "next/link";

/**
 * AL 3.1 step 3: the recorded consent shown with "Agree and join" — the words are AL_TEXT.consentLine,
 * with Terms and Privacy Policy linked to their pages.
 * TODO(spec): PRD-02 4.1.2 / 5.1 — the lawyer words the consent and the marketing box.
 */
export function ConsentLine() {
  return (
    <p className="text-center text-caption">
      By joining you confirm you are 18 or over and agree to the{" "}
      <Link href="/terms" className="underline">
        Terms of Service
      </Link>{" "}
      and{" "}
      <Link href="/privacy" className="underline">
        Privacy Policy
      </Link>
      .
    </p>
  );
}
