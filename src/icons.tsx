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

export function Mark() {
  return <svg width="36" height="30" viewBox="0 0 36 30" fill="currentColor" aria-hidden="true">
    <g transform="rotate(24 18 15)">{[8,18,28].map(x => <ellipse key={x} cx={x} cy="15" rx="5.8" ry="13.5" stroke="var(--bg)" strokeWidth="2.4" />)}</g>
  </svg>;
}
export const IconLift = (p:Props) => <Svg {...p}><path d="M2 10v4m3-8v12m3-9v6m8-6v6m3-9v12m3-8v4M8 12h8"/></Svg>;
export const IconTune = (p:Props) => <Svg {...p}><path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/></Svg>;
export const IconPlot = (p:Props) => <Svg {...p}><path d="M4 20v-6m5 6V8m6 12V4m5 16v-9" strokeWidth="2.5"/></Svg>;
export const IconBook = (p:Props) => <Svg {...p}><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></Svg>;
export const IconHistory = (p:Props) => <Svg {...p}><path d="M3 10a9 9 0 1 1 .9 6M3 5v5h5M12 7.5V12l3.5 2"/></Svg>;
export const IconEdit = (p:Props) => <Svg {...p}><path d="m4 16 12-12a2.7 2.7 0 0 1 4 4L8 20l-5 1zM14 6l4 4"/></Svg>;
export const IconTime = (p:Props) => <Svg {...p}><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3.5 2"/></Svg>;
export const IconPlay = (p:Props) => <Svg {...p}><path d="M6 4.8Q6 3 7.6 4L20 11q1.7 1 0 2L7.6 20Q6 21 6 19.2z" fill="currentColor" stroke="none"/></Svg>;
export const IconList = (p:Props) => <Svg {...p}><path d="M8 5h13M8 12h13M8 19h13M3 5h.2M3 12h.2M3 19h.2"/></Svg>;
