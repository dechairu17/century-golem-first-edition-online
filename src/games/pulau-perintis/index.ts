import './ui/styles.css';
import { PulauPerintisApp } from './ui/app';
import type { AuthService } from '../../auth/auth';
import type { GameMountHandle } from '../century-golem';

export function mountPulauPerintis(
  root: HTMLElement,
  options: {
    auth: AuthService;
    initialTab?: 'local' | 'host' | 'join';
    onBackToHub: () => void;
  },
): GameMountHandle {
  const app = new PulauPerintisApp(root, options);
  app.mount();
  return {
    unmount: () => app.unmount(),
    onAuthUpdate: (user) => app.handleAuthUpdate(user),
  };
}
