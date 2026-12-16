'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { useWallet } from '@/context/WalletContext';
import { WalletButton } from '@/components/layout/WalletButton';
import { MobileNav } from '@/components/layout/MobileNav';
import { NAV_LINKS, isActivePath } from '@/components/layout/navLinks';
import { APP_NAME } from '@/lib/config';
import { cn } from '@/lib/cn';

export function Navbar() {
  const pathname = usePathname();
  const { isAdmin, isDefaultAdmin } = useWallet();
  const links = NAV_LINKS.filter((link) => !link.adminOnly || isAdmin || isDefaultAdmin);

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-8">
          <Link
            href="/"
            className="flex items-center gap-2 rounded-md text-slate-900 focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-600 text-white">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </span>
            <span className="text-base font-semibold tracking-tight">{APP_NAME}</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-1 md:flex">
            {links.map((link) => {
              const active = isActivePath(pathname, link.href);

              return (
                <Link
                  key={link.href}
                  href={link.href}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'rounded-lg px-3 py-2 text-sm font-medium transition-colors focus-visible:ring-2 focus-visible:ring-indigo-600 focus-visible:outline-none',
                    active
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
                  )}
                >
                  {link.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          <WalletButton className="hidden sm:inline-flex" />
          <MobileNav links={links} />
        </div>
      </div>
    </header>
  );
}
