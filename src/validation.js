import { z } from 'zod';

export const createProductSchema = z.object({
  sku: z
    .string()
    .min(3)
    .max(32)
    .regex(/^[a-zA-Z0-9\/_-]+$/, 'SKU must contain only letters, numbers, /, _, or -'),
  name: z.string().min(1).max(120),
  baseCost: z.number().nonnegative().multipleOf(0.01),
  currency: z.string().length(3).regex(/^[A-Z]{3}$/, 'Currency must be 3 uppercase letters'),
  tags: z.array(z.string().min(1).max(20)).min(0).max(10),
});

export const updateProductSchema = z
  .object({
    sku: z
      .string()
      .min(3)
      .max(32)
      .regex(/^[a-zA-Z0-9\/_-]+$/, 'SKU must contain only letters, numbers, /, _, or -')
      .optional(),
    name: z.string().min(1).max(120).optional(),
    baseCost: z.number().nonnegative().multipleOf(0.01).optional(),
    currency: z
      .string()
      .length(3)
      .regex(/^[A-Z]{3}$/, 'Currency must be 3 uppercase letters')
      .optional(),
    tags: z.array(z.string().min(1).max(20)).min(0).max(10).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided',
  });

export const querySchema = z.object({
  limit: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(1).max(100)).default('20'),
  offset: z.string().regex(/^\d+$/).transform(Number).pipe(z.number().int().min(0)).default('0'),
  q: z.string().min(1).max(64).optional(),
});


