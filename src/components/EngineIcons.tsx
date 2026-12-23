import type { SVGProps } from "react";

export function GoogleIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

export function BaiduIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" {...props}>
      {/* Four toes */}
      <ellipse
        cx="5.2"
        cy="10.4"
        rx="2.1"
        ry="2.9"
        transform="rotate(-14 5.2 10.4)"
        fill="#306CFF"
      />
      <ellipse
        cx="9.5"
        cy="6.3"
        rx="2.1"
        ry="3.0"
        transform="rotate(-6 9.5 6.3)"
        fill="#306CFF"
      />
      <ellipse
        cx="14.6"
        cy="6.3"
        rx="2.1"
        ry="3.0"
        transform="rotate(6 14.6 6.3)"
        fill="#306CFF"
      />
      <ellipse
        cx="18.8"
        cy="10.5"
        rx="2.1"
        ry="2.9"
        transform="rotate(14 18.8 10.5)"
        fill="#306CFF"
      />
      {/* Main paw pad */}
      <path
        fill="#306CFF"
        d="M12 10.6c-3.15 0-5.8 2.4-6.35 5.15-.45 2.25 1.15 4.25 3.4 4.25 1.15 0 2.05-.35 2.95-.35s1.8.35 2.95.35c2.25 0 3.85-2 3.4-4.25-.55-2.75-3.2-5.15-6.35-5.15z"
      />
      {/* Minimal inner notch accent */}
      <circle cx="10.2" cy="15.8" r="1.05" fill="#FFFFFF" />
      <circle cx="13.8" cy="15.8" r="1.05" fill="#FFFFFF" />
    </svg>
  );
}

export function GitHubIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...props}>
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 1.5C6.2 1.5 1.5 6.2 1.5 12c0 4.64 3.01 8.58 7.18 9.97.53.1.72-.23.72-.51 0-.25-.01-.91-.01-1.79-2.92.63-3.54-1.41-3.54-1.41-.48-1.21-1.17-1.54-1.17-1.54-.95-.65.07-.64.07-.64 1.06.07 1.61 1.08 1.61 1.08.94 1.61 2.46 1.14 3.06.87.1-.68.37-1.14.67-1.41-2.33-.26-4.78-1.17-4.78-5.19 0-1.15.41-2.08 1.08-2.82-.11-.26-.47-1.33.1-2.78 0 0 .88-.28 2.89 1.08a10.05 10.05 0 0 1 5.26 0c2.01-1.36 2.89-1.08 2.89-1.08.57 1.45.21 2.52.1 2.78.67.74 1.08 1.67 1.08 2.82 0 4.03-2.46 4.92-4.8 5.18.38.33.71.97.71 1.95 0 1.41-.01 2.55-.01 2.89 0 .28.19.61.73.51A10.51 10.51 0 0 0 22.5 12c0-5.8-4.7-10.5-10.5-10.5Z"
      />
    </svg>
  );
}
