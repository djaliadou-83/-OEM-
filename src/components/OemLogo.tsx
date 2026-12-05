import { useApp } from '../contexts/AppContext';
import { sanitizeSafeImageSrc } from '../lib/utils';

interface OemLogoProps {
  variant?: 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
}

export function OemLogo({ variant = 'light', size = 'md' }: OemLogoProps) {
  const { branding } = useApp();
  const rawSrc = variant === 'dark' ? branding.logoDark || branding.logoLight : branding.logoLight;
  const src = sanitizeSafeImageSrc(rawSrc);

  const imgSizeClass =
    size === 'sm' ? 'h-8 w-8' : size === 'lg' ? 'h-12 w-12' : 'h-9 w-9';

  if (src) {
    return (
      <img
        src={src}
        alt={branding.platformName || 'Logo OEM'}
        referrerPolicy="no-referrer"
        className={`${imgSizeClass} object-contain shrink-0 rounded-md`}
      />
    );
  }

  // Emplacement neutre prévu pour le logo officiel OEM tant qu'aucun fichier n'est importé
  return (
    <div
      aria-label="Emplacement du logo OEM"
      className={`shrink-0 rounded-md border border-dashed px-2.5 py-1.5 flex items-center justify-center font-mono text-[11px] font-semibold tracking-wider select-none ${
        variant === 'dark'
          ? 'border-white/30 bg-white/10 text-white/80'
          : 'border-[var(--oem-purple-primary)]/40 bg-[var(--oem-purple-soft)] text-[var(--oem-purple-primary)]'
      }`}
    >
      LOGO OEM
    </div>
  );
}
