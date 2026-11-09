import { StaticPage } from "@/components/layout/static-page";
import { ContactForm } from "@/features/support/contact-form";

export const metadata = { title: "Contact us", alternates: { canonical: "/contact" } };

export default function ContactPage() {
  return (
    <StaticPage title="Contact us" description="Questions, problems or feedback: send us a message and we'll reply by email.">
      <ContactForm />
    </StaticPage>
  );
}
