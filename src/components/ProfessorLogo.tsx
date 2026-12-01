import React from 'react';
import { APP_VERSION, INSTITUTION_NAME } from '../data/cybersecurityCourse';

interface ProfessorLogoProps {
  compact?: boolean;
}

export const ProfessorLogo: React.FC<ProfessorLogoProps> = ({ compact = false }) => {
  return (
    <div className="flex items-center gap-3">
      <svg
        viewBox="0 0 64 64"
        fill="none"
        className={compact ? 'h-9 w-9 shrink-0' : 'h-11 w-11 shrink-0'}
        aria-hidden="true"
      >
        <rect width="64" height="64" rx="14" fill="#1D2125" />
        <path
          d="M32 9L52 17V32C52 44.2 43.4 54 32 57.5C20.6 54 12 44.2 12 32V17L32 9Z"
          fill="#0F6CBF"
          stroke="#F98012"
          strokeWidth="2.4"
        />
        <path d="M32 18L44 23.5L32 29L20 23.5L32 18Z" fill="#F98012" />
        <text
          x="32"
          y="44"
          textAnchor="middle"
          fill="#FFFFFF"
          fontSize="12"
          fontWeight="700"
          fontFamily="Plus Jakarta Sans, sans-serif"
          letterSpacing="0.8"
        >
          ESD
        </text>
      </svg>
      <div className="min-w-0">
        <p className="truncate font-display text-xs font-bold text-[#1D2125] sm:text-sm">
          Prof. Eduardo Sanamé Durán
        </p>
        <p className="truncate text-[11px] text-[#6A737B]">
          {INSTITUTION_NAME} · Aula Virtual {APP_VERSION}
        </p>
      </div>
    </div>
  );
};
