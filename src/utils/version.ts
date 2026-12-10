import { version } from '../../app.json';

export const APP_VERSION = version;
export const BUILD_NUMBER = '1';

export const displayVersion = () => `v${APP_VERSION} (${BUILD_NUMBER})`;
