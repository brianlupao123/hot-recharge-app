import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { useHotTheme } from '../context/ThemeContext';

export function AuthBackdrop() {
  const { mode, colors } = useHotTheme();
  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 960 700" preserveAspectRatio="xMidYMin slice">
        <Defs>
          <LinearGradient id="horizon" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={colors.background} />
            <Stop offset="1" stopColor={mode === 'dark' ? '#370E20' : '#F8DDE3'} />
          </LinearGradient>
        </Defs>
        <Rect width="960" height="700" fill="url(#horizon)" />
        <Path d="M0 430 Q360 280 960 445 M0 452 Q360 295 960 480 M0 475 Q420 330 960 517
          M114 431 L161 180 L211 420 M133 314 H192 M141 270 H182 M166 187 Q270 340 600 250
          M578 417 L617 204 L659 426 M595 319 H639 M604 275 H632 M617 204 Q760 360 960 305"
          stroke={colors.hotRed} strokeWidth="1.5" strokeOpacity={mode === 'dark' ? 0.38 : 0.30} fill="none" />
      </Svg>
    </View>
  );
}
