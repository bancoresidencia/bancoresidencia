'use client';

import React, { createContext, useContext, useState } from 'react';

interface ImmersiveModeContextType {
  isImmersiveSolving: boolean;
  setIsImmersiveSolving: (value: boolean) => void;
}

const ImmersiveModeContext = createContext<ImmersiveModeContextType>({
  isImmersiveSolving: false,
  setIsImmersiveSolving: () => {}
});

export const ImmersiveModeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isImmersiveSolving, setIsImmersiveSolving] = useState(false);

  return (
    <ImmersiveModeContext.Provider value={{ isImmersiveSolving, setIsImmersiveSolving }}>
      {children}
    </ImmersiveModeContext.Provider>
  );
};

export const useImmersiveMode = () => useContext(ImmersiveModeContext);
