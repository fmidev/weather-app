import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { connect, ConnectedProps } from 'react-redux';
import { View, StyleSheet, Text } from 'react-native';
import {
  Camera,
  Map,
  TransformRequestManager,
  ViewAnnotation,
  type MapRef,
  type CameraRef,
  InitialViewState,
  type StyleSpecification,
} from '@maplibre/maplibre-react-native';
import { useTheme, useIsFocused } from '@react-navigation/native';
import moment from 'moment';
import { getDistance } from 'geolib';

import { useAccessibilityLanguage } from '@utils/hooks';
import WMSOverlay from '@components/map/layers/WMSOverlay';
import TimeseriesOverlay from '@components/map/layers/TimeseriesOverlay';
import MapControls from '@components/map/ui/MapControls';

import { State } from '@store/types';
import { selectCurrent, selectTimeZone } from '@store/location/selector';
import { selectSessionId } from '@store/settings/selectors';
import {
  selectActiveOverlay,
  selectDisplayLocation,
  selectOverlay,
  selectAnimateToArea,
} from '@store/map/selectors';
import {
  updateOverlays as updateOverlaysAction,
  updateRegion as updateRegionAction,
  updateSelectedCallout as updateSelectedCalloutAction,
  setAnimateToArea as setAnimateToAreaAction,
} from '@store/map/actions';

import { Config } from '@config';
import { consumeMarkerPress } from '@utils/markerPress';
import { useReloader } from '@utils/reloader';
import getMapStyle from '@network/MapStyleApi';
import {
  DEFAULT_WMS_BEFORE_ID,
  getMapStyleUrl,
  mergeMapStyles,
} from '@utils/mapStyle';
import Icon from '@assets/Icon';
import { GRAY_8 } from '@assets/colors';
import { useTranslation } from 'react-i18next';
import type { Position } from 'geojson';
import { trackMatomoEvent } from '@utils/matomo';

import type { BottomSheetRef } from '@components/common/BottomSheet';

const INITIAL_REGION = {
  latitude: 64.62582958724917,
  longitude: 25.738316179155703,
  latitudeDelta: 12.605611795457705,
  longitudeDelta: 15.729689156090728,
};

const ANIMATE_ZOOM = {
  latitudeDelta: 1.3447962255539707,
  longitudeDelta: 1.4189536248254342,
};

const MIN_ZOOM_LEVEL = 4;
const MAX_ZOOM_LEVEL = 10;
const DEFAULT_ZOOM_LEVEL = 8;
const SESSION_COOKIE_HEADER_ID = 'smartmet-session-cookie';
const WMS_GET_MAP_REQUEST_PATTERN = '(?i)(?:[?&])request=GetMap(?:&|$)';

const mapStateToProps = (state: State) => ({
  currentLocation: selectCurrent(state),
  displayLocation: selectDisplayLocation(state),
  overlay: selectOverlay(state),
  activeOverlay: selectActiveOverlay(state),
  timezone: selectTimeZone(state),
  sessionId: selectSessionId(state),
  animateToArea: selectAnimateToArea(state),
});

const mapDispatchToProps = {
  updateOverlays: updateOverlaysAction,
  updateRegion: updateRegionAction,
  updateSelectedCallout: updateSelectedCalloutAction,
  setAnimateToArea: setAnimateToAreaAction,
};
const connector = connect(mapStateToProps, mapDispatchToProps);

type PropsFromRedux = ConnectedProps<typeof connector>;

type MapViewProps = PropsFromRedux & {
  infoSheetRef: React.RefObject<BottomSheetRef | null>;
  mapLayersSheetRef: React.RefObject<BottomSheetRef | null>;
};

// MapView using Maplibre

const MlMapView: React.FC<MapViewProps> = ({
  currentLocation,
  displayLocation,
  overlay,
  activeOverlay,
  updateOverlays,
  timezone,
  sessionId,
  animateToArea,
  setAnimateToArea,
  updateSelectedCallout,
  infoSheetRef,
  mapLayersSheetRef,
}) => {
  const accessibilityLanguage = useAccessibilityLanguage();
  const { i18n } = useTranslation();
  const { dark } = useTheme();
  const isFocused = useIsFocused();
  const { shouldReload } = useReloader();
  const { updateInterval, sources, fmiApiKey, baseMap, overlayMap } =
    Config.get('map');
  const [markerOutOfBounds, setMarkerOutOfBounds] = useState<boolean>(false);
  const [zoomLevel, setZoomLevel] = useState<number>(DEFAULT_ZOOM_LEVEL);
  const mapRef = useRef<MapRef>(null);
  const cameraRef = useRef<CameraRef>(null);
  const [mapUpdated, setMapUpdated] = useState<number>(Date.now());
  const [mapBounds, setMapBounds] = useState<
    [northEast: Position, southWest: Position] | undefined
  >(undefined);
  const [readyStyle, setReadyStyle] = useState<string | StyleSpecification>();
  const [loadedStyle, setLoadedStyle] = useState<{
    key: string;
    style: string | StyleSpecification;
    beforeId?: string;
  }>();
  const [mapReady, setMapReady] = useState(false);

  const location = currentLocation ?? Config.get('location').default;
  const centeredLocationRef = useRef<typeof location | undefined>(undefined);
  const baseStyleUrl = getMapStyleUrl(baseMap, dark, i18n.language);
  const overlayStyleUrl = getMapStyleUrl(overlayMap, dark, i18n.language);
  const styleKey = JSON.stringify([baseStyleUrl, overlayStyleUrl]);
  // Keep the mounted map and camera while the next style is fetched.
  const mapStyle = overlayStyleUrl
    ? (loadedStyle?.style ?? baseStyleUrl)
    : baseStyleUrl;
  const stylePending = !!overlayStyleUrl && loadedStyle?.key !== styleKey;
  const styleReady = !stylePending && readyStyle === mapStyle && !!mapStyle;

  useEffect(() => {
    if (!baseStyleUrl || !overlayStyleUrl) return undefined;
    let active = true;
    const loadStyle = async () => {
      const [baseResult, overlayResult] = await Promise.allSettled([
        getMapStyle(baseStyleUrl),
        getMapStyle(overlayStyleUrl),
      ]);
      if (!active) return;
      let nextStyle: { style: string | StyleSpecification; beforeId?: string } =
        {
          style:
            baseResult.status === 'fulfilled' ? baseResult.value : baseStyleUrl,
        };
      if (
        baseResult.status === 'fulfilled' &&
        overlayResult.status === 'fulfilled'
      ) {
        try {
          nextStyle = mergeMapStyles(baseResult.value, overlayResult.value);
        } catch (error) {
          trackMatomoEvent(
            'Error',
            'Map',
            `Map style merge failed: ${String(error)}`
          );
        }
      }
      setLoadedStyle({ key: styleKey, ...nextStyle });
    };
    loadStyle();
    return () => {
      active = false;
    };
  }, [baseStyleUrl, overlayStyleUrl, styleKey]);

  useEffect(() => {
    TransformRequestManager.addHeader({
      id: SESSION_COOKIE_HEADER_ID,
      match: WMS_GET_MAP_REQUEST_PATTERN,
      name: 'Cookie',
      value: `smartmet-session-id=${sessionId}`,
    });

    return () => TransformRequestManager.removeHeader(SESSION_COOKIE_HEADER_ID);
  }, [sessionId]);

  useEffect(() => {
    const headerIds = Object.entries(fmiApiKey ?? {}).flatMap(
      ([source, key]) => {
        const baseUrl = sources?.[source]?.replace(/\/+$/, '');
        if (!baseUrl || !key) return [];

        const id = `fmi-apikey-${source}`;
        const escapedUrl = baseUrl.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        TransformRequestManager.addHeader({
          id,
          match: `(?i)^${escapedUrl}/wms\\?(?:[^#]*&)?request=GetMap(?:&|$)`,
          name: 'fmi-apikey',
          value: key,
        });
        return [id];
      }
    );

    return () =>
      headerIds.forEach((id) => TransformRequestManager.removeHeader(id));
  }, [sources, fmiApiKey]);

  const initialRegion = useMemo(
    () => ({
      latitude: location.lat ?? INITIAL_REGION.latitude,
      longitude: location.lon ?? INITIAL_REGION.longitude,
      longitudeDelta: location
        ? ANIMATE_ZOOM.longitudeDelta
        : INITIAL_REGION.longitudeDelta,
      latitudeDelta: location
        ? ANIMATE_ZOOM.latitudeDelta
        : INITIAL_REGION.latitudeDelta,
    }),
    [location]
  );

  useEffect(() => {
    if (activeOverlay) {
      updateOverlays(activeOverlay, 'maplibre');
      setMapUpdated(Date.now());
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeOverlay]);

  useEffect(() => {
    moment.tz.setDefault(timezone);
  }, [timezone]);

  useEffect(() => {
    const now = Date.now();
    const mapUpdateTime = mapUpdated + (updateInterval ?? 5) * 60 * 1000;
    if (isFocused && (now >= mapUpdateTime || shouldReload >= mapUpdateTime)) {
      updateOverlays(activeOverlay, 'maplibre');
      setMapUpdated(now);
    }
  }, [
    isFocused,
    mapUpdated,
    shouldReload,
    updateInterval,
    updateOverlays,
    activeOverlay,
  ]);

  useEffect(() => {
    if (!location || !cameraRef.current || !mapReady || !isFocused) return;
    if (!animateToArea && centeredLocationRef.current === location) return;
    centeredLocationRef.current = location;

    cameraRef.current.flyTo({
      center: [location.lon, location.lat],
      zoom: DEFAULT_ZOOM_LEVEL,
      duration: 1000,
    });
    if (animateToArea) setAnimateToArea(false);
  }, [location, mapReady, isFocused, animateToArea, setAnimateToArea]);

  const updateBoundsFromRef = useCallback(async () => {
    const bounds = await mapRef.current?.getBounds();
    if (!bounds) return;

    const northEast: Position = [bounds[2], bounds[3]];
    const southWest: Position = [bounds[0], bounds[1]];
    setMapBounds([northEast, southWest]);
  }, []);

  const onDidFinishRenderingFrame = useCallback(() => {
    if (!mapReady) {
      setMapReady(true);
      updateBoundsFromRef();
    }
  }, [mapReady, updateBoundsFromRef]);

  const onRegionDidChange = useCallback(
    (event: any) => {
      if (!styleReady || !mapReady) return;

      const { zoom, bounds } = event.nativeEvent;

      if (!bounds) return;
      const northEast: Position = [bounds[2], bounds[3]];
      const southWest: Position = [bounds[0], bounds[1]];
      setMapBounds([northEast, southWest]);

      const [lon, lat] = event.nativeEvent.center;
      const distance = getDistance(initialRegion, {
        latitude: lat,
        longitude: lon,
      });
      if (distance >= 10000) {
        setMarkerOutOfBounds(true);
      } else {
        setMarkerOutOfBounds(false);
      }

      if (zoom) setZoomLevel(zoom);
    },
    [styleReady, mapReady, initialRegion]
  );

  // Tapping the map closes an open marker callout. A tap on a marker also
  // reaches the map; the marker handles that one itself.
  const onMapPress = () => {
    if (!consumeMarkerPress()) updateSelectedCallout(undefined);
  };

  const animateToCurrentLocation = () => {
    cameraRef.current?.flyTo({
      center: [initialRegion.longitude, initialRegion.latitude],
      zoom: DEFAULT_ZOOM_LEVEL,
      duration: 1000,
    });
  };

  const handleZoomIn = async () => {
    const currentZoom = await mapRef.current?.getZoom();
    if (currentZoom) {
      const zoom = Math.min(currentZoom + 1, MAX_ZOOM_LEVEL);
      cameraRef.current?.zoomTo(zoom);
    }
  };

  const handleZoomOut = async () => {
    const currentZoom = await mapRef.current?.getZoom();
    if (currentZoom) {
      const zoom = Math.max(currentZoom - 1, MIN_ZOOM_LEVEL);
      cameraRef.current?.zoomTo(zoom);
    }
  };

  const cameraDefaults = useMemo(() => {
    if (!location) return undefined;
    return {
      center: [location.lon, location.lat],
      zoom: DEFAULT_ZOOM_LEVEL,
    } as InitialViewState;
  }, [location]);

  if (!mapStyle || !baseMap) {
    return (
      <Text accessibilityLanguage={accessibilityLanguage}>
        MapLibre requires baseMap configuration
      </Text>
    );
  }

  const overlayBeforeId =
    loadedStyle?.key === styleKey ? loadedStyle.beforeId : undefined;
  // URL styles retain the historical boundary. For loaded JSON, only use it
  // when it exists; minimal base styles must still be able to render WMS.
  const beforeId =
    overlayBeforeId ??
    (typeof mapStyle === 'string' ||
    mapStyle.layers.some(({ id }) => id === DEFAULT_WMS_BEFORE_ID)
      ? DEFAULT_WMS_BEFORE_ID
      : null);

  return (
    <View style={styles.mapContainer}>
      <Map
        testID="maplibre_map"
        ref={mapRef}
        style={styles.map}
        mapStyle={mapStyle}
        onWillStartLoadingMap={() => setReadyStyle(undefined)}
        onDidFinishLoadingStyle={() => setReadyStyle(mapStyle)}
        onDidFinishRenderingFrameFully={onDidFinishRenderingFrame}
        onRegionDidChange={onRegionDidChange}
        onPress={onMapPress}
        touchRotate={false}
        touchPitch={false}
        attribution={false}
        logo={false}>
        <Camera
          ref={cameraRef}
          initialViewState={cameraDefaults}
          maxZoom={MAX_ZOOM_LEVEL}
          minZoom={MIN_ZOOM_LEVEL}
          duration={0}
        />

        {styleReady && overlay?.type === 'WMS' && (
          <WMSOverlay
            overlay={overlay}
            library="maplibre"
            beforeId={beforeId}
          />
        )}
        {styleReady && overlay?.type === 'Timeseries' && mapBounds && (
          <TimeseriesOverlay
            overlay={overlay}
            library="maplibre"
            mapBounds={mapBounds}
            zoom={zoomLevel}
          />
        )}
        {displayLocation && currentLocation && (
          <ViewAnnotation
            id="location-marker"
            lngLat={[initialRegion.longitude, initialRegion.latitude]}
            anchor="bottom">
            <Icon
              name="map-marker"
              size={22}
              color={dark ? GRAY_8 : undefined}
            />
          </ViewAnnotation>
        )}
      </Map>
      <MapControls
        onLayersPressed={() => {
          trackMatomoEvent('User action', 'Map', 'Open layers panel');
          mapLayersSheetRef.current?.open();
        }}
        onInfoPressed={() => {
          trackMatomoEvent('User action', 'Map', 'Open info panel');
          infoSheetRef.current?.open();
        }}
        onZoomIn={() => {
          trackMatomoEvent('User action', 'Map', 'Zoom IN');
          handleZoomIn();
        }}
        onZoomOut={() => {
          trackMatomoEvent('User action', 'Map', 'Zoom OUT');
          handleZoomOut();
        }}
        showRelocateButton={markerOutOfBounds}
        relocate={() => {
          trackMatomoEvent('User action', 'Map', 'Relocate');
          animateToCurrentLocation();
        }}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  mapContainer: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
    // hack map labels out of bounds
    marginBottom: -30,
    marginTop: -30,
  },
  map: {
    flex: 1,
    width: '100%',
    height: '100%',
  },
});

export default connector(MlMapView);
