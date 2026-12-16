import type { SVGProps } from 'react';

const paths = {
  logo: 'M4 5h12l4 4v10H4z M8 10h8 M8 14h8 M8 18h5',
  overview: 'M3 3h8v8H3z M13 3h8v5h-8z M13 10h8v11h-8z M3 13h8v8H3z',
  schools: 'M3 10l9-7 9 7 M5 9v12h14V9 M9 21v-7h6v7 M9 10h.01 M15 10h.01',
  people:
    'M16 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2 M10 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8 M20 21v-2a4 4 0 0 0-3-3.9 M16 3.2a4 4 0 0 1 0 7.6',
  invoice: 'M6 3h9l4 4v14H6z M14 3v5h5 M9 12h7 M9 16h7',
  wallet:
    'M3 6h16a2 2 0 0 1 2 2v11H5a2 2 0 0 1-2-2z M3 8V5a2 2 0 0 1 2-2h12 M16 13h5 M16 13h.01',
  reconcile: 'M4 7h15l-3-3 M20 17H5l3 3 M19 7l-3 3 M5 17l3-3',
  audit: 'M5 3h14v18H5z M8 8h8 M8 12h8 M8 16h5',
  plus: 'M12 5v14 M5 12h14',
  arrow: 'M5 12h14 M13 6l6 6-6 6',
  back: 'M19 12H5 M11 6l-6 6 6 6',
  chevron: 'M9 18l6-6-6-6',
  logout: 'M10 17l5-5-5-5 M15 12H3 M13 3h7v18h-7',
  check: 'M4 12l5 5L20 6',
  menu: 'M3 6h18 M3 12h18 M3 18h18',
  close: 'M6 6l12 12 M18 6L6 18',
  chart: 'M4 20V4 M4 20h17 M8 16v-5 M13 16V7 M18 16v-8',
  clock: 'M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20 M12 6v6l4 2',
  shield: 'M12 22s8-4 8-11V5l-8-3-8 3v6c0 7 8 11 8 11 M8 12l3 3 5-6',
  download: 'M12 3v12 M7 10l5 5 5-5 M4 17v4h16v-4',
} as const;
export type IconName = keyof typeof paths;
export function Icon({
  name,
  ...props
}: SVGProps<SVGSVGElement> & { name: IconName }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      <path d={paths[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <div className="brand">
      <span className="brand-symbol">
        <Icon name="logo" />
      </span>
      <span>FeeDesk</span>
    </div>
  );
}
