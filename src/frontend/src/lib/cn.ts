import { clsx } from "clsx";

/**
 * Joins class names. It does not remove a class that conflicts with a later one: the order in the
 * CSS file decides, not the order here. So give each property one time, for example with a
 * condition or with a prop such as `size`.
 */
export const cn = clsx;
