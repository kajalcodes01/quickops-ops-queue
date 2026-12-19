import { z } from "zod";
import { VALID_PRIORITIES, VALID_SKILLS } from "./types";

export const createRequestSchema = z.object({
  title: z
    .string({ required_error: "Title is required." })
    .trim()
    .min(3, "Title must be at least 3 characters.")
    .max(120, "Title must be 120 characters or fewer."),
  priority: z
    .number({ required_error: "Priority is required.", invalid_type_error: "Priority must be a number." })
    .int("Priority must be a whole number.")
    .refine((val): val is 1 | 2 | 3 => VALID_PRIORITIES.includes(val as 1 | 2 | 3), {
      message: "Priority must be 1, 2, or 3.",
    }),
  skill: z.enum(VALID_SKILLS, {
    errorMap: () => ({ message: "Skill must be one of: api, ui, data, security." }),
  }),
  effortPoints: z
    .number({ required_error: "Effort points are required.", invalid_type_error: "Effort must be a number." })
    .int("Effort points must be a whole number.")
    .min(1, "Effort points must be between 1 and 5.")
    .max(5, "Effort points must be between 1 and 5."),
});

export type CreateRequestInput = z.infer<typeof createRequestSchema>;
