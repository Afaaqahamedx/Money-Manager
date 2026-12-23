import { screen, el, link } from '../dom.js';
export default () => screen('More', el('nav', { className: 'glass card list' },
  link('#accounts', 'Accounts and loans'), link('#reports', 'Reports'),
  link('#checkin', 'Check-in'), link('#settings', 'Settings')));
