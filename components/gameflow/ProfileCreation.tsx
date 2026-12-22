import React, { useState, useRef, useMemo } from 'react';
import { GameMode, PlayerProfile } from '../../types';
import { Calendar, ChevronDown, ChevronRight, Camera, ArrowLeft, Search, Check } from 'lucide-react';
import { optimizePresidentPhotoDataUrl } from '../../services/accountProfileService';
import { getPresidentLevelInfo } from '../../services/presidentialProgression';
import { CountryFlag, PRESIDENT_COUNTRIES } from '../common/CountryFlag';
import { PresidentCrestAvatar, InstitutionalCrestIcon } from '../common/PresidentCrestAvatar';
import { BottomSheet } from '../screens/transfers/TransferUI';

interface ProfileCreationProps {
    onProfileCreate: (profile: PlayerProfile) => void;
    initialProfile?: PlayerProfile | null;
    isEditing?: boolean;
    onCancel?: () => void;
}

interface StylePreset {
    id: 'Equilibrado' | 'Canterano' | 'Galáctico' | 'Pragmático';
    variant: 'balanced' | 'youth' | 'galactic' | 'pragmatic';
    pills: [string, string];
}

const STYLE_PRESETS: StylePreset[] = [
    {
        id: 'Equilibrado',
        variant: 'balanced',
        pills: ['-5% Gastos', '+1 Contención'],
    },
    {
        id: 'Canterano',
        variant: 'youth',
        pills: ['+3 POT Juvenil', '+3 XP Cantera'],
    },
    {
        id: 'Galáctico',
        variant: 'galactic',
        pills: ['+15% Merchandising', '+3 Aprob. Estrellas'],
    },
    {
        id: 'Pragmático',
        variant: 'pragmatic',
        pills: ['+25% XP Victoria', '+1 Conf. Triunfo'],
    },
];

export const ProfileCreation: React.FC<ProfileCreationProps> = ({
    onProfileCreate,
    initialProfile,
    isEditing = false,
    onCancel,
}) => {
    const splitName = (initialProfile?.name || '').trim().split(/\s+/);
    const [firstName, setFirstName] = useState(initialProfile?.firstName || splitName[0] || '');
    const [lastName, setLastName] = useState(initialProfile?.lastName || splitName.slice(1).join(' ') || '');
    const [age, setAge] = useState<number | string>(initialProfile?.age || 38);
    const [nationality, setNationality] = useState(initialProfile?.nationality || 'Argentina');
    const [style, setStyle] = useState<string>(initialProfile?.style || 'Equilibrado');
    const gameMode: GameMode = initialProfile?.gameMode || 'REALISTIC';
    const [photo, setPhoto] = useState<string | null>(initialProfile?.photo || null);
    const [showCountrySheet, setShowCountrySheet] = useState(false);
    const [countryQuery, setCountryQuery] = useState('');
    const fileInputRef = useRef<HTMLInputElement>(null);

    const previewName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ') || 'Presidente';
    const levelInfo = useMemo(
        () => getPresidentLevelInfo(initialProfile?.experience || 0),
        [initialProfile?.experience]
    );

    const filteredCountries = useMemo(() => {
        const q = countryQuery.trim().toLowerCase();
        if (!q) return PRESIDENT_COUNTRIES;
        return PRESIDENT_COUNTRIES.filter(
            (c) => c.name.toLowerCase().includes(q) || c.code.toLowerCase().includes(q)
        );
    }, [countryQuery]);

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            const reader = new FileReader();
            reader.onload = async () => {
                if (typeof reader.result === 'string') {
                    const optimized = await optimizePresidentPhotoDataUrl(reader.result);
                    setPhoto(optimized);
                }
            };
            reader.readAsDataURL(file);
        }
    };

    const handleAgeBlur = () => {
        const num = parseInt(String(age), 10);
        if (isNaN(num) || num < 18) {
            setAge(18);
        } else if (num > 85) {
            setAge(85);
        } else {
            setAge(num);
        }
    };

    const adjustAge = (delta: number) => {
        const current = parseInt(String(age), 10) || 38;
        const next = Math.max(18, Math.min(85, current + delta));
        setAge(next);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const fullName = [firstName.trim(), lastName.trim()].filter(Boolean).join(' ');
        if (fullName) {
            const parsedAge = parseInt(String(age), 10) || 38;
            const profileData: PlayerProfile = {
                ...(initialProfile || {}),
                name: fullName,
                firstName: firstName.trim(),
                lastName: lastName.trim(),
                age: Math.max(18, Math.min(85, parsedAge)),
                nationality,
                country: nationality,
                style,
                gameMode,
                experience: initialProfile?.experience ?? 0,
                photo: photo || undefined
            };
            onProfileCreate(profileData);
        }
    };

    const parsedAge = parseInt(String(age), 10);
    const isFormValid = (firstName.trim().length > 0 || lastName.trim().length > 0) && !isNaN(parsedAge) && parsedAge >= 18 && parsedAge <= 85;

    return (
        <div className="min-h-[100dvh] flex flex-col relative overflow-hidden" style={{ background: 'var(--apex-dark)' }}>
            {/* Country Picker BottomSheet (SVG flags, zero emojis) */}
            {showCountrySheet && (
                <BottomSheet
                    open
                    onClose={() => setShowCountrySheet(false)}
                    size="md"
                    title="Seleccionar Nacionalidad"
                >
                    <div className="space-y-3">
                        <div className="relative">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                            <input
                                type="text"
                                value={countryQuery}
                                onChange={(e) => setCountryQuery(e.target.value)}
                                placeholder="Buscar país..."
                                className="apex-input pl-9 min-h-[44px] text-sm"
                                autoFocus
                            />
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto pr-1">
                            {filteredCountries.map((country) => {
                                const selected = country.name === nationality;
                                return (
                                    <button
                                        key={country.code}
                                        type="button"
                                        onClick={() => {
                                            setNationality(country.name);
                                            setShowCountrySheet(false);
                                            setCountryQuery('');
                                        }}
                                        className={`min-h-[44px] px-3 py-2 rounded-xl border flex items-center justify-between gap-2.5 text-left cursor-pointer transition-colors ${
                                            selected
                                                ? 'border-amber-400/60 bg-amber-500/15 text-white'
                                                : 'border-white/10 bg-white/[0.03] hover:bg-white/[0.07] text-slate-200'
                                        }`}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <CountryFlag country={country.name} size="md" />
                                            <span className="text-sm font-bold truncate">{country.name}</span>
                                        </span>
                                        {selected && <Check className="w-4 h-4 text-[var(--apex-gold)] shrink-0" />}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </BottomSheet>
            )}

            {/* Background */}
            <div className="fixed inset-0 pointer-events-none">
                <div
                    className="absolute inset-0 bg-cover bg-center"
                    style={{
                        backgroundImage: 'url("/assets/bg/club.webp")',
                        filter: 'brightness(0.95) saturate(1.1)'
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E17]/85 via-[#0D1220]/70 to-[#0A0E17]/95" />
            </div>

            {/* Content */}
            <div className="relative z-10 flex flex-col min-h-[100dvh] pt-safe pb-5">
                {/* Header */}
                <div className="max-w-lg mx-auto w-full px-5 pt-6 pb-4 flex items-center gap-3">
                    {isEditing && onCancel && (
                        <button
                            type="button"
                            onClick={onCancel}
                            aria-label="Volver"
                            className="min-w-[44px] min-h-[44px] px-3 rounded-xl bg-white/10 hover:bg-white/15 border border-white/10 text-xs font-bold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                        >
                            <ArrowLeft className="w-4 h-4" />
                        </button>
                    )}
                    <div className="min-w-0 flex-1 text-center sm:text-left">
                        <h1 className="font-display text-lg font-extrabold tracking-wider uppercase text-white" style={{ textWrap: 'balance' }}>
                            {isEditing ? 'Editar Perfil Presidencial' : 'Perfil Presidencial Oficial'}
                        </h1>
                        <p className="text-xs font-medium text-slate-300">
                            {isEditing ? 'Actualizá tu identidad sin perder nivel ni historial.' : 'Identidad única para toda tu cuenta y ranking.'}
                        </p>
                    </div>
                </div>

                {/* Main Card */}
                <div className="flex-1 flex flex-col px-5 max-w-lg mx-auto w-full">
                    <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
                        <div className="apex-card p-5 sm:p-6 flex-1 flex flex-col space-y-5 animate-scale-in">
                            {/* Avatar Picker with Crest Ring */}
                            <div className="flex flex-col items-center">
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handlePhotoChange}
                                />
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="relative group cursor-pointer transition-transform active:scale-95 rounded-full p-1"
                                    title="Toca para subir tu foto"
                                    aria-label="Subir foto de perfil"
                                >
                                    <PresidentCrestAvatar
                                        name={previewName}
                                        photo={photo}
                                        level={levelInfo.level}
                                        progress={levelInfo.progress}
                                        size="xl"
                                    />
                                    <span
                                        className="absolute bottom-1 right-1 w-8 h-8 rounded-full flex items-center justify-center shadow-lg border-2 border-[#0D1220] z-20"
                                        style={{ background: 'var(--apex-gold)', color: '#0A0E17' }}
                                    >
                                        <Camera className="w-4 h-4" />
                                    </span>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="mt-2 min-h-[44px] px-4 text-xs font-extrabold tracking-wider uppercase transition-opacity hover:opacity-80 cursor-pointer"
                                    style={{ color: 'var(--apex-gold)' }}
                                >
                                    {photo ? 'Cambiar Fotografía' : 'Subir Fotografía'}
                                </button>
                            </div>

                            {/* Form Fields */}
                            <div className="space-y-4 flex-1">
                                {/* Nombre y Apellido */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold tracking-wider uppercase mb-1.5 text-slate-200">
                                            Nombre
                                        </label>
                                        <input
                                            type="text"
                                            value={firstName}
                                            onChange={(e) => setFirstName(e.target.value)}
                                            placeholder="Ej. Julián"
                                            className="apex-input min-h-[44px] text-sm"
                                            required
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold tracking-wider uppercase mb-1.5 text-slate-200">
                                            Apellido
                                        </label>
                                        <input
                                            type="text"
                                            value={lastName}
                                            onChange={(e) => setLastName(e.target.value)}
                                            placeholder="Ej. Álvarez"
                                            className="apex-input min-h-[44px] text-sm"
                                            required
                                        />
                                    </div>
                                </div>

                                {/* Edad y Nacionalidad */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold tracking-wider uppercase mb-1.5 text-slate-200">
                                            Edad
                                        </label>
                                        <div className="relative flex items-center">
                                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-slate-400" />
                                            <input
                                                type="number"
                                                min={18}
                                                max={85}
                                                value={age}
                                                onChange={(e) => setAge(e.target.value)}
                                                onBlur={handleAgeBlur}
                                                placeholder="38"
                                                className="apex-input min-h-[44px] pl-9 pr-24 text-sm font-semibold tabular-nums"
                                                required
                                            />
                                            <div className="absolute right-1 flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => adjustAge(-1)}
                                                    aria-label="Disminuir edad"
                                                    className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition-colors cursor-pointer"
                                                >
                                                    -
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => adjustAge(1)}
                                                    aria-label="Aumentar edad"
                                                    className="w-9 h-9 rounded-lg flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-sm font-bold transition-colors cursor-pointer"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold tracking-wider uppercase mb-1.5 text-slate-200">
                                            Nacionalidad
                                        </label>
                                        <button
                                            type="button"
                                            onClick={() => setShowCountrySheet(true)}
                                            className="apex-input min-h-[44px] w-full flex items-center justify-between gap-2 text-sm font-semibold text-white cursor-pointer"
                                        >
                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <CountryFlag country={nationality} size="sm" />
                                                <span className="truncate">{nationality}</span>
                                            </span>
                                            <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                                        </button>
                                    </div>
                                </div>

                                {/* Filosofía Presidencial */}
                                <div>
                                    <label className="block text-xs font-bold tracking-wider uppercase mb-2 text-slate-200">
                                        Filosofía de Gestión
                                    </label>
                                    <div className="grid grid-cols-2 gap-2.5">
                                        {STYLE_PRESETS.map((preset) => {
                                            const active = style === preset.id;
                                            return (
                                                <button
                                                    key={preset.id}
                                                    type="button"
                                                    onClick={() => setStyle(preset.id)}
                                                    className={`min-h-[72px] p-3 rounded-xl border text-left transition-all cursor-pointer flex flex-col justify-between gap-2 ${
                                                        active
                                                            ? 'bg-amber-500/15 border-amber-400/65 text-white shadow-[0_0_20px_rgba(245,158,11,0.12)]'
                                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                                                    }`}
                                                >
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-xs font-black uppercase tracking-wider">{preset.id}</span>
                                                        <InstitutionalCrestIcon
                                                            variant={preset.variant}
                                                            className={`w-4 h-4 shrink-0 ${active ? 'text-[var(--apex-gold)]' : 'text-slate-400'}`}
                                                        />
                                                    </div>
                                                    <div className="flex flex-wrap gap-1">
                                                        {preset.pills.map((pill) => (
                                                            <span
                                                                key={pill}
                                                                className={`text-xs font-bold px-1.5 py-0.5 rounded ${
                                                                    active
                                                                        ? 'bg-amber-500/20 text-amber-200'
                                                                        : 'bg-white/5 text-slate-300'
                                                                }`}
                                                            >
                                                                {pill}
                                                            </span>
                                                        ))}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Submit Button */}
                            <button
                                type="submit"
                                disabled={!isFormValid}
                                className="apex-btn-gold min-h-[48px] mt-2 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                                <span>{isEditing ? 'Guardar Cambios' : 'Guardar Perfil Oficial'}</span>
                                <ChevronRight className="w-5 h-5" />
                            </button>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};
