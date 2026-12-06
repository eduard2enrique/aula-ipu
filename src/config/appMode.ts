export type AppMode = 'student' | 'admin' | 'full';

declare const __APP_MODE__: AppMode | undefined;

export const APP_MODE: AppMode =
  typeof __APP_MODE__ !== 'undefined' &&
  (__APP_MODE__ === 'student' || __APP_MODE__ === 'admin' || __APP_MODE__ === 'full')
    ? __APP_MODE__
    : 'full';
export const IS_STUDENT_ONLY = APP_MODE === 'student';
export const IS_ADMIN_ONLY = APP_MODE === 'admin';
export const ALLOW_ADMIN_UI = APP_MODE !== 'student';
export const ALLOW_STUDENT_UI = APP_MODE !== 'admin';
export const STORAGE_NS = APP_MODE === 'admin' ? 'aula_admin_' : 'aula_ipu_';
