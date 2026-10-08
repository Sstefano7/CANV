import { createContext, useContext } from 'react';

export interface ClerkConfigContextValue {
  isConfigured: boolean;
  publishableKey: string | null;
  openConfigHelp: () => void;
}

export const ClerkConfigContext = createContext<ClerkConfigContextValue>({
  isConfigured: false,
  publishableKey: null,
  openConfigHelp: () => {},
});

export function useClerkConfig() {
  return useContext(ClerkConfigContext);
}

declare global {
  interface Window {
    __clerkSignOut?: () => Promise<void> | void;
  }
}
