import type { ReactNode } from "react";
import { clsx } from "clsx";
import type { ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: Array<ClassValue>) {
  return twMerge(clsx(inputs));
}

// ui-sdk parts accept className and children as functions of state; the
// wrappers merge classes with cn() and add icons, so they take the plain forms.
export type WithClassName<T> = Omit<T, "className"> & { className?: string | undefined };

export type WithStaticChildren<T> = Omit<WithClassName<T>, "children"> & { children?: ReactNode };
