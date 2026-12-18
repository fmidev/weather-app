import React, { memo } from 'react';
import { View, StyleSheet } from 'react-native';
import moment from 'moment';
import { useTheme } from '@react-navigation/native';

import Text from '@components/common/AppText';
import { CustomTheme } from '@assets/colors';
import { ClockType } from '@store/settings/types';
import { MEDIUM_FONT } from '@assets/constants';

type SliderStepProps = {
  clockType: ClockType;
  locale?: string;
  index: number;
  isLast: boolean;
  isObservation: boolean;
  item: number;
  sliderWidth: number;
  step: number;
  stepWidth: number;
};

const STEP_60 = 3600;
const STEP_DAY = 24 * STEP_60;

const SliderStep: React.FC<SliderStepProps> = ({
  clockType,
  locale,
  index,
  isLast,
  isObservation,
  item,
  sliderWidth,
  step,
  stepWidth,
}) => {
  const { colors } = useTheme() as CustomTheme;
  // Daily steps are labelled by weekday, shorter steps by full hours.
  const hour =
    step >= STEP_DAY
      ? moment.unix(item).formatDateTime('weekdayAbbreviation', locale)
      : item % STEP_60 === 0 &&
        moment.unix(item).format(clockType === 12 ? 'h a' : 'HH');
  if (isLast)
    return (
      <View
        style={[
          styles.lastQuarterContainer,
          {
            marginRight: sliderWidth / 2 - 1,
          },
        ]}>
        {hour && (
          <Text
            maxFontSizeMultiplier={1.5}
            style={[
              styles.text,
              styles.lastBlockText,
              {
                color: colors.hourListText,
              },
            ]}>
            {hour}
          </Text>
        )}
        <View
          style={[
            hour ? styles.fullHourQuarterBottom : styles.quarterBottom,
            step < STEP_60 ? styles.withBorderLeft : undefined,
            { borderLeftColor: colors.timeSliderTick },
          ]}
        />
      </View>
    );
  return (
    <View
      key={`${item}`}
      style={[
        styles.quarterContainer,
        {
          width: stepWidth,
          marginLeft: index === 0 ? sliderWidth / 2 - 80 : undefined,
        },
      ]}>
      {hour && (
        <Text
          maxFontSizeMultiplier={1.5}
          style={[
            styles.text,
            styles.textBlock,
            {
              color: colors.hourListText,
            },
          ]}>
          {hour}
        </Text>
      )}
      <View
        style={[
          hour ? styles.fullHourQuarterBottom : styles.quarterBottom,
          styles.withBorderBottom,
          step < STEP_60 ? styles.withBorderLeft : undefined,
          {
            borderLeftColor: colors.timeSliderTick,
            borderBottomColor: isObservation
              ? colors.timeSliderTick
              : colors.primary,
          },
        ]}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  text: {
    fontSize: 14,
    fontFamily: MEDIUM_FONT,
  },
  quarterContainer: {
    minHeight: 32,
    maxHeight: 35,
    justifyContent: 'flex-end',
  },
  textBlock: {
    marginRight: '25%',
    marginLeft: '-75%',
    textAlign: 'center',
    maxHeight: 22,
  },
  lastQuarterContainer: {
    minHeight: 32,
    maxHeight: 35,
    justifyContent: 'flex-end',
  },
  lastBlockText: {
    marginRight: '35%',
    marginLeft: '-35%',
    textAlign: 'center',
  },
  quarterBottom: {
    minHeight: 10,
    paddingTop: 6,
  },
  withBorderLeft: {
    borderLeftWidth: 1,
  },
  fullHourQuarterBottom: {
    borderLeftWidth: 1,
    minHeight: 16,
  },
  withBorderBottom: {
    borderBottomWidth: 4,
  },
});

export default memo(SliderStep);
