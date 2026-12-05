import React from 'react';
import Icon from '@assets/Icon';
import { View, StyleSheet, ScrollView } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useTheme } from '@react-navigation/native';
import { useSelector } from 'react-redux';

import { Config } from '@config';
import Text from '@components/common/AppText';
import TemperatureLegend from '@components/markdown/TemperatureLegend';
import { CustomTheme } from '@assets/colors';

import { State } from '@store/types';
import { selectActiveOverlay } from '@store/map/selectors';
import { REGULAR_FONT, BOLD_FONT } from '@assets/constants';

// Snow depth classes in cm, matching the SmartMet snow depth product.
// Less than 1 cm is not drawn. The class without max is open-ended.
const SNOW_DEPTH_LEGEND: { min: number; max?: number; color: string }[] = [
  { min: 1, max: 10, color: '#D9CCFF' },
  { min: 10, max: 25, color: '#B9AAE1' },
  { min: 25, max: 50, color: '#9988C3' },
  { min: 50, max: 75, color: '#7A66A6' },
  { min: 75, max: 100, color: '#5A4488' },
  { min: 100, max: 125, color: '#3A226A' },
  { min: 125, color: '#1B004D' },
];

const LegacyInfo: React.FC = () => {
  const { t } = useTranslation('map');
  const { colors, dark } = useTheme() as CustomTheme;
  const { layers } = Config.get('map');

  const timeseriesEnabled = layers.some((layer) => layer.type === 'Timeseries');
  const layerId = useSelector((state: State) => selectActiveOverlay(state));
  const layer = layers.find((l) => l.id === layerId);

  return (
    <SafeAreaView
      testID="legacy_layer_info"
      edges={['left', 'right']}
      style={styles.wrapper}>
      <View style={styles.sheetTitle}>
        <Text style={[styles.title, { color: colors.text }]}>
          {t('infoBottomSheet.mapLayersInfoTitle')}
        </Text>
      </View>
      <ScrollView showsVerticalScrollIndicator={false}>
        {layer?.legend?.hasPrecipitationFin && (
          <View style={styles.withMarginBottom}>
            <Text style={[styles.text, { color: colors.hourListText }]}>
              {t('infoBottomSheet.precipitation.precipitationFin.description')}
            </Text>
          </View>
        )}
        {layer?.legend?.hasPrecipitationScan && (
          <View style={styles.withMarginBottom}>
            <Text style={[styles.text, { color: colors.hourListText }]}>
              {t('infoBottomSheet.precipitation.precipitationScan.description')}
            </Text>
          </View>
        )}
        {(layer?.legend?.hasPrecipitationFin ||
          layer?.legend?.hasPrecipitationScan) && (
          <View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.precipitation.title')}
              </Text>
            </View>
          </View>
        )}
        {layer?.legend?.hasPrecipitationFin && (
          <View>
            <View style={styles.withMarginBottom}>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t(
                  'infoBottomSheet.precipitation.precipitationFin.observation'
                )}
              </Text>
            </View>
            <View style={styles.withMarginBottom}>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.precipitation.precipitationFin.forecast')}
              </Text>
            </View>
          </View>
        )}
        {layer?.legend?.hasPrecipitationScan && (
          <View>
            <View style={styles.withMarginBottom}>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t(
                  'infoBottomSheet.precipitation.precipitationScan.observation'
                )}
              </Text>
            </View>
            <View style={styles.withMarginBottom}>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.precipitation.precipitationScan.forecast')}
              </Text>
            </View>
          </View>
        )}
        {(layer?.legend?.hasPrecipitationFin ||
          layer?.legend?.hasPrecipitationScan) && (
          <View>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.precipitation.rainRadarInfo')}
              </Text>
            </View>
            <View style={styles.rowWrapper}>
              <View style={[styles.row, styles.rainContainer]}>
                {Object.entries(colors.rain)
                  .filter(([level, color]) => Number(level) > 0 && !!color)
                  .map(([level, color]) => (
                    <View
                      key={level}
                      testID={`rain-legend-block-${level}`}
                      style={[styles.rainBlock, { backgroundColor: color }]}
                    />
                  ))}
              </View>
              <View style={styles.sheetTitle}>
                <Text
                  maxFontSizeMultiplier={1.5}
                  style={[styles.text, { color: colors.hourListText }]}>
                  {t('map:infoBottomSheet:precipitation:light')}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.5}
                  style={[styles.text, { color: colors.hourListText }]}>
                  {t('map:infoBottomSheet:precipitation:moderate')}
                </Text>
                <Text
                  maxFontSizeMultiplier={1.5}
                  style={[styles.text, { color: colors.hourListText }]}>
                  {t('map:infoBottomSheet:precipitation:strong')}
                </Text>
              </View>
            </View>
          </View>
        )}

        {layer?.legend?.hasLightning15 && (
          <View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.lightnings15.title')}
              </Text>
            </View>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.lightnings15.description')}
              </Text>
            </View>
            <View style={styles.rowWrapper}>
              <View style={styles.column}>
                <View style={[styles.row, styles.lightningsContainer]}>
                  <Icon
                    name={dark ? 'flash1-dark' : 'flash1'}
                    style={styles.lightningIcon}
                  />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.lightnings15.age1')}
                  </Text>
                </View>
                <View style={[styles.row, styles.lightningsContainer]}>
                  <Icon
                    name={dark ? 'flash2-dark' : 'flash2'}
                    style={styles.lightningIcon}
                  />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.lightnings15.age2')}
                  </Text>
                </View>
                <View style={[styles.row, styles.lightningsContainer]}>
                  <Icon
                    name={dark ? 'flash3-dark' : 'flash3'}
                    style={styles.lightningIcon}
                  />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.lightnings15.age3')}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}
        {layer?.legend?.hasLightning60 && (
          <View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.lightnings60.title')}
              </Text>
            </View>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.lightnings60.description')}
              </Text>
            </View>
            <View style={styles.rowWrapper}>
              <View style={styles.column}>
                <View style={[styles.row, styles.lightningsContainer]}>
                  <Icon
                    name={dark ? 'flash1-dark' : 'flash1'}
                    style={styles.lightningIcon}
                  />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.lightnings60.age1')}
                  </Text>
                </View>
                <View style={[styles.row, styles.lightningsContainer]}>
                  <Icon
                    name={dark ? 'flash2-dark' : 'flash2'}
                    style={styles.lightningIcon}
                  />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.lightnings60.age2')}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {layer?.legend?.hasWindArrowsShort && (
          <View style={styles.withMarginBottom}>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.windArrows.layerInfo.short')}
              </Text>
            </View>
          </View>
        )}
        {layer?.legend?.hasWindArrowsLong && (
          <View style={styles.withMarginBottom}>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.windArrows.layerInfo.long')}
              </Text>
            </View>
          </View>
        )}
        {(layer?.legend?.hasWindArrowsShort ||
          layer?.legend?.hasWindArrowsLong) && (
          <View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.windArrows.title')}
              </Text>
            </View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.text, { color: colors.text }]}>
                {t('infoBottomSheet.windArrows.description')}
              </Text>
            </View>
          </View>
        )}
        {(layer?.legend?.hasWindArrowsShort ||
          layer?.legend?.hasWindArrowsLong) && (
          <View>
            <View style={styles.rowWrapper}>
              <View style={styles.column}>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-0" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow0')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-1" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow1')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-2" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow2')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-3" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow3')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-4" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow4')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-5" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow5')}
                  </Text>
                </View>
                <View style={[styles.row, styles.windArrowContainer]}>
                  <Icon name="wind-arrow-6" style={styles.windArrowIcon} />
                  <Text style={[styles.text, { color: colors.hourListText }]}>
                    {t('infoBottomSheet.windArrows.arrow6')}
                  </Text>
                </View>
              </View>
            </View>
          </View>
        )}

        {layer?.legend?.hasTemperatureShort && (
          <View style={styles.withMarginBottom}>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.temperature.layerInfo.short')}
              </Text>
            </View>
          </View>
        )}
        {layer?.legend?.hasTemperatureLong && (
          <View style={styles.withMarginBottom}>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.temperature.layerInfo.long')}
              </Text>
            </View>
          </View>
        )}
        {(layer?.legend?.hasTemperatureShort ||
          layer?.legend?.hasTemperatureLong) && (
          <View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.temperature.title')}
              </Text>
            </View>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.temperature.description')}
              </Text>
            </View>
            <View style={styles.rowWrapper}>
              <TemperatureLegend />
            </View>
          </View>
        )}

        {layer?.legend?.hasSnowDepth && (
          <View>
            <View style={styles.withMarginBottom}>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.snowDepth.layerInfo')}
              </Text>
            </View>
            <View style={styles.sheetTitle}>
              <Text style={[styles.title, { color: colors.text }]}>
                {t('infoBottomSheet.snowDepth.title')}
              </Text>
            </View>
            <View>
              <Text style={[styles.text, { color: colors.hourListText }]}>
                {t('infoBottomSheet.snowDepth.description')}
              </Text>
            </View>
            <View style={styles.rowWrapper}>
              <View style={styles.column}>
                {SNOW_DEPTH_LEGEND.map(({ min, max, color }) => (
                  <View
                    key={min}
                    testID={`snow-depth-legend-${min}`}
                    style={[styles.row, styles.windArrowContainer]}>
                    <View
                      style={[
                        styles.snowDepthBlock,
                        { backgroundColor: color, borderColor: colors.border },
                      ]}
                    />
                    <Text style={[styles.text, { color: colors.hourListText }]}>
                      {max !== undefined
                        ? `${min}–${max} cm`
                        : t('infoBottomSheet.snowDepth.over', { value: min })}
                    </Text>
                  </View>
                ))}
              </View>
            </View>
          </View>
        )}

        {layerId === 7 && timeseriesEnabled && (
          <View>
            <Text style={[styles.text, { color: colors.hourListText }]}>
              {t('infoBottomSheet.timeseriesLayerInfo')}
            </Text>
          </View>
        )}
      </ScrollView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  wrapper: {
    flex: 1,
  },
  sheetTitle: {
    flexDirection: 'row',
    paddingBottom: 10,
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowWrapper: {
    paddingBottom: 28,
    paddingTop: 15,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  column: {
    flexDirection: 'column',
  },
  text: {
    fontSize: 16,
    fontFamily: REGULAR_FONT,
  },
  title: {
    fontSize: 16,
    fontFamily: BOLD_FONT,
  },
  rainContainer: {
    justifyContent: 'space-around',
    marginBottom: 5,
  },
  lightningsContainer: {
    marginBottom: 5,
  },
  lightningIcon: {
    marginRight: 10,
  },
  windArrowContainer: {
    marginBottom: 5,
  },
  windArrowIcon: {
    alignContent: 'center',
    marginRight: 10,
    minWidth: 30,
  },
  snowDepthBlock: {
    width: 30,
    height: 16,
    marginRight: 10,
    borderRadius: 2,
    borderWidth: StyleSheet.hairlineWidth,
  },
  rainBlock: {
    flex: 1,
    height: 8,
    margin: 1,
  },
  withMarginBottom: {
    marginBottom: 28,
  },
});

export default LegacyInfo;
