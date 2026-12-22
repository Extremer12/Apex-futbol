import React from 'react';
import { MarketRoleType } from './StaffCandidateModal';

export const StaffRoleEmblem: React.FC<{ role: MarketRoleType; className?: string }> = ({
    role,
    className = 'w-5 h-5',
}) => {
    switch (role) {
        case 'coach':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <rect x="3" y="4" width="18" height="14" rx="2.5" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M7 13L10.5 9.5L13.5 12.5L17 8.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                    <path d="M8 21H16" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
                </svg>
            );
        case 'doctor':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <rect x="3.5" y="3.5" width="17" height="17" rx="4" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M12 7.5V16.5M7.5 12H16.5" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" />
                </svg>
            );
        case 'fitness_coach':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M3 12H6.5L9 6.5L12.5 17.5L15.5 10L17.5 12H21" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            );
        case 'sporting_director':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M12 3L20 7V13C20 17.5 16.5 20.8 12 22C7.5 20.8 4 17.5 4 13V7L12 3Z" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M8.5 12.5L11 15L15.5 9.5" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
            );
        case 'youth_coach':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <path d="M4 19L12 4L20 19H4Z" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" />
                    <path d="M9 19L12 13L15 19" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
                </svg>
            );
        case 'commercial_director':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <rect x="4" y="13" width="3.5" height="7" rx="1" stroke="currentColor" strokeWidth="1.8" />
                    <rect x="10.25" y="9" width="3.5" height="11" rx="1" stroke="currentColor" strokeWidth="1.8" />
                    <rect x="16.5" y="4" width="3.5" height="16" rx="1" stroke="currentColor" strokeWidth="1.8" />
                </svg>
            );
        case 'global_scout_director':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <circle cx="12" cy="12" r="8.5" stroke="currentColor" strokeWidth="1.8" />
                    <ellipse cx="12" cy="12" rx="4" ry="8.5" stroke="currentColor" strokeWidth="1.5" />
                    <path d="M4 12H20" stroke="currentColor" strokeWidth="1.5" />
                </svg>
            );
        case 'scout':
            return (
                <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
                    <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.8" />
                    <path d="M16 16L20.5 20.5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
                </svg>
            );
    }
};

function getInitials(name?: string): string {
    const clean = (name || 'DT').trim();
    if (!clean) return 'DT';
    const parts = clean.split(/\s+/).filter(Boolean);
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export const StaffMonogramBadge: React.FC<{
    name?: string;
    power?: number;
    size?: 'sm' | 'md' | 'lg';
}> = ({ name, power = 40, size = 'md' }) => {
    const ringColor = power >= 85
        ? 'border-emerald-400/70 bg-emerald-500/15 text-emerald-200'
        : power >= 70
            ? 'border-sky-400/60 bg-sky-500/15 text-sky-200'
            : power >= 55
                ? 'border-amber-400/60 bg-amber-500/15 text-amber-200'
                : 'border-rose-400/60 bg-rose-500/15 text-rose-200';
    const sizeCls = size === 'lg' ? 'w-14 h-14 text-base' : size === 'sm' ? 'w-10 h-10 text-xs' : 'w-12 h-12 text-sm';

    return (
        <div className={`rounded-2xl border-2 flex items-center justify-center font-display font-black tracking-wider shrink-0 ${ringColor} ${sizeCls}`}>
            {getInitials(name)}
        </div>
    );
};
