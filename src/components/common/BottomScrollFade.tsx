import React from 'react';
import { StyleSheet, View } from 'react-native';
import { useTheme } from '@react-navigation/native';
import LinearGradient from 'react-native-linear-gradient';

import Icon from '@assets/Icon';
import type { CustomTheme } from '@assets/colors';
import { useScrollFadeColors } from './HorizontalScrollFades';

type Props = {
  testID: string;
};

/**
 * Fades out the bottom edge of a vertical scroll view and shows a down arrow,
 * hinting that there is more content below. Render it only while that is true.
 */
const BottomScrollFade: React.FC<Props> = ({ testID }) => {
  const { colors } = useTheme() as CustomTheme;
  const { fadeColors, dark } = useScrollFadeColors();

  return (
    <View
      testID={testID}
      pointerEvents="none"
      accessible={false}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.container}>
      <LinearGradient
        colors={[...fadeColors].reverse()}
        locations={dark ? [0, 0.55, 1] : undefined}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Icon
        name="arrow-down"
        width={24}
        height={24}
        style={{ color: colors.hourListText }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 56,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 4,
  },
});

export default BottomScrollFade;
