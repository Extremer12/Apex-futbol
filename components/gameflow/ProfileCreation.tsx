import React, { useState, useRef } from 'react';
import { GameMode, PlayerProfile } from '../../types';
import { User, Calendar, Globe, ChevronDown, Camera, ArrowLeft } from 'lucide-react';
import { optimizePresidentPhotoDataUrl } from '../../services/accountProfileService';
import { getPresidentialStyleModifiers } from '../../services/presidentialProgression';

interface ProfileCreationProps {
    onProfileCreate: (profile: PlayerProfile) => void;
    initialProfile?: PlayerProfile | null;
    isEditing?: boolean;
    onCancel?: () => void;
}

const PRESIDENTIAL_STYLES = ['Equilibrado', 'Canterano', 'Galáctico', 'Pragmático'] as const;

const NATIONALITIES = [
    { name: 'Argentina', flag: '🇦🇷' },
    { name: 'España', flag: '🇪🇸' },
    { name: 'Brasil', flag: '🇧🇷' },
    { name: 'Alemania', flag: '🇩🇪' },
    { name: 'Italia', flag: '🇮🇹' },
    { name: 'Inglaterra', flag: '🏴󠁧󠁢󠁥󠁮󠁧󠁿' },
    { name: 'Francia', flag: '🇫🇷' },
    { name: 'Uruguay', flag: '🇺🇾' },
    { name: 'Colombia', flag: '🇨🇴' },
    { name: 'Chile', flag: '🇨🇱' },
    { name: 'México', flag: '🇲🇽' },
    { name: 'Portugal', flag: '🇵🇹' },
    { name: 'Países Bajos', flag: '🇳🇱' },
    { name: 'Paraguay', flag: '🇵🇾' },
    { name: 'Perú', flag: '🇵🇪' },
    { name: 'Ecuador', flag: '🇪🇨' },
    { name: 'Bélgica', flag: '🇧🇪' },
    { name: 'Croacia', flag: '🇭🇷' },
    { name: 'Estados Unidos', flag: '🇺🇸' },
    { name: 'Japón', flag: '🇯🇵' },
    { name: 'Suiza', flag: '🇨🇭' },
    { name: 'Austria', flag: '🇦🇹' },
    { name: 'Bolivia', flag: '🇧🇴' },
    { name: 'Venezuela', flag: '🇻🇪' },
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
    const fileInputRef = useRef<HTMLInputElement>(null);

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
        <div className="min-h-screen flex flex-col relative overflow-hidden" style={{ background: 'var(--apex-dark)' }}>
            {/* Background */}
            <div className="absolute inset-0">
                <div 
                    className="absolute inset-0 bg-cover bg-center"
                    style={{ 
                        backgroundImage: 'url("/assets/bg/club.webp")',
                        filter: 'brightness(1.0) saturate(1.1)'
                    }}
                />
                <div className="absolute inset-0 bg-gradient-to-b from-[#0A0E17]/80 via-[#0D1220]/60 to-[#0A0E17]/90" />
            </div>

            {/* Content */}
            <div className="relative z-10 flex flex-col min-h-screen">
                {/* Header */}
                <div className="text-center pt-8 pb-4 px-6 relative">
                    {isEditing && onCancel && (
                        <button
                            type="button"
                            onClick={onCancel}
                            className="absolute left-5 top-8 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/15 text-xs font-bold text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                            <ArrowLeft className="w-3.5 h-3.5" /> Volver
                        </button>
                    )}
                    <h1 className="text-lg font-extrabold tracking-[0.2em] uppercase text-white mb-1">
                        {isEditing ? 'Editar Perfil Presidencial' : 'Tu Perfil Presidencial Oficial'}
                    </h1>
                    <p className="text-xs font-semibold tracking-wider uppercase" style={{ color: 'var(--apex-text-secondary)' }}>
                        {isEditing ? 'Actualizá tu identidad sin perder tu nivel ni historial.' : 'Crealo una sola vez para toda tu cuenta y carreras.'}
                    </p>
                </div>

                {/* Main Card */}
                <div className="flex-1 flex flex-col px-5 pb-6 max-w-lg mx-auto w-full">
                    <form onSubmit={handleSubmit} className="flex-1 flex flex-col">
                        <div className="apex-card p-6 flex-1 flex flex-col animate-scale-in">
                            {/* Card Header */}
                            <div className="text-center mb-5">
                                <p className="text-xs font-bold tracking-[0.18em] uppercase mb-1" style={{ color: 'var(--apex-gold)' }}>
                                    {isEditing ? 'Perfil de Cuenta' : 'Registro Único de Presidente'}
                                </p>
                                <h2 className="text-xl font-extrabold text-white tracking-tight uppercase">Identidad Presidencial</h2>
                            </div>

                            {/* Avatar Picker */}
                            <div className="flex flex-col items-center mb-6">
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
                                    className="w-24 h-24 rounded-full flex items-center justify-center mb-2 relative group cursor-pointer transition-transform active:scale-95 overflow-hidden shadow-xl"
                                    style={{ 
                                        border: '2px solid var(--apex-gold)', 
                                        background: photo ? '#000' : 'linear-gradient(135deg, rgba(200,168,78,0.1), rgba(15,20,35,0.8))' 
                                    }}
                                    title="Toca para subir tu foto"
                                >
                                    {photo ? (
                                        <img src={photo} alt="Avatar" className="w-full h-full object-cover" />
                                    ) : (
                                        <User className="w-12 h-12" style={{ color: 'var(--apex-gold-dim)' }} />
                                    )}

                                    {/* Camera / Edit badge */}
                                    <div className="absolute bottom-1 right-1 w-6 h-6 rounded-full flex items-center justify-center shadow-lg"
                                         style={{ background: 'var(--apex-gold)', color: '#0A0E17' }}>
                                        <Camera className="w-3.5 h-3.5" />
                                    </div>
                                </button>
                                <button
                                    type="button"
                                    onClick={() => fileInputRef.current?.click()}
                                    className="text-[11px] font-bold tracking-wider uppercase transition-opacity hover:opacity-80"
                                    style={{ color: 'var(--apex-gold)' }}
                                >
                                    {photo ? 'Cambiar Foto' : '+ Subir Foto'}
                                </button>
                            </div>

                            {/* Form Fields */}
                            <div className="space-y-4 flex-1">
                                {/* Nombre y Apellido (Side-by-Side) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-bold tracking-[0.15em] uppercase mb-1.5 text-white">
                                            Nombre
                                        </label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--apex-text-muted)' }} />
                                            <input
                                                type="text"
                                                value={firstName}
                                                onChange={(e) => setFirstName(e.target.value)}
                                                placeholder="Ej. Julián"
                                                className="apex-input pl-9 text-sm"
                                                required
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-bold tracking-[0.15em] uppercase mb-1.5 text-white">
                                            Apellido
                                        </label>
                                        <div className="relative">
                                            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4" style={{ color: 'var(--apex-text-muted)' }} />
                                            <input
                                                type="text"
                                                value={lastName}
                                                onChange={(e) => setLastName(e.target.value)}
                                                placeholder="Ej. Álvarez"
                                                className="apex-input pl-9 text-sm"
                                                required
                                            />
                                        </div>
                                    </div>
                                </div>

                                {/* Edad y Nacionalidad (Side-by-Side) */}
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-[10px] font-bold tracking-[0.15em] uppercase mb-1.5 text-white">
                                            Edad
                                        </label>
                                        <div className="relative flex items-center">
                                            <Calendar className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'var(--apex-text-muted)' }} />
                                            <input
                                                type="number"
                                                min={18}
                                                max={85}
                                                value={age}
                                                onChange={(e) => setAge(e.target.value)}
                                                onBlur={handleAgeBlur}
                                                placeholder="38"
                                                className="apex-input pl-9 pr-16 text-sm font-semibold"
                                                required
                                            />
                                            <div className="absolute right-1.5 flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    onClick={() => adjustAge(-1)}
                                                    className="w-6 h-6 rounded flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
                                                    title="Disminuir edad"
                                                >
                                                    -
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => adjustAge(1)}
                                                    className="w-6 h-6 rounded flex items-center justify-center bg-white/10 hover:bg-white/20 text-white text-xs font-bold transition-colors cursor-pointer"
                                                    title="Aumentar edad"
                                                >
                                                    +
                                                </button>
                                            </div>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-[10px] font-bold tracking-[0.15em] uppercase mb-1.5 text-white">
                                            Nacionalidad
                                        </label>
                                        <div className="relative">
                                            <Globe className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'var(--apex-text-muted)' }} />
                                            <select
                                                value={nationality}
                                                onChange={(e) => setNationality(e.target.value)}
                                                className="apex-input pl-9 pr-8 text-sm font-medium appearance-none cursor-pointer bg-[#0D1220] text-white"
                                            >
                                                {NATIONALITIES.map((nat) => (
                                                    <option key={nat.name} value={nat.name} className="bg-[#0D1220] text-white">
                                                        {nat.flag} {nat.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none text-slate-400" />
                                        </div>
                                    </div>
                                </div>

                                {/* Filosofía Presidencial */}
                                <div>
                                    <label className="block text-xs font-bold tracking-[0.12em] uppercase mb-1.5 text-white">
                                        Filosofía de Gestión
                                    </label>
                                    <div className="grid grid-cols-2 gap-2">
                                        {PRESIDENTIAL_STYLES.map((s) => {
                                            const active = style === s;
                                            return (
                                                <button
                                                    key={s}
                                                    type="button"
                                                    onClick={() => setStyle(s)}
                                                    className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer ${
                                                        active
                                                            ? 'bg-amber-500/15 border-amber-400/60 text-white'
                                                            : 'bg-white/[0.03] border-white/10 text-slate-300 hover:border-white/25'
                                                    }`}
                                                >
                                                    <div className="text-xs font-black uppercase tracking-wider">{s}</div>
                                                    <div className="text-xs text-slate-300 mt-0.5 leading-snug">
                                                        {getPresidentialStyleModifiers(s).perkSummary}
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
                                className="apex-btn-gold mt-6 disabled:opacity-30 disabled:cursor-not-allowed"
                            >
                                {isEditing ? 'GUARDAR CAMBIOS' : 'GUARDAR PERFIL OFICIAL'}
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={3} d="M9 5l7 7-7 7" />
                                </svg>
                            </button>
                        </div>

                        {/* Footer Tip */}
                        <div className="flex items-center gap-3 mt-4 px-4 py-3 rounded-xl" style={{ background: 'var(--apex-card)', border: '1px solid var(--apex-border)' }}>
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center flex-shrink-0" style={{ background: 'rgba(200,168,78,0.1)', border: '1px solid var(--apex-border)' }}>
                                <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" style={{ color: 'var(--apex-gold)' }}>
                                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z" />
                                </svg>
                            </div>
                            <div>
                                <p className="text-[10px] text-white font-medium">Tu perfil define la identidad de tu gestión.</p>
                                <p className="text-[9px]" style={{ color: 'var(--apex-text-muted)' }}>Representa a tu club con orgullo y liderazgo institucional.</p>
                            </div>
                        </div>
                    </form>
                </div>
            </div>
        </div>
    );
};
