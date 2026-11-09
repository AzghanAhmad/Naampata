import { Mail, MessageCircle, MessageSquareText, Phone } from "lucide-react";
import { buttonClasses } from "@/components/ui";
import type { ListingContact } from "@/types/listing";
import { cn } from "@/lib/cn";

/** BL 4.7.8: the WhatsApp button needs a verified number — the primary phone when the toggle is on. */
export function verifiedWhatsapp(c: ListingContact) {
  if (!c.whatsapp) return undefined;
  const isPrimary = c.whatsapp === c.primaryPhone?.e164;
  return (isPrimary ? c.primaryPhone?.verified : c.whatsappVerified) ? c.whatsapp : undefined;
}

/**
 * BL 4.7.2 / 4.7.5: only the buttons the listing actually has. A verified phone gives Call and SMS, a verified
 * WhatsApp number gives WhatsApp, a verified email gives Email. Unverified values are never shown.
 */
export function ContactButtons({ contact, size = "sm", className, labels = true }: { contact: ListingContact; size?: "sm" | "md"; className?: string; labels?: boolean }) {
  const phone = contact.primaryPhone?.verified ? contact.primaryPhone.e164 : undefined;
  const wa = verifiedWhatsapp(contact)?.replace(/\D/g, "");
  const email = contact.email?.verified ? contact.email.address : undefined;
  const buttons = [
    phone && { href: `tel:${phone}`, label: "Call", icon: <Phone className="h-4 w-4" />, variant: "navy" as const },
    phone && { href: `sms:${phone}`, label: "SMS", icon: <MessageSquareText className="h-4 w-4" />, variant: "outline" as const },
    wa && { href: `https://wa.me/${wa}`, label: "WhatsApp", icon: <MessageCircle className="h-4 w-4" />, variant: "outline" as const, external: true },
    email && { href: `mailto:${email}`, label: "Email", icon: <Mail className="h-4 w-4" />, variant: "outline" as const },
  ].filter(Boolean) as { href: string; label: string; icon: React.ReactNode; variant: "navy" | "outline"; external?: boolean }[];

  if (buttons.length === 0) return null;
  return (
    <div className={cn("flex flex-wrap gap-2", className)}>
      {buttons.map((b) => (
        <a
          key={b.label}
          href={b.href}
          {...(b.external ? { target: "_blank", rel: "nofollow noopener noreferrer" } : {})}
          className={buttonClasses(b.variant, size === "sm" ? "sm" : "md")}
          aria-label={labels ? undefined : b.label}
        >
          {b.icon}
          {labels && b.label}
        </a>
      ))}
    </div>
  );
}
