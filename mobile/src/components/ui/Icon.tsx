import React from 'react';
import Svg, { Path } from 'react-native-svg';
import { useHotTheme } from '../../context/ThemeContext';
import { ICON_PATHS, type IconName } from './iconPaths';

/**
 * One stroke icon set for the whole app (24 x 24 grid, 2 px stroke, round caps).
 * Replaces emoji, which render as blank boxes on older Android, cannot be themed and are read aloud as long names.
 * Each icon is a single path string so the set stays small for low-memory devices.
 */


export type { IconName };

export interface IconProps {
  name: IconName;
  size?: number;
  /** Defaults to the primary text colour of the active theme. */
  color?: string;
  strokeWidth?: number;
  /**
   * Icons beside words are decorative and hidden from screen readers.
   * Pass a label only when the icon is the sole content of a control or carries meaning on its own.
   */
  label?: string;
}

export function Icon({ name, size = 20, color, strokeWidth = 2, label }: IconProps) {
  const { colors } = useHotTheme();
  return (
    <Svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke={color ?? colors.textPrimary}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden={!label}
      importantForAccessibility={label ? 'yes' : 'no-hide-descendants'}
      accessible={!!label}
      accessibilityLabel={label}
      accessibilityRole={label ? 'image' : undefined}
    >
      <Path d={ICON_PATHS[name]} />
    </Svg>
  );
}
