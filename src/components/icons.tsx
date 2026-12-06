// 轻量内联 SVG 图标（无第三方图标依赖）
import type { JSX } from 'solid-js';

type P = { size?: number; class?: string };

function svg(path: string | JSX.Element, vb = '0 0 24 24') {
  return (props: P = {}) => (
    <svg
      width={props.size ?? 18}
      height={props.size ?? 18}
      viewBox={vb}
      fill="none"
      stroke="currentColor"
      stroke-width={1.8}
      stroke-linecap="round"
      stroke-linejoin="round"
      class={props.class}
      aria-hidden="true"
    >
      {typeof path === 'string' ? <path d={path} /> : path}
    </svg>
  );
}

export const IconUpload = svg('M12 16V4m0 0L7 9m5-5l5 5M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2');
export const IconReset = svg('M3 12a9 9 0 109-9 9 9 0 00-6.7 3M3 3v6h6');
export const IconScan = svg('M4 9V5a1 1 0 011-1h4M15 4h4a1 1 0 011 1v4M20 15v4a1 1 0 01-1 1h-4M9 20H5a1 1 0 01-1-1v-4M4 12h16');
export const IconHand = svg('M8 13V5.5a1.5 1.5 0 013 0V11m0-1.5v-4a1.5 1.5 0 013 0V11m0-1v-2.5a1.5 1.5 0 013 0V13m0-1a1.5 1.5 0 013 0v3a6 6 0 01-6 6h-1.2a6 6 0 01-4.7-2.3L3.6 15a1.6 1.6 0 012.4-2.1L8 15');
export const IconCursor = svg('M5 3l6.5 16 2.2-6.3L20 10.5 5 3z');
export const IconLine = svg('M4 18C8 6 16 6 20 18');
export const IconDashLine = svg(<><path d="M4 18C8 6 16 6 20 18" stroke-dasharray="3 3" /><circle cx="4" cy="18" r="1.6" fill="currentColor" /><circle cx="20" cy="18" r="1.6" fill="currentColor" /></>);
export const IconHouse = svg(<><path d="M3 11l9-7 9 7" /><path d="M5 10v10h14V10" /><path d="M10 20v-6h4v6" /></>);
export const IconTree = svg(<><path d="M12 3l5 7h-3l4 6H6l4-6H7l5-7z" /><path d="M12 16v5" /></>);
export const IconCircle = svg(<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /></>);
export const IconZoomIn = svg(<><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M11 8v6M8 11h6" /></>);
export const IconZoomOut = svg(<><circle cx="11" cy="11" r="7" /><path d="M21 21l-4.3-4.3M8 11h6" /></>);
export const IconFit = svg('M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5');
export const IconEye = svg(<><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z" /><circle cx="12" cy="12" r="3" /></>);
export const IconEyeOff = svg(<><path d="M3 3l18 18M10.6 5.1A9.7 9.7 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-3.2 4.2M6.2 6.2A16.6 16.6 0 002 12s3.5 7 10 7a9.6 9.6 0 004.6-1.1" /></>);
export const IconSave = svg('M5 3h11l3 3v15H5V3z M8 3v5h7V3 M8 21v-7h8v7');
export const IconExport = svg('M12 3v12m0 0l-4-4m4 4l4-4M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2');
export const IconTrash = svg('M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6');
export const IconCheck = svg('M4 12.5l5 5L20 6.5');
export const IconAlert = svg(<><path d="M12 3l9.5 17H2.5L12 3z" /><path d="M12 10v4M12 17.5v.5" /></>);
export const IconClose = svg('M6 6l12 12M18 6L6 18');
export const IconChevron = svg('M9 6l6 6-6 6');
export const IconMap = svg(<><path d="M9 4L3 6v14l6-2 6 2 6-2V4l-6 2-6-2z" /><path d="M9 4v14M15 6v14" /></>);
export const IconRecord = svg(<><path d="M6 3h9l4 4v14H6z" /><path d="M14 3v5h5M9 13h6M9 17h6" /></>);
export const IconFolder = svg('M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2V6z');
export const IconTarget = svg(<><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3.5" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></>);
export const IconSnap = svg(<><path d="M12 3v6M12 15v6M3 12h6M15 12h6" /><circle cx="12" cy="12" r="3" /></>);
export const IconLayers = svg(<><path d="M12 3l9 5-9 5-9-5 9-5z" /><path d="M3 13l9 5 9-5" /></>);
export const IconImage = svg(<><rect x="3" y="4" width="18" height="16" rx="2" /><circle cx="9" cy="10" r="2" /><path d="M4 18l5-5 4 4 3-3 4 4" /></>);
export const IconInfo = svg(<><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 7.5v.5" /></>);
