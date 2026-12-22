/**
 * Centralized platform feature flags.
 * Courses can be re-enabled in the future by setting NEXT_PUBLIC_ENABLE_COURSES=true
 * without deleting existing Course models, APIs, components, or legacy purchase entitlements.
 */
export function isCoursesModuleEnabled(): boolean {
  return process.env.NEXT_PUBLIC_ENABLE_COURSES === "true";
}

export const COURSES_ENABLED = isCoursesModuleEnabled();
