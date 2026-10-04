import { createContext, useContext } from 'react';
import type { User, Row } from '../shared/types';
export interface Bootstrap {
  settings: Row;
  years: Row[];
  classes: Row[];
  sections: Row[];
  subjects: Row[];
  enrollment: Row | null;
  mode: string;
  today: string;
}
export interface AppContext {
  user: User;
  data: Bootstrap;
  refresh(): void;
  notify(message: string): void;
  confirm(title: string, message: string, action: () => Promise<unknown>): void;
  navigate(path: string): void;
}
export const Context = createContext<AppContext>(null!);
export const useApp = () => useContext(Context);
