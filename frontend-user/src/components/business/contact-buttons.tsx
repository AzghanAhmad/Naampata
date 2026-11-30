import { Mail, MessageCircle, MessageSquareText, Phone } from "lucide-react";
import { buttonClasses } from "@/components/ui";
import type { ListingContact } from "@/types/listing";
import { cn } from "@/lib/cn";

/** The WhatsApp button uses the WhatsApp number (the primary phone when the toggle is on). Phones are not verified. */
export function verifiedWhatsapp(c: ListingContact) {
  if (!c.whatsapp) return undefined;
  return c.whatsapp;
}

/**
 * Only the buttons the listing actually has. A phone gives Call and SMS, a WhatsApp number gives WhatsApp, an
 * email verified by email gives Email.
 */
export function ContactButtons({ contact, size = "sm", className, labels = true }: { contact: ListingContact; size?: "sm" | "md"; className?: string; labels?: boolean }) {
  // Spaces, dashes and brackets break tel:/sms: links on some phones; a leading + stays.
  const phone = contact.primaryPhone?.e164 ? contact.primaryPhone.e164.replace(/[^\d+]/g, "") : undefined;
  const wa = verifiedWhatsapp(contact)?.replace(/\D/g, "").replace(/^00/, "");
  const email = contact.email?.verified ? contact.email.address.trim() : undefined;
  const buttons = [
    phone && { href: `tel:${phone}`, label: "Call", icon: <Phone className="h-4 w-4" />, variant: "navy" as const },
    phone && { href: `sms:${phone}`, label: "SMS", icon: <MessageSquareText className="h-4 w-4" />, variant: "outline" as const },
    wa && { href: `https://wa.me/${wa}`, label: "WhatsApp", icon: <MessageCircle className="h-4 w-4" />, variant: "outline" as const, external: true },
    email && { href: `mailto:${encodeURI(email)}`, label: "Email", icon: <Mail className="h-4 w-4" />, variant: "outline" as const },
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
