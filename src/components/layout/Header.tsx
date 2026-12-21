"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Lock, LogOut, Menu, X } from "lucide-react";
import { ADMIN_NAV_ITEM, ALL_NAV, getMobileSecondaryNav } from "@/lib/nav-items";
import type { AppRole } from "@/lib/access";
import type { Feature } from "@/lib/billing/plans";
import { useLogout } from "@/lib/use-logout";
import { BrandMark } from "@/components/brand/BrandMark";
import { ThemeIconButton } from "@/components/theme/ThemeToggle";

function getTitle(pathname: string): string {
  const all = [...ALL_NAV, ADMIN_NAV_ITEM].sort((a, b) => b.href.length - a.href.length);
  const match = all.find((item) => item.href === "/" ? pathname === "/" : pathname.startsWith(item.href));
  return match?.label ?? "Cobrei";
}

export function Header({ role, lockedFeatures = [], showAdmin = false }: { role: AppRole; lockedFeatures?: Feature[]; showAdmin?: boolean }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const secondaryItems = showAdmin ? [...getMobileSecondaryNav(role), ADMIN_NAV_ITEM] : getMobileSecondaryNav(role);
  const logout = useLogout();

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  return (
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/95 px-4 py-3 dark:border-white/[.06] dark:!bg-[#050816]/95 md:hidden">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <BrandMark size={36} className="shadow-sm" />
            <div className="min-w-0">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-slate-400">Cobrei</p>
              <h1 className="truncate text-[16px] font-bold tracking-tight text-slate-900">{getTitle(pathname)}</h1>
            </div>
          </div>

          <div className="flex flex-none items-center gap-2">
          <ThemeIconButton />
          {secondaryItems.length > 0 ? (
            <button
              type="button"
              onClick={() => setOpen((value) => !value)}
              className="flex h-10 w-10 flex-none items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 shadow-sm"
              aria-label={open ? "Fechar menu" : "Abrir menu"}
              aria-expanded={open}
            >
              {open ? <X size={20} /> : <Menu size={20} />}
            </button>
          ) : (
            <button
              type="button"
              onClick={logout}
              className="flex h-10 flex-none items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-600 shadow-sm"
              aria-label="Sair da conta"
            >
              <LogOut size={16} /> Sair
            </button>
          )}
          </div>
        </div>
      </header>

      {open && secondaryItems.length > 0 && (
        <div className="fixed inset-0 z-50 md:hidden">
          <button
            type="button"
            className="absolute inset-0 bg-slate-950/35 backdrop-blur-[2px]"
            aria-label="Fechar menu"
            onClick={() => setOpen(false)}
          />
          <div className="absolute inset-x-3 top-[72px] overflow-hidden rounded-3xl border border-slate-200 bg-white p-3 shadow-2xl dark:!bg-[#0b1024]/95 dark:backdrop-blur-2xl">
            <div className="mb-2 flex items-center justify-between px-2 py-1">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.12em] text-slate-400">Menu</p>
                <p className="text-sm font-bold text-slate-900">Gestão do negócio</p>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-600"
                aria-label="Fechar menu"
              >
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex min-h-[72px] items-center gap-3 rounded-2xl border px-3 py-3 transition ${
                      active
                        ? "border-brand-200 bg-brand-50 text-brand-700"
                        : "border-slate-200 bg-white text-slate-700"
                    }`}
                  >
                    <span className={`flex h-9 w-9 flex-none items-center justify-center rounded-xl ${active ? "bg-white" : "bg-slate-50"}`}>
                      <Icon size={18} />
                    </span>
                    <span className="min-w-0 flex-1 text-[12px] font-bold leading-tight">{item.label}</span>
                    {item.feature && lockedFeatures.includes(item.feature) && <Lock size={13} className="flex-none text-slate-400" />}
                  </Link>
                );
              })}
            </div>

            <button
              type="button"
              onClick={logout}
              className="mt-2 flex w-full items-center justify-center gap-2 rounded-2xl border border-slate-200 px-3 py-3 text-[13px] font-bold text-slate-600"
            >
              <LogOut size={17} /> Sair da conta
            </button>
          </div>
        </div>
      )}
    </>
  );
}
