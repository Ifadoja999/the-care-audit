'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Menu, X } from 'lucide-react';

const NAV_LINKS = [
  { label: 'Search Directory', href: '/search' },
  { label: 'State Data', href: '/#browse-by-state' },
  { label: 'How It Works', href: '/#how-it-works' },
  { label: 'About', href: '/about' },
  { label: 'Resources', href: '/resources' },
];

export default function HomeNav() {
  const [open, setOpen] = useState(false);

  // Close the mobile menu with Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <nav
      aria-label="Main"
      className="relative z-20 border-b"
      style={{ borderColor: 'rgba(173, 198, 255, 0.12)' }}
    >
      <div className="mx-auto flex max-w-7xl items-center justify-between px-6 py-4">
        <Link
          href="/"
          className="flex items-center gap-3 transition-opacity duration-200 hover:opacity-85"
        >
          <Image
            src="/images/logo-shield.png"
            alt="The Care Audit logo"
            width={44}
            height={48}
            className="h-11 w-auto"
            priority
          />
          <span
            className="text-2xl font-bold tracking-tight text-slate-50"
            style={{ fontFamily: 'var(--font-heading)' }}
          >
            The Care Audit
          </span>
        </Link>

        {/* Desktop links */}
        <ul className="hidden items-center gap-8 lg:flex">
          {NAV_LINKS.map(link => (
            <li key={link.href}>
              <Link
                href={link.href}
                className="rounded text-[15px] font-medium transition-colors duration-200 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffb95f]/60"
                style={{ color: '#c6c6cd' }}
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>

        {/* Mobile toggle */}
        <button
          type="button"
          onClick={() => setOpen(o => !o)}
          aria-expanded={open}
          aria-controls="home-nav-mobile"
          aria-label={open ? 'Close menu' : 'Open menu'}
          className="rounded-md p-2 text-slate-100 transition-colors hover:bg-white/10 lg:hidden"
        >
          {open ? <X className="h-6 w-6" aria-hidden="true" /> : <Menu className="h-6 w-6" aria-hidden="true" />}
        </button>
      </div>

      {/* Mobile menu */}
      {open && (
        <ul
          id="home-nav-mobile"
          className="mx-6 mb-4 space-y-1 rounded-xl p-3 lg:hidden"
          style={{ backgroundColor: '#131b2e' }}
        >
          {NAV_LINKS.map(link => (
            <li key={link.href}>
              <Link
                href={link.href}
                onClick={() => setOpen(false)}
                className="block rounded-lg px-3 py-2.5 text-base font-medium text-slate-100 transition-colors hover:bg-white/5"
              >
                {link.label}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </nav>
  );
}
