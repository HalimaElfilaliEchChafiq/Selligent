import { z } from 'zod';

// ─── Common ───────────────────────────────────────────────────────────────────

export const emailSchema = z
  .string()
  .min(1, 'Email is required')
  .email('Enter a valid email address');

export const passwordSchema = z
  .string()
  .min(8, 'Password must be at least 8 characters')
  .max(128, 'Password must not exceed 128 characters');

// ─── Auth Forms ───────────────────────────────────────────────────────────────

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, 'Password is required'),
  rememberMe: z.boolean().default(false),
});
export type LoginFormData = z.input<typeof loginSchema>;

export const registerSchema = z
  .object({
    firstName: z.string().min(1, 'First name is required').max(50),
    lastName: z.string().min(1, 'Last name is required').max(50),
    email: emailSchema,
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    companyName: z.string().min(2, 'Company name must be at least 2 characters').max(100),
    acceptTerms: z.boolean().refine((val) => val === true, {
      message: 'You must accept the terms and conditions',
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type RegisterFormData = z.infer<typeof registerSchema>;

export const forgotPasswordSchema = z.object({
  email: emailSchema,
});
export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export const resetPasswordSchema = z
  .object({
    password: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your password'),
    token: z.string().min(1),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;

// ─── Prospect Forms ───────────────────────────────────────────────────────────

export const prospectSchema = z.object({
  firstName: z.string().min(1, 'First name is required').max(50),
  lastName: z.string().min(1, 'Last name is required').max(50),
  email: emailSchema,
  phone: z.string().optional(),
  company: z.string().optional(),
  jobTitle: z.string().optional(),
  source: z.enum(['linkedin', 'website', 'referral', 'cold_outreach', 'event', 'other']).optional(),
  notes: z.string().max(2000).optional(),
});
export type ProspectFormData = z.infer<typeof prospectSchema>;

// ─── Settings Forms ───────────────────────────────────────────────────────────

export const profileSettingsSchema = z.object({
  name: z.string().min(2, 'Name must be at least 2 characters').max(100),
  email: emailSchema,
  avatarUrl: z.string().url().optional().or(z.literal('')),
  timezone: z.string().optional(),
  language: z.string().optional(),
});
export type ProfileSettingsFormData = z.infer<typeof profileSettingsSchema>;

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Current password is required'),
    newPassword: passwordSchema,
    confirmPassword: z.string().min(1, 'Please confirm your new password'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Passwords do not match',
    path: ['confirmPassword'],
  });
export type ChangePasswordFormData = z.infer<typeof changePasswordSchema>;

// ─── Quote Forms ──────────────────────────────────────────────────────────────

export const quoteLineItemSchema = z.object({
  productId: z.string().min(1, 'Product is required'),
  quantity: z.number().int().positive('Quantity must be at least 1'),
  unitPrice: z.number().positive('Unit price must be positive'),
  discount: z.number().min(0).max(100).optional().default(0),
});

export const quoteSchema = z.object({
  prospectId: z.string().min(1, 'Prospect is required'),
  title: z.string().min(1, 'Title is required').max(200),
  lineItems: z.array(quoteLineItemSchema).min(1, 'At least one line item is required'),
  validUntil: z.string().optional(),
  notes: z.string().max(2000).optional(),
});
export type QuoteFormData = z.infer<typeof quoteSchema>;
