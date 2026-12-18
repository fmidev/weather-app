import React from 'react';
import { render } from '@testing-library/react-native';

import BottomScrollFade from '../../src/components/common/BottomScrollFade';

let mockBackground = '#ffffff';
let mockDark = false;

jest.mock('@react-navigation/native', () => ({
  useTheme: () => ({
    colors: { background: mockBackground, hourListText: '#333333' },
    dark: mockDark,
  }),
}));

jest.mock('react-native-linear-gradient', () => ({
  __esModule: true,
  default: (props: any) => {
    const { View } = require('react-native');
    return <View testID="gradient" {...props} />;
  },
}));

jest.mock('@assets/Icon', () => ({
  __esModule: true,
  default: ({ name }: any) => {
    const { Text } = require('react-native');
    return <Text testID={`icon-${name}`}>{name}</Text>;
  },
}));

describe('BottomScrollFade', () => {
  it.each([
    { background: '#ffffff', rgb: '255, 255, 255', dark: false },
    { background: '#0F0F2D', rgb: '15, 15, 45', dark: true },
  ])('fades downwards into the theme background ($background)', ({ background, rgb, dark }) => {
    mockBackground = background;
    mockDark = dark;
    const { getByTestId } = render(<BottomScrollFade testID="fade" />);

    const gradient = getByTestId('gradient');
    expect(gradient.props.colors).toEqual(
      dark
        ? [`rgba(${rgb}, 0)`, `rgba(${rgb}, 0.65)`, background]
        : [`rgba(${rgb}, 0)`, background]
    );
    expect(gradient.props.start).toEqual({ x: 0, y: 0 });
    expect(gradient.props.end).toEqual({ x: 0, y: 1 });
    expect(getByTestId('icon-arrow-down')).toBeTruthy();
  });

  it('does not intercept touches or reach screen readers', () => {
    const { getByTestId } = render(<BottomScrollFade testID="fade" />);
    const fade = getByTestId('fade');
    expect(fade.props.pointerEvents).toBe('none');
    expect(fade.props.accessible).toBe(false);
    expect(fade.props.accessibilityElementsHidden).toBe(true);
    expect(fade.props.importantForAccessibility).toBe('no-hide-descendants');
  });
});
