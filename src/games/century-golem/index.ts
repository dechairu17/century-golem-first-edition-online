import { App } from './ui/app';
import type { AuthService } from '../../auth/auth';
import type { User } from '@supabase/supabase-js';

export interface GameMountHandle {
  unmount: () => void;
  onAuthUpdate: (user: User | null, loading: boolean, isRecovery: boolean) => void;
}

export function mountCenturyGolem(
  root: HTMLElement,
  options: {
    auth: AuthService;
    initialTab?: 'local' | 'host' | 'join';
    onBackToHub: () => void;
  },
): GameMountHandle {
  const app = new App(root, options);
  app.mount();
  return {
    unmount: () => app.unmount(),
    onAuthUpdate: (user, loading, isRecovery) => app.handleAuthSnapshot(user, loading, isRecovery),
  };
}
