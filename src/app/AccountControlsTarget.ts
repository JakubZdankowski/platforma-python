import { createContext } from 'react';

/** The active shell supplies the destination for the existing account controls. */
export const AccountControlsTarget = createContext<((element: HTMLDivElement | null) => void) | undefined>(undefined);

export function isStudentCodingView(pathname: string) {
  return /^\/student\/exercises\/[^/]+\/?$/.test(pathname);
}
