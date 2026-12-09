const { z } = require('zod');

/**
 * Mirrors Prisma `UserPreference` enum in `Backend/prisma/schema.prisma`.
 */
const USER_PREFERENCES = ['SELL_SERVICES', 'BUY_SERVICES', 'BOTH'];

// ==========================================
// REUSABLE PRIMITIVE SCHEMAS
// ==========================================

const emailSchema = z
  .string({ error: 'Email must be a string' })
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Invalid email format' }))
  .pipe(z.string().max(255, { error: 'Email must be at most 255 characters' }));

const usernameSchema = z
  .string({ error: 'Username must be a string' })
  .trim()
  .min(3, { error: 'Username must be at least 3 characters' })
  .max(50, { error: 'Username must be at most 50 characters' })
  .regex(/^[a-zA-Z0-9_]+$/, {
    error: 'Username may only contain letters, numbers, and underscores',
  });

const fullNameSchema = z
  .string({ error: 'Full name must be a string' })
  .trim()
  .min(1, { error: 'Full name is required' })
  .max(100, { error: 'Full name must be at most 100 characters' });

// Note: bcrypt silently truncates inputs beyond 72 bytes; cap at 72 chars.
const passwordSchema = z
  .string({ error: 'Password must be a string' })
  .min(8, { error: 'Password must be at least 8 characters' })
  .max(72, { error: 'Password must be at most 72 characters' })
  .regex(/[a-z]/, { error: 'Password must contain at least one lowercase letter' })
  .regex(/[A-Z]/, { error: 'Password must contain at least one uppercase letter' })
  .regex(/\d/, { error: 'Password must contain at least one number' })
  .regex(/[^A-Za-z0-9]/, {
    error: 'Password must contain at least one special character',
  });

const optionalPhoneNumberSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z
    .string({ error: 'Phone number must be a string' })
    .trim()
    .max(30, { error: 'Phone number must be at most 30 characters' })
    .regex(/^\+?[1-9]\d{6,14}$/, {
      error: 'Invalid phone number format (expected 7-15 digits, optional leading +)',
    })
    .nullable()
    .optional()
);

const tokenSchema = z
  .string({ error: 'Token must be a string' })
  .trim()
  .min(1, { error: 'Token is required' })
  .max(512, { error: 'Token is too long' });

// ==========================================
// INBOUND AUTH REQUEST DTO SCHEMAS
// ==========================================
// Note: Zod `z.object(...)` strips any unknown keys by default, preventing
// mass-assignment of privileged fields like `siteRole`, `isEmailVerified`,
// `isPhoneVerified`, `passwordHash`, `id`, or `createdAt`.

/** POST /api/v1/auth/register */
const registerRequestSchema = z.object({
  email: emailSchema,
  username: usernameSchema,
  fullName: fullNameSchema,
  password: passwordSchema,
  phoneNumber: optionalPhoneNumberSchema,
  userPreference: z
    .enum(USER_PREFERENCES, {
      error: `userPreference must be one of: ${USER_PREFERENCES.join(', ')}`,
    })
    .default('BOTH'),
});

/** POST /api/v1/auth/login */
const loginRequestSchema = z.object({
  identifier: z
    .string({ error: 'Email or username is required' })
    .trim()
    .min(1, { error: 'Email or username is required' })
    .max(255, { error: 'Identifier must be at most 255 characters' }),
  password: z
    .string({ error: 'Password is required' })
    .min(1, { error: 'Password is required' })
    .max(72, { error: 'Password must be at most 72 characters' }),
});

/** POST /api/v1/auth/verify-email */
const verifyEmailRequestSchema = z.object({
  token: tokenSchema,
});

/** POST /api/v1/auth/verify-phone */
const verifyPhoneRequestSchema = z.object({
  token: tokenSchema,
});

/** POST /api/v1/auth/forgot-password */
const forgotPasswordRequestSchema = z.object({
  email: emailSchema,
});

/** POST /api/v1/auth/reset-password */
const resetPasswordRequestSchema = z.object({
  token: tokenSchema,
  newPassword: passwordSchema,
});

/** PATCH /api/v1/auth/change-password */
const changePasswordRequestSchema = z
  .object({
    currentPassword: z
      .string({ error: 'Current password is required' })
      .min(1, { error: 'Current password is required' })
      .max(72, { error: 'Current password must be at most 72 characters' }),
    newPassword: passwordSchema,
  })
  .refine((data) => data.currentPassword !== data.newPassword, {
    message: 'New password must be different from current password',
    path: ['newPassword'],
  });

/** POST /api/v1/auth/refresh-token */
const refreshTokenRequestSchema = z.object({
  refreshToken: z
    .string({ error: 'Refresh token is required' })
    .trim()
    .min(1, { error: 'Refresh token is required' })
    .max(1024, { error: 'Refresh token is too long' }),
});

module.exports = {
  USER_PREFERENCES,
  registerRequestSchema,
  loginRequestSchema,
  verifyEmailRequestSchema,
  verifyPhoneRequestSchema,
  forgotPasswordRequestSchema,
  resetPasswordRequestSchema,
  changePasswordRequestSchema,
  refreshTokenRequestSchema,
};
