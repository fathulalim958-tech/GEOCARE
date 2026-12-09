import React from "react";

interface GeocareLogoProps {
  className?: string;
}

// Original geometric vector mark representing volcanic contour + seismic pulse (non-governmental, distinct from PVMBG/ESDM emblems).
export function GeocareLogo({ className = "h-8 w-8" }: GeocareLogoProps) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="8"
        fill="#0E1525"
        stroke="#34D399"
        strokeWidth="2"
      />
      <circle
        cx="20"
        cy="20"
        r="12"
        stroke="#556E9B"
        strokeWidth="1.25"
        strokeDasharray="3 3"
      />
      <path
        d="M9 28L16.8 13.5L20 18.2L23.2 12L31 28H9Z"
        fill="#162033"
        stroke="#F1F5F9"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M6 23.5H12.5L15 19.5L18.2 26.5L21.4 17.5L24.2 23.5H34"
        stroke="#34D399"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="23.2" cy="9.5" r="2" fill="#FB923C" />
    </svg>
  );
}
