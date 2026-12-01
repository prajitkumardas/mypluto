import { createElement, type ComponentPropsWithoutRef, type ElementType, type ReactNode } from "react";
import { cn } from "@/lib/utils";

export type TypographyVariant =
  | "display-xl"
  | "display-lg"
  | "display-md"
  | "h1"
  | "h2"
  | "h3"
  | "h4"
  | "h5"
  | "h6"
  | "body-xl"
  | "body-lg"
  | "body-md"
  | "body-sm"
  | "body-xs"
  | "label-lg"
  | "label-md"
  | "label-sm"
  | "caption"
  | "overline";

type TypographyColor = "primary" | "secondary" | "tertiary" | "brand" | "inherit";
type TypographyAlignment = "left" | "center" | "right";

type TypographyOwnProps<T extends ElementType> = {
  align?: TypographyAlignment;
  as?: T;
  children: ReactNode;
  className?: string;
  color?: TypographyColor;
  readingWidth?: boolean;
  variant?: TypographyVariant;
};

export type TypographyProps<T extends ElementType = "p"> = TypographyOwnProps<T> &
  Omit<ComponentPropsWithoutRef<T>, keyof TypographyOwnProps<T>>;

export function Typography<T extends ElementType = "p">({
  align,
  as,
  children,
  className,
  color = "inherit",
  readingWidth = false,
  variant = "body-md",
  ...props
}: TypographyProps<T>) {
  const element = as ?? "p";
  return createElement(
    element,
    {
      className: cn(
        `type-${variant}`,
        align && `type-align-${align}`,
        `type-color-${color}`,
        readingWidth && "type-reading",
        className
      ),
      ...props
    },
    children
  );
}
