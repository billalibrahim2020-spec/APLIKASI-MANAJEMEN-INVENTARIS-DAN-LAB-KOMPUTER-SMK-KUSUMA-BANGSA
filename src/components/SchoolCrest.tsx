interface SchoolCrestProps {
  className?: string;
}

export function SchoolCrest({ className = 'w-12 h-12' }: SchoolCrestProps) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-label="Logo SMK Kusuma Bangsa"
    >
      <path
        d="M32 4L56 12V30C56 44.5 45.6 55.8 32 60C18.4 55.8 8 44.5 8 30V12L32 4Z"
        fill="#1E3A8A"
        stroke="#0F172A"
        strokeWidth="2.5"
      />
      <path
        d="M32 9L50 15.2V29.6C50 41.2 42 50.3 32 54C22 50.3 14 41.2 14 29.6V15.2L32 9Z"
        fill="#FFFFFF"
      />
      <rect x="20" y="20" width="24" height="16" rx="2.5" fill="#1E3A8A" />
      <rect x="22.5" y="22.5" width="19" height="11" rx="1" fill="#DBEAFE" />
      <path d="M27 36H37L39 40H25L27 36Z" fill="#0F172A" />
      <path d="M22 44H42" stroke="#1E3A8A" strokeWidth="2.5" strokeLinecap="round" />
      <circle cx="32" cy="14.5" r="2" fill="#D97706" />
    </svg>
  );
}
