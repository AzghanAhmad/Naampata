import Link from "next/link";
import { Logo } from "@/components/layout/logo";

export const metadata = { robots: { index: false } };

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-dvh flex-col lg:grid lg:grid-cols-[1fr_minmax(0,520px)]">
      <aside className="relative hidden overflow-hidden bg-navy-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <Logo inverted />
        <div className="max-w-md">
          <p className="text-3xl font-semibold tracking-tight">Local businesses, found and contacted in seconds.</p>
          <p className="mt-4 text-slate-300">Search nearby shops and services, chat directly, save favourites, and post what you need.</p>
        </div>
        <p className="text-sm text-slate-400">© NAAMPATA</p>
        <div className="pointer-events-none absolute -right-24 -bottom-24 h-80 w-80 rounded-full border-[40px] border-brand-500/20" aria-hidden />
      </aside>
      <main id="main" className="flex flex-1 flex-col bg-surface">
        <div className="flex items-center justify-between px-6 py-5 lg:hidden">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center px-6 py-10">
          <div className="w-full max-w-md">{children}</div>
        </div>
        <p className="px-6 pb-6 text-center text-caption">
          <Link href="/terms" className="hover:underline">Terms</Link> · <Link href="/privacy" className="hover:underline">Privacy</Link> · <Link href="/contact" className="hover:underline">Help</Link>
        </p>
      </main>
    </div>
  );
}
