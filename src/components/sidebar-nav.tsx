"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { SignOutButton } from "@/components/auth/sign-out-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { Avatar } from "@/components/avatar";
import { MobileAccountMenu } from "@/components/mobile-account-menu";
import { useT } from "@/components/language-provider";
import { QuickAddMenu } from "@/components/quick-add-menu";
import { useModulesOff } from "@/components/modules/modules-provider";
import { MobileMoreMenu } from "@/components/mobile-more-menu";
import {
  HomeIcon,
  SparkleIcon,
  ActivityIcon,
  UtensilsIcon,
  SmileIcon,
  UserCircleIcon,
} from "@/components/ui/nav-icons";

function ChartIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
}

function MoonIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" /></svg>;
}

function WalletIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M3 7a2 2 0 0 1 2-2h12v4" /><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M16 13.5h2" /></svg>;
}

function NoteIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="M13.5 6.5l4 4" /></svg>;
}

function ModulesIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><rect x="3" y="3" width="7" height="7" rx="1.5" /><rect x="14" y="3" width="7" height="7" rx="1.5" /><rect x="3" y="14" width="7" height="7" rx="1.5" /><path d="M17.5 14v7M14 17.5h7" /></svg>;
}

function JournalIcon({ className }: { className?: string }) {
  return <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="M5 4h11a3 3 0 0 1 3 3v13H8a3 3 0 0 1-3-3z" /><path d="M14.5 8.5a3 3 0 1 0 1 4.3 2.4 2.4 0 0 1-1-4.3z" /></svg>;
}

export function SidebarNav({ displayName, avatarUrl, budgetEnabled = false, notesEnabled = false, eveningEnabled = false }: { displayName: string; avatarUrl: string | null; budgetEnabled?: boolean; notesEnabled?: boolean; eveningEnabled?: boolean }) {
  const pathname = usePathname();
  const t = useT();
  const off = useModulesOff();

  const links = [
    { href: "/dashboard", label: t("nav.overview"), shortLabel: t("nav.overviewShort"), Icon: HomeIcon },
    { href: "/habits", label: t("nav.habits"), shortLabel: t("nav.habitsShort"), Icon: SparkleIcon },
    { href: "/sport", label: t("nav.sport"), shortLabel: t("nav.sportShort"), Icon: ActivityIcon },
    { href: "/nutrition", label: t("nav.nutrition"), shortLabel: t("nav.nutritionShort"), Icon: UtensilsIcon },
    { href: "/humeur", label: t("nav.mood"), shortLabel: t("nav.moodShort"), Icon: SmileIcon },
    { href: "/sommeil", label: t("sleep.title"), shortLabel: t("sleep.title"), Icon: MoonIcon },
    { href: "/bilan", label: t("review.title"), shortLabel: t("review.nav"), Icon: ChartIcon },
    ...(budgetEnabled ? [{ href: "/budget", label: t("budget.nav"), shortLabel: t("budget.nav"), Icon: WalletIcon }] : []),
    ...(notesEnabled ? [{ href: "/notes", label: t("notes.nav"), shortLabel: t("notes.nav"), Icon: NoteIcon }] : []),
    ...(eveningEnabled ? [{ href: "/journal", label: t("evening.nav"), shortLabel: t("evening.nav"), Icon: JournalIcon }] : []),
    { href: "/profil", label: t("nav.profile"), shortLabel: t("nav.profile"), Icon: UserCircleIcon },
  ].filter((link) => !off.some((module) => link.href === `/${module}`));
  const primaryLinks = links.filter((link) => link.href !== "/profil");
  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  // Four places on the mobile bar around the "+": three tabs, then "More" for every other module.
  const TABS = ["/dashboard", "/habits", "/sport"];
  const mobileLinks = TABS.map((href) => primaryLinks.find((link) => link.href === href)!).filter(Boolean);
  const MODULE_COLORS: Record<string, string> = { "/nutrition": "var(--nutrition)", "/humeur": "var(--mood)", "/sommeil": "#818cf8", "/bilan": "var(--accent)", "/budget": "#10b981", "/notes": "var(--nt-accent)", "/journal": "var(--ev-accent)" };
  const moreLinks = primaryLinks.filter((link) => !TABS.includes(link.href)).map(({ href, label, shortLabel, Icon }) => ({ href, label, shortLabel, Icon, color: MODULE_COLORS[href] ?? "var(--accent)" }));
  // Every optional module off: "More" leads to where they are turned on, rather than opening empty.
  if (!moreLinks.length) moreLinks.push({ href: "/profil/modules", label: t("budget.modules.link"), shortLabel: t("budget.modules.link"), Icon: ModulesIcon, color: "var(--accent)" });
  const tab = ({ href, label, shortLabel, Icon }: (typeof links)[number]) => {
        const active = isActive(href);
        return (
          <Link
            key={href}
            href={href}
            // The main pages load in full ahead of the tap; a save clears this cache.
            prefetch
            aria-label={label}
            aria-current={active ? "page" : undefined}
            className={`relative flex min-w-0 min-h-[58px] flex-col items-center justify-center gap-1 rounded-xl px-0.5 transition-colors duration-150 focus-visible:z-10 ${
              active ? "text-accent" : "text-foreground-muted hover:text-foreground"
            }`}
          >
            <span aria-hidden className={`absolute inset-x-4 top-0 h-[3px] rounded-b-full transition-colors ${active ? "bg-accent" : "bg-transparent"}`} />
            <span aria-hidden>
              <Icon className="relative h-5 w-5" />
            </span>
            <span
              aria-hidden
              className="relative max-w-full truncate text-[10px] font-medium leading-tight"
            >
              {shortLabel}
            </span>
          </Link>
        );
      };

  return (
    <>
      {/* Mobile top bar */}
      <div className="mobile-topbar sticky top-0 z-30 flex items-center justify-center border-b border-border bg-surface px-4 md:hidden">
        <MobileAccountMenu displayName={displayName} avatarUrl={avatarUrl} />
        <Link href="/dashboard" className="text-lg font-semibold tracking-tight">
          track<span className="text-accent">.perso</span>
        </Link>
        <ThemeToggle className="absolute end-2 h-11 w-11" />
      </div>

      {/* Mobile bottom tab bar */}
      <nav
        aria-label={t("nav.primaryNavigation")}
        className="mobile-bottom-nav md:hidden"
      >
        {mobileLinks.slice(0, 2).map(tab)}
        <QuickAddMenu budgetEnabled={budgetEnabled} notesEnabled={notesEnabled} />
        {mobileLinks.slice(2).map(tab)}
        <MobileMoreMenu links={moreLinks} isActive={isActive} />
      </nav>

      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-e border-border bg-surface px-4 py-6 md:flex">
        <Link href="/dashboard" className="px-2 text-lg font-semibold tracking-tight">
          track<span className="text-accent">.perso</span>
        </Link>

        <nav aria-label={t("nav.primaryNavigation")} className="mt-8 flex flex-1 flex-col gap-1">
          {links.map(({ href, label, Icon }) => {
            const active = isActive(href);
            return (
              <Link
                key={href}
                href={href}
                prefetch
                aria-current={active ? "page" : undefined}
                className={`flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-accent-soft text-accent"
                    : "text-foreground-muted hover:bg-surface-muted hover:text-foreground"
                }`}
              >
                <Icon className="h-4.5 w-4.5" />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="mt-auto space-y-3 border-t border-border pt-4">
          <div className="flex items-center justify-between gap-2">
            <Link href="/profil" className="flex min-w-0 items-center gap-2 rounded-lg px-1 py-1 transition hover:bg-surface-muted">
              <Avatar name={displayName} url={avatarUrl} size="sm" />
              <p className="truncate text-sm text-foreground-muted">
                <span className="font-medium text-foreground">{displayName}</span>
              </p>
            </Link>
            <ThemeToggle />
          </div>
          <SignOutButton className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-foreground-muted transition hover:bg-surface-muted hover:text-foreground">
            {t("nav.signOut")}
          </SignOutButton>
        </div>
      </aside>
    </>
  );
}
