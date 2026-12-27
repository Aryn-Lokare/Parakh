import { createHmac, timingSafeEqual } from "node:crypto";
import type { NextResponse } from "next/server";

export const REVIEW_COOKIE_NAME = "parakh_review_auth";

export function isReviewConfigured(): boolean {
  return Boolean(process.env.REVIEW_PASSWORD && process.env.REVIEW_PASSWORD.length >= 4);
}

function getReviewSecret(): string {
  const pw = process.env.REVIEW_PASSWORD || "";
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY?.slice(0, 16) || "parakh-review";
  return `${pw}:${key}`;
}

export function createReviewSessionToken(): string {
  return createHmac("sha256", getReviewSecret())
    .update("parakh-review-session-v1")
    .digest("hex");
}

export function verifyReviewPassword(candidate: string): boolean {
  const expected = process.env.REVIEW_PASSWORD;
  if (!expected || !candidate) return false;
  const a = Buffer.from(candidate, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function verifyReviewCookie(cookieVal?: string | null): boolean {
  if (!isReviewConfigured() || !cookieVal) return false;
  const expected = createReviewSessionToken();
  const a = Buffer.from(cookieVal, "utf8");
  const b = Buffer.from(expected, "utf8");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function attachReviewCookie(res: NextResponse): void {
  res.cookies.set(REVIEW_COOKIE_NAME, createReviewSessionToken(), {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 60 * 60 * 12,
    secure: process.env.NODE_ENV === "production",
  });
}

export function clearReviewCookie(res: NextResponse): void {
  res.cookies.set(REVIEW_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    maxAge: 0,
    secure: process.env.NODE_ENV === "production",
  });
}
