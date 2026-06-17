import type { CSSProperties, ReactNode } from 'react';
import { spacing } from '@anvaya/design-tokens';

type SpacingKey = keyof typeof spacing;

export interface BoxProps {
  children?: ReactNode;
  style?: CSSProperties;
  className?: string;
}

export function Box({ children, style, className }: BoxProps) {
  return (
    <div className={className} style={style}>
      {children}
    </div>
  );
}

export interface StackProps extends BoxProps {
  direction?: 'row' | 'column';
  gap?: SpacingKey;
  align?: CSSProperties['alignItems'];
  justify?: CSSProperties['justifyContent'];
  wrap?: boolean;
  role?: string;
}

export function Stack({
  children,
  direction = 'column',
  gap = 2,
  align,
  justify,
  wrap,
  style,
  className,
  role,
}: StackProps) {
  return (
    <div
      className={className}
      role={role}
      style={{
        display: 'flex',
        flexDirection: direction,
        gap: spacing[gap],
        alignItems: align,
        justifyContent: justify,
        flexWrap: wrap ? 'wrap' : undefined,
        ...style,
      }}
    >
      {children}
    </div>
  );
}

export interface TextProps {
  children?: ReactNode;
  as?: 'span' | 'p' | 'label' | 'div';
  size?: string;
  weight?: string;
  color?: string;
  htmlFor?: string;
  style?: CSSProperties;
}

export function Text({ children, as = 'span', size, weight, color, htmlFor, style }: TextProps) {
  const Component = as;
  return (
    <Component
      {...(as === 'label' && htmlFor ? { htmlFor } : {})}
      style={{ fontSize: size, fontWeight: weight, color, margin: 0, ...style }}
    >
      {children}
    </Component>
  );
}
