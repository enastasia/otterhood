import { z } from "zod";

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .optional()
    .transform((v) => (v ? v : undefined));

export const PasswordSchema = z
  .string()
  .min(8, "Щонайменше 8 символів")
  .max(128, "Не більше 128 символів")
  .refine(
    (p) => /\p{L}/u.test(p) && /\d/.test(p),
    "Пароль має містити літери й цифри",
  );

export const RegisterSchema = z.object({
  firstName: z.string().trim().min(1, "Вкажіть ім’я").max(50),
  lastName: z.string().trim().min(1, "Вкажіть прізвище").max(50),
  email: z.email("Перевірте адресу пошти").trim().toLowerCase(),
  password: PasswordSchema,
  phone: optionalText(20),
  telegram: optionalText(40),
  interestIds: z.array(z.string()).max(20).default([]),
});

export type RegisterInput = z.input<typeof RegisterSchema>;

export const LoginSchema = z.object({
  email: z.email("Перевірте адресу пошти").trim().toLowerCase(),
  password: z.string().min(1, "Введіть пароль"),
});

export type LoginInput = z.input<typeof LoginSchema>;

export const ProfileSchema = z.object({
  firstName: z.string().trim().min(1, "Вкажіть ім’я").max(50),
  lastName: z.string().trim().min(1, "Вкажіть прізвище").max(50),
  phone: optionalText(20),
  telegram: optionalText(40),
});

export type ProfileInput = z.input<typeof ProfileSchema>;
