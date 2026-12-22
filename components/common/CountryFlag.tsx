import React from 'react';

export interface CountryOption {
    name: string;
    code: string;
}

export const PRESIDENT_COUNTRIES: CountryOption[] = [
    { name: 'Argentina', code: 'AR' },
    { name: 'España', code: 'ES' },
    { name: 'Brasil', code: 'BR' },
    { name: 'Alemania', code: 'DE' },
    { name: 'Italia', code: 'IT' },
    { name: 'Inglaterra', code: 'EN' },
    { name: 'Francia', code: 'FR' },
    { name: 'Uruguay', code: 'UY' },
    { name: 'Colombia', code: 'CO' },
    { name: 'Chile', code: 'CL' },
    { name: 'México', code: 'MX' },
    { name: 'Portugal', code: 'PT' },
    { name: 'Países Bajos', code: 'NL' },
    { name: 'Paraguay', code: 'PY' },
    { name: 'Perú', code: 'PE' },
    { name: 'Ecuador', code: 'EC' },
    { name: 'Bélgica', code: 'BE' },
    { name: 'Croacia', code: 'HR' },
    { name: 'Estados Unidos', code: 'US' },
    { name: 'Japón', code: 'JP' },
    { name: 'Suiza', code: 'CH' },
    { name: 'Austria', code: 'AT' },
    { name: 'Bolivia', code: 'BO' },
    { name: 'Venezuela', code: 'VE' },
];

const NAME_TO_CODE: Record<string, string> = Object.fromEntries(
    PRESIDENT_COUNTRIES.map((c) => [c.name.toLowerCase(), c.code])
);

export function getCountryCode(country?: string | null): string {
    if (!country) return 'AR';
    const trimmed = country.trim();
    if (trimmed.length === 2 && /^[A-Za-z]{2}$/.test(trimmed)) {
        return trimmed.toUpperCase();
    }
    return NAME_TO_CODE[trimmed.toLowerCase()] || trimmed.slice(0, 2).toUpperCase();
}

interface CountryFlagProps {
    country?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    className?: string;
}

const SIZE_CLASSES: Record<NonNullable<CountryFlagProps['size']>, string> = {
    xs: 'w-4 h-3',
    sm: 'w-5 h-[15px]',
    md: 'w-6 h-[18px]',
    lg: 'w-8 h-6',
};

function renderFlagArtwork(code: string): React.ReactNode {
    switch (code) {
        case 'AR':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#74ACDF" />
                    <rect width="24" height="6" y="6" fill="#FFFFFF" />
                    <rect width="24" height="6" y="12" fill="#74ACDF" />
                    <circle cx="12" cy="9" r="2.1" fill="#F6B40E" />
                </>
            );
        case 'ES':
            return (
                <>
                    <rect width="24" height="4.5" y="0" fill="#AA151B" />
                    <rect width="24" height="9" y="4.5" fill="#F1BF00" />
                    <rect width="24" height="4.5" y="13.5" fill="#AA151B" />
                    <rect width="2.4" height="3.6" x="5.2" y="7.2" rx="0.6" fill="#AA151B" />
                </>
            );
        case 'BR':
            return (
                <>
                    <rect width="24" height="18" fill="#009B3A" />
                    <polygon points="12,2.2 21.2,9 12,15.8 2.8,9" fill="#FEDF00" />
                    <circle cx="12" cy="9" r="3.4" fill="#002776" />
                    <path d="M8.8 8.7 Q12 7.5 15.2 9.5" stroke="#FFFFFF" strokeWidth="0.9" fill="none" />
                </>
            );
        case 'DE':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#111111" />
                    <rect width="24" height="6" y="6" fill="#DD0000" />
                    <rect width="24" height="6" y="12" fill="#FFCE00" />
                </>
            );
        case 'IT':
            return (
                <>
                    <rect width="8" height="18" x="0" fill="#009246" />
                    <rect width="8" height="18" x="8" fill="#FFFFFF" />
                    <rect width="8" height="18" x="16" fill="#CE2B37" />
                </>
            );
        case 'EN':
            return (
                <>
                    <rect width="24" height="18" fill="#FFFFFF" />
                    <rect width="3.6" height="18" x="10.2" fill="#CE1124" />
                    <rect width="24" height="3.6" y="7.2" fill="#CE1124" />
                </>
            );
        case 'FR':
            return (
                <>
                    <rect width="8" height="18" x="0" fill="#002395" />
                    <rect width="8" height="18" x="8" fill="#FFFFFF" />
                    <rect width="8" height="18" x="16" fill="#ED2939" />
                </>
            );
        case 'UY':
            return (
                <>
                    <rect width="24" height="18" fill="#FFFFFF" />
                    <rect width="24" height="2" y="2" fill="#0038A8" />
                    <rect width="24" height="2" y="6" fill="#0038A8" />
                    <rect width="24" height="2" y="10" fill="#0038A8" />
                    <rect width="24" height="2" y="14" fill="#0038A8" />
                    <rect width="10" height="9" fill="#FFFFFF" />
                    <circle cx="5" cy="4.5" r="2.2" fill="#FCD116" />
                </>
            );
        case 'CO':
            return (
                <>
                    <rect width="24" height="9" y="0" fill="#FCD116" />
                    <rect width="24" height="4.5" y="9" fill="#003893" />
                    <rect width="24" height="4.5" y="13.5" fill="#CE1126" />
                </>
            );
        case 'CL':
            return (
                <>
                    <rect width="24" height="9" y="0" fill="#FFFFFF" />
                    <rect width="24" height="9" y="9" fill="#D52B1E" />
                    <rect width="9" height="9" fill="#0039A6" />
                    <polygon points="4.5,2.2 5.2,4.1 7.2,4.1 5.6,5.2 6.2,7.1 4.5,5.9 2.8,7.1 3.4,5.2 1.8,4.1 3.8,4.1" fill="#FFFFFF" />
                </>
            );
        case 'MX':
            return (
                <>
                    <rect width="8" height="18" x="0" fill="#006847" />
                    <rect width="8" height="18" x="8" fill="#FFFFFF" />
                    <rect width="8" height="18" x="16" fill="#CE1126" />
                    <circle cx="12" cy="9" r="1.8" fill="#8B5A2B" />
                </>
            );
        case 'PT':
            return (
                <>
                    <rect width="9.5" height="18" x="0" fill="#006600" />
                    <rect width="14.5" height="18" x="9.5" fill="#FF0000" />
                    <circle cx="9.5" cy="9" r="3" fill="#FFCC00" />
                    <circle cx="9.5" cy="9" r="1.9" fill="#FFFFFF" />
                </>
            );
        case 'NL':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#AE1C28" />
                    <rect width="24" height="6" y="6" fill="#FFFFFF" />
                    <rect width="24" height="6" y="12" fill="#21468B" />
                </>
            );
        case 'PY':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#D52B1E" />
                    <rect width="24" height="6" y="6" fill="#FFFFFF" />
                    <rect width="24" height="6" y="12" fill="#0038A8" />
                    <circle cx="12" cy="9" r="1.9" fill="#FCD116" />
                </>
            );
        case 'PE':
            return (
                <>
                    <rect width="8" height="18" x="0" fill="#D91023" />
                    <rect width="8" height="18" x="8" fill="#FFFFFF" />
                    <rect width="8" height="18" x="16" fill="#D91023" />
                </>
            );
        case 'EC':
            return (
                <>
                    <rect width="24" height="9" y="0" fill="#FFD100" />
                    <rect width="24" height="4.5" y="9" fill="#0072CE" />
                    <rect width="24" height="4.5" y="13.5" fill="#EF3340" />
                    <circle cx="12" cy="8.5" r="2" fill="#8B5A2B" />
                </>
            );
        case 'BE':
            return (
                <>
                    <rect width="8" height="18" x="0" fill="#111111" />
                    <rect width="8" height="18" x="8" fill="#FAE042" />
                    <rect width="8" height="18" x="16" fill="#ED2939" />
                </>
            );
        case 'HR':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#FF0000" />
                    <rect width="24" height="6" y="6" fill="#FFFFFF" />
                    <rect width="24" height="6" y="12" fill="#171796" />
                    <rect width="4" height="4.5" x="10" y="6.8" fill="#FF0000" />
                </>
            );
        case 'US':
            return (
                <>
                    <rect width="24" height="18" fill="#B22234" />
                    <rect width="24" height="2" y="2" fill="#FFFFFF" />
                    <rect width="24" height="2" y="6" fill="#FFFFFF" />
                    <rect width="24" height="2" y="10" fill="#FFFFFF" />
                    <rect width="24" height="2" y="14" fill="#FFFFFF" />
                    <rect width="10.5" height="9" fill="#3C3B6E" />
                    <circle cx="3" cy="3" r="0.7" fill="#FFFFFF" />
                    <circle cx="6.5" cy="3" r="0.7" fill="#FFFFFF" />
                    <circle cx="4.8" cy="5.5" r="0.7" fill="#FFFFFF" />
                    <circle cx="8.2" cy="5.5" r="0.7" fill="#FFFFFF" />
                </>
            );
        case 'JP':
            return (
                <>
                    <rect width="24" height="18" fill="#FFFFFF" />
                    <circle cx="12" cy="9" r="4.5" fill="#BC002D" />
                </>
            );
        case 'CH':
            return (
                <>
                    <rect width="24" height="18" fill="#DA291C" />
                    <rect width="3.6" height="10.4" x="10.2" y="3.8" fill="#FFFFFF" />
                    <rect width="10.4" height="3.6" x="6.8" y="7.2" fill="#FFFFFF" />
                </>
            );
        case 'AT':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#ED2939" />
                    <rect width="24" height="6" y="6" fill="#FFFFFF" />
                    <rect width="24" height="6" y="12" fill="#ED2939" />
                </>
            );
        case 'BO':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#D52B1E" />
                    <rect width="24" height="6" y="6" fill="#F9E300" />
                    <rect width="24" height="6" y="12" fill="#007934" />
                </>
            );
        case 'VE':
            return (
                <>
                    <rect width="24" height="6" y="0" fill="#FCD116" />
                    <rect width="24" height="6" y="6" fill="#00247D" />
                    <rect width="24" height="6" y="12" fill="#CF142B" />
                    <circle cx="10" cy="9" r="0.6" fill="#FFFFFF" />
                    <circle cx="12" cy="8.2" r="0.6" fill="#FFFFFF" />
                    <circle cx="14" cy="9" r="0.6" fill="#FFFFFF" />
                </>
            );
        default:
            return (
                <>
                    <rect width="24" height="18" fill="#1E293B" />
                    <text
                        x="12"
                        y="12"
                        textAnchor="middle"
                        fontSize="7"
                        fontWeight="800"
                        fill="#E2E8F0"
                    >
                        {code}
                    </text>
                </>
            );
    }
}

export const CountryFlag: React.FC<CountryFlagProps> = React.memo(({
    country,
    size = 'sm',
    className = '',
}) => {
    const code = getCountryCode(country);
    return (
        <span
            className={`inline-flex items-center justify-center rounded-[3px] overflow-hidden ring-1 ring-white/20 shadow-sm shrink-0 ${SIZE_CLASSES[size]} ${className}`}
            title={country || code}
            aria-label={country || code}
        >
            <svg viewBox="0 0 24 18" className="w-full h-full block" aria-hidden="true">
                {renderFlagArtwork(code)}
            </svg>
        </span>
    );
});
