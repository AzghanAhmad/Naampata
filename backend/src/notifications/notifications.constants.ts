import { NotificationCategory } from "@prisma/client";

/** Security and account notices cannot be switched off (AL 10). */
export const LOCKED_CATEGORIES: readonly NotificationCategory[] = ["ACCOUNT", "SECURITY"];

export const isLockedCategory = (category: NotificationCategory) => LOCKED_CATEGORIES.includes(category);
