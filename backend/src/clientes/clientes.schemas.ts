import { z } from 'zod';

export const clienteSchema = z.object({
  nombre: z.string({ error: 'Ingresa el nombre' }).trim().min(1, 'Ingresa el nombre').max(100, 'Máximo 100 caracteres'),
  telefono: z
    .string()
    .trim()
    .max(20, 'Máximo 20 caracteres')
    .regex(/^[0-9+\-\s()]*$/, 'Solo números, espacios y + - ( )')
    .optional()
    .default(''),
  direccion: z.string().trim().max(200, 'Máximo 200 caracteres').optional().default(''),
});
export type ClienteDto = z.infer<typeof clienteSchema>;

/** Cliente creado por el seed para ventas sin cliente registrado. No se puede eliminar. */
export const CLIENTE_GENERAL_ID = 1;
