import './ui/styles.css';
import { App } from './ui/app';

const root = document.getElementById('app');
if (!root) throw new Error('Root #app element not found');

const app = new App(root);
app.mount();
