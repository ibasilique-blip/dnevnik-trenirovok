import type { ReactNode, SVGProps } from "react";

type Props = SVGProps<SVGSVGElement>;

function Svg({ children, ...props }: Props & { children: ReactNode }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      {children}
    </svg>
  );
}

export const IconBack = (p: Props) => (
  <Svg {...p}>
    <path d="M15 5 L8 12 L15 19" />
  </Svg>
);
export const IconChevron = (p: Props) => (
  <Svg {...p}>
    <path d="M9 6 L15 12 L9 18" />
  </Svg>
);
export const IconCheck = (p: Props) => (
  <Svg {...p}>
    <path d="M5 12.5 L9.5 17 L19 7.5" />
  </Svg>
);
export const IconUp = (p: Props) => (
  <Svg {...p}>
    <path d="M12 18 V6" />
    <path d="M7 11 L12 6 L17 11" />
  </Svg>
);
export const IconPlus = (p: Props) => (
  <Svg {...p}>
    <path d="M12 5 V19" />
    <path d="M5 12 H19" />
  </Svg>
);
export const IconHome = (p: Props) => (
  <Svg {...p}>
    <path d="M4 11 L12 4 L20 11" />
    <path d="M6 10.5 V20 H18 V10.5" />
  </Svg>
);
export const IconChart = (p: Props) => (
  <Svg {...p}>
    <path d="M4 19 H20" />
    <path d="M6 16 L10 11 L14 14 L18 7" />
  </Svg>
);
export const IconMore = (p: Props) => (
  <Svg {...p}>
    <circle cx="6" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="12" cy="12" r="1" fill="currentColor" stroke="none" />
    <circle cx="18" cy="12" r="1" fill="currentColor" stroke="none" />
  </Svg>
);
export const IconClose = (p: Props) => (
  <Svg {...p}>
    <path d="M7 7 L17 17" />
    <path d="M17 7 L7 17" />
  </Svg>
);

export function IconCatalog(props: Props) {
  return <Svg {...props}><path d="M4 4v16M9 4v16M14 5l5 14M3 20h7M17 20l4-1" /></Svg>;
}
