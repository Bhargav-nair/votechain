export interface NavLink {
  href: string;
  label: string;
  adminOnly?: boolean;
}

export const NAV_LINKS: NavLink[] = [
  { href: '/', label: 'Elections' },
  { href: '/results', label: 'Results' },
  { href: '/audit', label: 'Audit' },
  { href: '/admin', label: 'Admin', adminOnly: true },
  { href: '/about', label: 'About' },
];

export function isActivePath(pathname: string, href: string): boolean {
  if (href === '/') return pathname === '/' || pathname.startsWith('/elections');
  return pathname === href || pathname.startsWith(`${href}/`);
}
