import Link from "next/link";
import { Notice } from "@/components/ui";
import { AL_TEXT } from "@/constants/auth";

/** A step opened without its flow (reload in another tab, expired token): AL 5.2 says just "Please sign in". */
export function FlowExpired() {
  return (
    <Notice tone="info" title={AL_TEXT.pleaseSignIn}>
      <Link href="/login" className="font-medium underline">
        Go to sign in
      </Link>
    </Notice>
  );
}
