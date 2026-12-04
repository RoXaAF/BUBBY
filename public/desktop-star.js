import {mountStar} from './bubby-accessories-3d.js';

mountStar(document.body,() => window.bubbyDesktop?.companionAction('star-ready'));
