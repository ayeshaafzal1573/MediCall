import { z } from "zod";

export const userListSchema = z.object({
  query: z.object({
    role: z
      .enum(["ADMIN", "HOUSE_OF_NURSING", "HOUSE_NURSING", "SHIFT_INCHARGE"])
      .optional(),
    stationId: z.string().uuid().optional(),
  }),
});

export const userGetSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID"),
  }),
});

export const userCreateSchema = z.object({
  body: z.object({
    email: z.string().email("Invalid email format"),
    password: z.string().min(6, "Password must be at least 6 characters"),
    name: z.string().min(1, "Name is required"),
    role: z.enum([
      "ADMIN",
      "HOUSE_OF_NURSING",
      "HOUSE_NURSING",
      "SHIFT_INCHARGE",
    ]),
    stationIds: z.array(z.string().uuid()).optional(),
    shift: z.string().optional(),
  }),
});

export const userUpdateSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID"),
  }),
  body: z.object({
    email: z.string().email("Invalid email format").optional(),
    name: z.string().min(1, "Name is required").optional(),
    role: z
      .enum(["ADMIN", "HOUSE_OF_NURSING", "HOUSE_NURSING", "SHIFT_INCHARGE"])
      .optional(),
    isActive: z.boolean().optional(),
    stationIds: z.array(z.string().uuid()).optional(),
    shift: z.string().optional(),
    password: z.string().min(6).optional(),
  }),
});

export const userDeleteSchema = z.object({
  params: z.object({
    userId: z.string().uuid("Invalid user ID"),
  }),
});
