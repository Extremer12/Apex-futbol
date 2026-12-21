import React, { createContext, useContext, useState, ReactNode, useCallback } from 'react';

interface ModalContextType {
    isSaveModalOpen: boolean;
    saveMode: 'overwrite' | 'new';
    openSaveModal: (mode: 'overwrite' | 'new') => void;
    closeSaveModal: () => void;
}

const ModalContext = createContext<ModalContextType | undefined>(undefined);

export const useModal = () => {
    const context = useContext(ModalContext);
    if (!context) {
        throw new Error('useModal must be used within ModalProvider');
    }
    return context;
};

interface ModalProviderProps {
    children: ReactNode;
}

export const ModalProvider: React.FC<ModalProviderProps> = ({ children }) => {
    const [isSaveModalOpen, setIsSaveModalOpen] = useState(false);
    const [saveMode, setSaveMode] = useState<'overwrite' | 'new'>('overwrite');

    const openSaveModal = useCallback((mode: 'overwrite' | 'new') => {
        setSaveMode(mode);
        setIsSaveModalOpen(true);
    }, []);

    const closeSaveModal = useCallback(() => {
        setIsSaveModalOpen(false);
    }, []);

    return (
        <ModalContext.Provider
            value={{
                isSaveModalOpen,
                saveMode,
                openSaveModal,
                closeSaveModal,
            }}
        >
            {children}
        </ModalContext.Provider>
    );
};
