import { SetMetadata } from '@nestjs/common';

// Standart: har bir endpoint login talab qiladi (AuthGuard global). Ochiq endpoint — faqat shu belgi bilan
export const PUBLIC = 'auth:public';
export const Public = () => SetMetadata(PUBLIC, true);

// Vaqtinchalik parol bilan kirgan xodim parolni almashtirmaguncha faqat shu belgili endpointlarni ishlatadi
export const BEFORE_PASSWORD_CHANGE = 'auth:before-password-change';
export const BeforePasswordChange = () => SetMetadata(BEFORE_PASSWORD_CHANGE, true);
