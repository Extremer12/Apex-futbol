import React from 'react';

export interface HierarchyVisualTier {
    id: 'bronze' | 'silver' | 'gold' | 'platinum';
    label: string;
    ringFrom: string;
    ringTo: string;
    borderClass: string;
    badgeBgClass: string;
    badgeTextClass: string;
    glowColor: string;
}

export function getHierarchyVisualTier(level: number): HierarchyVisualTier {
    if (level >= 60) {
        return {
            id: 'platinum',
            label: 'Dinastía',
            ringFrom: '#38BDF8',
            ringTo: '#FDE047',
            borderClass: 'border-sky-300/60',
            badgeBgClass: 'bg-gradient-to-r from-sky-400 to-amber-300',
            badgeTextClass: 'text-slate-950',
            glowColor: 'rgba(56,189,248,0.28)',
        };
    }
    if (level >= 35) {
        return {
            id: 'gold',
            label: 'Continental',
            ringFrom: '#F59E0B',
            ringTo: '#FEF08A',
            borderClass: 'border-amber-400/65',
            badgeBgClass: 'bg-gradient-to-r from-amber-500 to-yellow-300',
            badgeTextClass: 'text-slate-950',
            glowColor: 'rgba(245,158,11,0.28)',
        };
    }
    if (level >= 15) {
        return {
            id: 'silver',
            label: 'Nacional',
            ringFrom: '#94A3B8',
            ringTo: '#F1F5F9',
            borderClass: 'border-slate-300/55',
            badgeBgClass: 'bg-gradient-to-r from-slate-300 to-slate-100',
            badgeTextClass: 'text-slate-950',
            glowColor: 'rgba(203,213,225,0.22)',
        };
    }
    return {
        id: 'bronze',
        label: 'Institucional',
        ringFrom: '#B45309',
        ringTo: '#FBBF24',
        borderClass: 'border-amber-600/55',
        badgeBgClass: 'bg-gradient-to-r from-amber-700 to-amber-500',
        badgeTextClass: 'text-white',
        glowColor: 'rgba(217,119,6,0.22)',
    };
}

export function getInitials(name?: string): string {
    const clean = (name || 'PR').trim();
    if (!clean) return 'PR';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

interface PresidentCrestAvatarProps {
    name?: string;
    photo?: string | null;
    level?: number;
    progress?: number;
    size?: 'sm' | 'md' | 'lg' | 'xl';
    showLevelBadge?: boolean;
    className?: string;
}

const AVATAR_SIZE_MAP: Record<NonNullable<PresidentCrestAvatarProps['size']>, { box: string; text: string; badge: string }> = {
    sm: { box: 'w-11 h-11', text: 'text-xs', badge: 'text-[10px] px-1.5 py-0.5' },
    md: { box: 'w-14 h-14', text: 'text-sm', badge: 'text-[11px] px-2 py-0.5' },
    lg: { box: 'w-16 h-16', text: 'text-base', badge: 'text-xs px-2 py-0.5' },
    xl: { box: 'w-22 h-22', text: 'text-xl', badge: 'text-xs px-2.5 py-0.5' },
};

export const PresidentCrestAvatar: React.FC<PresidentCrestAvatarProps> = React.memo(({
    name,
    photo,
    level = 1,
    progress = 0,
    size = 'lg',
    showLevelBadge = false,
    className = '',
}) => {
    const tier = getHierarchyVisualTier(level);
    const dims = AVATAR_SIZE_MAP[size];
    const clampedProgress = Math.max(4, Math.min(100, progress));
    const radius = 45;
    const circumference = 2 * Math.PI * radius;
    const strokeOffset = circumference - (clampedProgress / 100) * circumference;
    const gradientId = React.useId();

    return (
        <div className={`relative inline-flex items-center justify-center shrink-0 ${dims.box} ${className}`}>
            {/* Subtle hierarchy ambient glow */}
            <div
                aria-hidden="true"
                className="absolute inset-0 rounded-full blur-md pointer-events-none"
                style={{ background: tier.glowColor }}
            />

            {/* SVG XP Progress & Hierarchy Ring */}
            <svg
                viewBox="0 0 100 100"
                className="absolute inset-0 w-full h-full -rotate-90 pointer-events-none"
                aria-hidden="true"
            >
                <defs>
                    <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
                        <stop offset="0%" stopColor={tier.ringFrom} />
                        <stop offset="100%" stopColor={tier.ringTo} />
                    </linearGradient>
                </defs>
                <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke="rgba(255,255,255,0.10)"
                    strokeWidth="5"
                />
                <circle
                    cx="50"
                    cy="50"
                    r={radius}
                    fill="none"
                    stroke={`url(#${gradientId})`}
                    strokeWidth="5"
                    strokeLinecap="round"
                    strokeDasharray={circumference}
                    strokeDashoffset={strokeOffset}
                />
            </svg>

            {/* Portrait or Institutional Monogram */}
            <div className="w-[82%] h-[82%] rounded-full overflow-hidden bg-[#0A0F1C] border border-white/15 flex items-center justify-center relative z-10 shadow-inner">
                {photo ? (
                    <img
                        src={photo}
                        alt={name || 'Presidente'}
                        className="w-full h-full object-cover"
                    />
                ) : (
                    <div className="w-full h-full relative flex items-center justify-center bg-gradient-to-br from-[#162038] via-[#0B1120] to-[#060911]">
                        <svg viewBox="0 0 40 40" className="absolute inset-0 w-full h-full opacity-25" aria-hidden="true">
                            <path
                                d="M20 3 L33 8.5 V19 C33 27.5 27.4 33.8 20 37 C12.6 33.8 7 27.5 7 19 V8.5 L20 3 Z"
                                fill="none"
                                stroke={tier.ringTo}
                                strokeWidth="1.2"
                            />
                        </svg>
                        <span className={`font-display font-black tracking-wider text-white relative z-10 ${dims.text}`}>
                            {getInitials(name)}
                        </span>
                    </div>
                )}
            </div>

            {/* Optional Level Badge */}
            {showLevelBadge && (
                <span
                    className={`absolute -bottom-1.5 left-1/2 -translate-x-1/2 z-20 rounded-full font-black uppercase tracking-wider shadow-md border border-black/30 whitespace-nowrap tabular-nums leading-none ${dims.badge} ${tier.badgeBgClass} ${tier.badgeTextClass}`}
                >
                    Nv.{level}
                </span>
            )}
        </div>
    );
});

/**
 * Custom geometric institutional SVG emblems (replaces generic Lucide/emoji icons for modes & styles).
 */
export const InstitutionalCrestIcon: React.FC<{
    variant: 'realistic' | 'sandbox' | 'balanced' | 'youth' | 'galactic' | 'pragmatic';
    className?: string;
}> = ({ variant, className = 'w-5 h-5' }) => {
    switch (variant) {
        case 'realistic':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M12 2.5L20 5.8V11.8C20 16.9 16.6 20.8 12 22.5C7.4 20.8 4 16.9 4 11.8V5.8L12 2.5Z" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M12 7V17M8.5 11.5L12 8L15.5 11.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            );
        case 'sandbox':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M7.5 12H16.5M12 7.5V16.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                </svg>
            );
        case 'balanced':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M12 3V20M6 20H18M5 8H19" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                    <path d="M5 8L3 13H7L5 8ZM19 8L17 13H21L19 8Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
                </svg>
            );
        case 'youth':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M4 19L12 4L20 19H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M8.5 19L12 12L15.5 19" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
            );
        case 'galactic':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <polygon points="12,3 14.8,8.8 21,9.6 16.5,14 17.6,20.2 12,17.2 6.4,20.2 7.5,14 3,9.6 9.2,8.8" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                </svg>
            );
        case 'pragmatic':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <rect x="4" y="13" width="4" height="7" rx="1" stroke="currentColor" strokeWidth="1.8" />
                    <rect x="10" y="9" width="4" height="11" rx="1" stroke="currentColor" strokeWidth="1.8" />
                    <rect x="16" y="4" width="4" height="16" rx="1" stroke="currentColor" strokeWidth="1.8" />
                </svg>
            );
    }
};
