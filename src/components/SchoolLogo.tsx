import React from 'react';

interface SchoolLogoProps {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'blue' | 'white';
}

export function SchoolLogo({ size = 'md', variant = 'blue' }: SchoolLogoProps) {
  const dimensions =
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-14 h-14' : 'w-10 h-10';

  const shieldFill = variant === 'white' ? '#FFFFFF' : '#1D4ED8';
  const innerStroke = variant === 'white' ? '#1E3A8A' : '#FFFFFF';
  const accentFill = variant === 'white' ? '#DBEAFE' : '#93C5FD';

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`${dimensions} shrink-0`}
      aria-hidden="true"
    >
      {/* Academic Shield Crest */}
      <path
        d="M32 4L10 12V30C10 44.5 19.6 55.2 32 60C44.4 55.2 54 44.5 54 30V12L32 4Z"
        fill={shieldFill}
      />
      <path
        d="M32 9L14.5 15.4V30C14.5 41.6 22 50.3 32 54.4C42 50.3 49.5 41.6 49.5 30V15.4L32 9Z"
        stroke={innerStroke}
        strokeWidth="1.75"
        strokeOpacity="0.45"
      />
      {/* Open Book */}
      <path
        d="M20 26.5C24.5 25.5 28.5 26.5 32 29C35.5 26.5 39.5 25.5 44 26.5V41.5C39.5 40.5 35.5 41.5 32 44C28.5 41.5 24.5 40.5 20 41.5V26.5Z"
        fill={innerStroke}
        fillOpacity="0.16"
        stroke={innerStroke}
        strokeWidth="2.2"
        strokeLinejoin="round"
      />
      <path
        d="M32 29V44"
        stroke={innerStroke}
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      {/* Rising Flame / Knowledge Torch */}
      <path
        d="M32 14.5C34.2 17 35.2 19.2 34.4 21.2C33.8 22.6 32.9 23.4 32 24C31.1 23.4 30.2 22.6 29.6 21.2C28.8 19.2 29.8 17 32 14.5Z"
        fill={accentFill}
        stroke={innerStroke}
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  );
}
