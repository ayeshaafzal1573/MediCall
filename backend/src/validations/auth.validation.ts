import { z } from "zod";

export const loginSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(1, "Password is required"),
  }),
});

export const registerSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    name: z.string().min(1, "Name is required"),
    role: z.enum(
      ["ADMIN", "HOUSE_OF_NURSING", "HOUSE_NURSING", "SHIFT_INCHARGE"],
      {
        errorMap: () => ({ message: "Invalid role" }),
      }
    ),
  }),
});

export const verifySchema = z.object({
  headers: z.object({
    authorization: z.string().optional(),
  }),
});
