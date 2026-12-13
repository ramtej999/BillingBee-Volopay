/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#4F46E5'; // Premium Indigo
const tintColorDark = '#FAFAFA'; // Smooth White for Dark Mode buttons

export const Colors = {
  light: {
    text: '#111827', // Darker text for better contrast
    background: '#FAFAFA', // Smooth white
    cardBackground: '#FFFFFF',
    border: '#E5E7EB',
    tint: '#1F2937', // Charcoal black for buttons and highlights
    icon: '#6B7280',
    tabIconDefault: '#9CA3AF',
    tabIconSelected: '#1F2937',
  },
  dark: {
    text: '#F9FAFB',
    background: '#000000ff',
    cardBackground: '#000000ff',
    border: '#ffffffff',
    tint: tintColorDark,
    icon: '#ffffffff',
    tabIconDefault: '#ffffffff',
    tabIconSelected: '#ffffffff', // Keep icons white
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
