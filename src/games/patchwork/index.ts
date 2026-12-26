import './ui/styles.css';
import { PatchworkApp } from './ui/app';
import type { AuthService } from '../../auth/auth';
import type { GameMountHandle } from '../century-golem';

export function mountPatchwork(
  root: HTMLElement,
  options: {
    auth: AuthService;
    initialTab?: 'local' | 'host' | 'join';
    onBackToHub: () => void;
  },
): GameMountHandle {
  const app = new PatchworkApp(root, options);
  app.mount();
  return {
    unmount: () => app.unmount(),
    onAuthUpdate: (user) => app.handleAuthUpdate(user),
  };
}
