import crypto from "crypto";
import { z } from "zod";

export const CONTACT_SUCCESS_MESSAGE =
  "Thank you for contacting TradeGin! Your message has been received. Our team will get back to you shortly.";

export function stripControlChars(value: string, allowNewlines = false): string {
  const normalized = value.replace(/\r\n?/g, "\n");
  if (allowNewlines) {
    return normalized.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "").trim();
  }
  return normalized.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim();
}

const PHONE_REGEX = /^[+\d][\d\s\-()]{5,24}$/;

export const contactSubmissionSchema = z.object({
  name: z
    .string()
    .transform((v) => stripControlChars(v))
    .pipe(z.string().min(2, "Name must be at least 2 characters.").max(100, "Name cannot exceed 100 characters.")),
  email: z
    .string()
    .transform((v) => stripControlChars(v).toLowerCase())
    .pipe(z.string().email("Please enter a valid email address.").max(150, "Email cannot exceed 150 characters.")),
  phone: z
    .string()
    .optional()
    .nullable()
    .transform((v) => {
      if (typeof v !== "string") return null;
      const cleaned = stripControlChars(v);
      return cleaned.length > 0 ? cleaned : null;
    })
    .refine((v) => v === null || (v.length >= 6 && v.length <= 25 && PHONE_REGEX.test(v)), {
      message: "Please enter a valid phone number (6–25 characters).",
    }),
  subject: z
    .string()
    .transform((v) => stripControlChars(v))
    .pipe(z.string().min(3, "Subject must be at least 3 characters.").max(200, "Subject cannot exceed 200 characters.")),
  message: z
    .string()
    .transform((v) => stripControlChars(v, true))
    .pipe(z.string().min(10, "Message must be at least 10 characters.").max(2000, "Message cannot exceed 2000 characters.")),
  website: z.string().optional(),
});

export function hashContactIp(ip: string): string {
  const salt = process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || "tradegin-contact-ip-salt";
  return crypto.createHash("sha256").update(`${salt}:${ip}`).digest("hex");
}

export function hashContactSubmission(email: string, subject: string, message: string): string {
  const canonical = `${email.toLowerCase().trim()}|${subject.toLowerCase().trim()}|${message.toLowerCase().trim()}`;
  return crypto.createHash("sha256").update(canonical).digest("hex");
}
