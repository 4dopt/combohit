import type { SVGProps } from "react";

export function PaperBoatIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {/* Origami paper boat hull */}
      <path d="M2 11.5 7 19h10l5-7.5-10 2.7Z" />
      {/* Center folded paper sail peak */}
      <path d="M8 13.1 12 5l4 8.1" />
      {/* Center origami vertical & hull pocket crease */}
      <path d="M12 5v9.2L7 19" />
    </svg>
  );
}
