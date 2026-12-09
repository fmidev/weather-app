import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, LayoutChangeEvent } from 'react-native';
import { connect, ConnectedProps } from 'react-redux';
import { Marker as MlMarker } from '@maplibre/maplibre-react-native';
import { Marker as RnMarker } from 'react-native-maps';
import { useTheme } from '@react-navigation/native';
import { useTranslation } from 'react-i18next';

import { useAccessibilityLanguage } from '@utils/hooks';
import { markMarkerPressIn } from '@utils/markerPress';
import {
  AIR_QUALITY_MISSING,
  getAirQualityClass,
  getAirQualityParameterClass,
  getAirQualityParameterInfo,
} from '@utils/airQuality';
import { BLACK, CustomTheme, WHITE } from '@assets/colors';
import { REGULAR_FONT, MEDIUM_FONT } from '@assets/constants';
import AccessibleTouchableOpacity from '@components/common/AccessibleTouchableOpacity';

import { State } from '@store/types';
import { MapLibrary } from '@store/map/types';
import { selectSelectedCallout } from '@store/map/selectors';
import { updateSelectedCallout as updateSelectedCalloutAction } from '@store/map/actions';

export const AIR_QUALITY_MARKER_SIZE = 20;
const CALLOUT_GAP = 4;
// Above every dot, whose z-index is its class (0-5).
const CALLOUT_Z_INDEX = 100;
const DETAIL_DOT_SIZE = 10;

const mapStateToProps = (state: State) => ({
  selectedCallout: selectSelectedCallout(state),
});

const mapDispatchToProps = {
  updateSelectedCallout: updateSelectedCalloutAction,
};

const connector = connect(mapStateToProps, mapDispatchToProps);

export type AirQualityDetail = {
  parameter: string;
  value: number | null | undefined;
};
type PropsFromRedux = ConnectedProps<typeof connector>;
type AirQualityMarkerProps = PropsFromRedux & {
  name: string;
  /** [longitude, latitude] */
  coordinate: [number, number];
  value: number | null | undefined;
  /** Further measured values listed in the callout, e.g. PM10 and PM2.5. */
  details?: AirQualityDetail[];
  library: MapLibrary;
};

// Coloured dot for an air quality index value. Tapping it shows the station name,
// the index class and further measured values.
const AirQualityMarker: React.FC<AirQualityMarkerProps> = ({
  name,
  coordinate,
  value,
  details = [],
  library,
  selectedCallout,
  updateSelectedCallout,
}) => {
  const accessibilityLanguage = useAccessibilityLanguage();
  const { t } = useTranslation();
  const { colors, dark } = useTheme() as CustomTheme;
  const airQualityClass = getAirQualityClass(value);
  const classLabel = t(airQualityClass.labelKey);
  const open = selectedCallout === name;

  // Height of the whole react-native-maps marker, used to keep the dot centered
  // on the location when the callout above it is open.
  const [height, setHeight] = useState(AIR_QUALITY_MARKER_SIZE);
  const [tracksViewChanges, setTracksViewChanges] = useState(true);

  // Stable key of the detail values, so a new array with the same values does not
  // refresh the marker.
  const detailsKey = details
    .map(({ parameter, value: detailValue }) => `${parameter}=${detailValue}`)
    .join(',');

  // react-native-maps renders markers as bitmaps: refresh them when the content changes.
  useEffect(() => {
    if (library !== 'react-native-maps') return undefined;
    setTracksViewChanges(true);
    const timeout = setTimeout(() => setTracksViewChanges(false), 500);
    return () => clearTimeout(timeout);
  }, [library, open, airQualityClass.index, height, detailsKey]);

  const toggle = () => updateSelectedCallout(open ? undefined : name);
  const onLayout = (e: LayoutChangeEvent) =>
    setHeight(Math.round(e.nativeEvent.layout.height));

  const missingLabel = t('map:infoBottomSheet:airQualityIndex:classes:0');
  const detailRows = details.map(({ parameter, value: detailValue }) => {
    const { label, nameKey, unit } = getAirQualityParameterInfo(parameter);
    const detailClass = getAirQualityParameterClass(parameter, detailValue);
    const hasValue = typeof detailValue === 'number';
    const unitName = unit
      ? t('map:infoBottomSheet:airQualityIndex:unitAccessibilityLabel')
      : '';
    const spokenValue = hasValue
      ? [
          `${detailValue} ${unitName}`.trim(),
          // Colour is not the only cue: screen readers also hear the class.
          detailClass && detailClass !== AIR_QUALITY_MISSING
            ? t(detailClass.labelKey)
            : undefined,
        ]
          .filter(Boolean)
          .join(', ')
      : missingLabel;
    return {
      key: parameter,
      testID: `air_quality_detail_${parameter}`,
      // Readable name, e.g. "Fine particles"; the short label if the name is unknown.
      label: nameKey ? t(nameKey) : label,
      color: detailClass?.color,
      text: hasValue ? `${detailValue}${unit ? ` ${unit}` : ''}` : '–',
      accessibilityText: `${nameKey ? `${t(nameKey)} ` : ''}${label}: ${spokenValue}`,
    };
  });

  const airQualityRow = {
    key: 'airQuality',
    testID: 'air_quality_detail_index',
    label: t('map:infoBottomSheet:airQualityIndex:airQualityLabel'),
    color: airQualityClass.color,
    text: classLabel,
  };

  const accessibilityLabel = [
    `${name}, ${t('map:infoBottomSheet:airQualityIndex:title')}: ${classLabel}`,
    ...detailRows.map(({ accessibilityText }) => accessibilityText),
  ].join(', ');

  const callout = open ? (
    <View
      testID="air_quality_callout"
      style={[
        styles.callout,
        {
          backgroundColor: colors.mapButtonBackground,
          borderColor: colors.mapButtonBorder,
        },
      ]}>
      <Text
        accessibilityLanguage={accessibilityLanguage}
        style={[styles.calloutTitle, { color: colors.text }]}>
        {name}
      </Text>
      {[airQualityRow, ...detailRows].map(
        ({ key, testID, label, color, text }) => (
          <View key={key} testID={testID} style={styles.detailRow}>
            <View style={styles.detailLabel}>
              {color ? (
                <View
                  testID={`${testID}_color`}
                  style={[styles.detailDot, { backgroundColor: color }]}
                />
              ) : null}
              <Text
                accessibilityLanguage={accessibilityLanguage}
                style={[styles.calloutText, { color: colors.text }]}>
                {label}
              </Text>
            </View>
            <Text
              accessibilityLanguage={accessibilityLanguage}
              style={[styles.detailValue, { color: colors.text }]}>
              {text}
            </Text>
          </View>
        )
      )}
    </View>
  ) : null;

  const dot = (
    <View
      testID="air_quality_dot"
      style={[
        styles.dot,
        { backgroundColor: airQualityClass.color },
        // Highlight the station whose callout is open.
        open && [styles.selectedDot, { borderColor: dark ? WHITE : BLACK }],
      ]}
    />
  );

  if (library === 'maplibre') {
    // The callout is a marker of its own: MapLibre does not re-anchor a marker
    // whose size changes, so the dot would move away from the location.
    // Explicit z-indexes keep worse values and the open callout on top; without
    // them iOS stacks markers by latitude, drawing southern stations over the callout.
    return (
      <>
        <MlMarker
          lngLat={coordinate}
          anchor="center"
          style={{ zIndex: open ? CALLOUT_Z_INDEX : airQualityClass.index }}>
          <AccessibleTouchableOpacity
            onPressIn={markMarkerPressIn}
            onPress={toggle}
            accessibilityRole="button"
            accessibilityLabel={accessibilityLabel}>
            <View collapsable={false}>{dot}</View>
          </AccessibleTouchableOpacity>
        </MlMarker>
        {callout && (
          <MlMarker
            lngLat={coordinate}
            anchor="bottom"
            offset={[0, -(AIR_QUALITY_MARKER_SIZE / 2 + CALLOUT_GAP)]}
            style={{ zIndex: CALLOUT_Z_INDEX }}>
            <AccessibleTouchableOpacity
              onPressIn={markMarkerPressIn}
              onPress={toggle}
              accessibilityRole="button"
              accessibilityLabel={accessibilityLabel}>
              <View collapsable={false}>{callout}</View>
            </AccessibleTouchableOpacity>
          </MlMarker>
        )}
      </>
    );
  }

  const centerOffsetY = (height - AIR_QUALITY_MARKER_SIZE) / 2;

  return (
    <RnMarker
      coordinate={{ longitude: coordinate[0], latitude: coordinate[1] }}
      tracksViewChanges={tracksViewChanges}
      // Android uses anchor, iOS uses centerOffset
      anchor={{ x: 0.5, y: 1 - AIR_QUALITY_MARKER_SIZE / 2 / height }}
      centerOffset={{ x: 0, y: -centerOffsetY }}
      zIndex={open ? CALLOUT_Z_INDEX : airQualityClass.index}
      onPress={toggle}>
      <View
        collapsable={false}
        onLayout={onLayout}
        style={styles.container}
        accessible
        accessibilityLabel={accessibilityLabel}>
        {callout}
        {dot}
      </View>
    </RnMarker>
  );
};

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: CALLOUT_GAP,
  },
  selectedDot: {
    borderWidth: 3,
    opacity: 1,
  },
  dot: {
    width: AIR_QUALITY_MARKER_SIZE,
    height: AIR_QUALITY_MARKER_SIZE,
    borderRadius: AIR_QUALITY_MARKER_SIZE / 2,
    borderWidth: 1,
    borderColor: BLACK,
    opacity: 0.9,
  },
  callout: {
    borderWidth: 1,
    borderRadius: 4,
    paddingHorizontal: 6,
    paddingVertical: 4,
    alignItems: 'center',
  },
  calloutTitle: {
    fontFamily: MEDIUM_FONT,
    fontSize: 14,
  },
  calloutText: {
    fontFamily: REGULAR_FONT,
    fontSize: 14,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignSelf: 'stretch',
    gap: 12,
  },
  detailLabel: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  detailDot: {
    width: DETAIL_DOT_SIZE,
    height: DETAIL_DOT_SIZE,
    borderRadius: DETAIL_DOT_SIZE / 2,
    marginRight: 6,
  },
  detailValue: {
    fontFamily: MEDIUM_FONT,
    fontSize: 14,
  },
});

export default connector(AirQualityMarker);
