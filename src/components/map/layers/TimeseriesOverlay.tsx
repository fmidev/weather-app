import React, { useCallback, useMemo } from 'react';
import { connect, ConnectedProps } from 'react-redux';
// import { Dimensions } from 'react-native';
import Supercluster, { AnyProps, PointFeature } from 'supercluster';
import { Region } from 'react-native-maps';
import type { Position } from "geojson";

import { State } from '@store/types';
import { MapLibrary, MapOverlay } from '@store/map/types';
import { selectSliderTime, selectRegion } from '@store/map/selectors';

import TimeseriesMarker from './TimeseriesMarker';
import MlTimeseriesMarker from './MlTimeseriesMarker';
import AirQualityMarker from './AirQualityMarker';

const mapStateToProps = (state: State) => ({
  region: selectRegion(state),
  sliderTime: selectSliderTime(state),
});

const connector = connect(mapStateToProps, {});

type PropsFromRedux = ConnectedProps<typeof connector>;

type TimeseriesOverlayProps = PropsFromRedux & {
  overlay: MapOverlay;
  library?: MapLibrary;
  mapBounds?: [northEast: Position, southWest: Position];
  zoom?: number;
};

const TimeseriesOverlay: React.FC<TimeseriesOverlayProps> = ({
  region,
  sliderTime,
  overlay,
  library = 'react-native-maps',
  mapBounds,
  zoom
}) => {
  const {
    data,
    timeseriesMarker = 'weatherSymbol',
    parameter,
    detailParameters,
  } = overlay;
  const isAirQuality = timeseriesMarker === 'airQualityIndex';

  const getZoomLevel = (longitudeDelta: number) => {
    const angle = longitudeDelta;
    return Math.round(Math.log(360 / angle) / Math.LN2);
  };

  const getBBox = (r: Region): [number, number, number, number] => {
    const padding = 0.2;

    return mapBounds ? [
      mapBounds[1][0],
      mapBounds[1][1],
      mapBounds[0][0],
      mapBounds[0][1],
    ] : [
      r.longitude - r.longitudeDelta * (0.5 + padding),
      r.latitude - r.latitudeDelta * (0.5 + padding),
      r.longitude + r.longitudeDelta * (0.5 + padding),
      r.latitude + r.latitudeDelta * (0.5 + padding),
    ];
  };

  const clusterSelectedPoint = (
    leaves: Supercluster.PointFeature<Supercluster.AnyProps>[]
  ) =>
    leaves.sort((a, b) => {
      if (a.properties.name === 'Helsinki') {
        return -1;
      }
      if (b.properties.name === 'Helsinki') {
        return 1;
      }

      return a.properties.population < b.properties.population ? 1 : -1;
    })[0];

  const getCluster = useCallback(
    (points: PointFeature<AnyProps>[] | undefined, clusterRegion: Region) => {
      const zoomLevel = zoom ?? getZoomLevel(clusterRegion.longitudeDelta);
      const bbox = getBBox(clusterRegion);
      const radius = 260;

      const markers: PointFeature<AnyProps>[] = [];

      const cluster = new Supercluster({
        radius,
        minPoints: 2,
        extent: 1024,
      } as AnyProps);

      if (!points) {
        return { markers, cluster };
      }

      try {
        cluster.load(points);
        const clusters = cluster.getClusters(bbox, zoomLevel);

        markers.push(
          ...clusters.flatMap((clusterPoint) =>
            clusterPoint.id
              ? {
                  id: clusterPoint.id,
                  ...clusterSelectedPoint(
                    cluster.getLeaves(clusterPoint.id as number, Infinity)
                  ),
                }
              : clusterPoint
          )
        );
      } catch (e) {
        console.debug('failed to create cluster', e);
      }

      return { cluster, markers };
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [mapBounds, zoom]
  );

  const points = useMemo(
    () =>
      Object.entries(data || [])
        .map(([lonlat, item]) => {
          const [population] = Object.keys(item);
          const [name] = Object.keys(item[population]);
          const weatherData = Object.values(item[population][name]);

          return {
            type: 'Feature',
            properties: {
              cluster: false,
              population: Number(population),
              name,
              weatherData,
              label: name
            },
            geometry: {
              type: 'Point',
              coordinates: lonlat.split(',').map(Number),
            },
          };
        })
        .sort((a, b) =>
          a.properties.population < b.properties.population ? 1 : -1
        ) as PointFeature<AnyProps>[],
    [data]
  );

  const { markers } = useMemo(
    () =>
      isAirQuality ? { markers: [] } : getCluster(points, region),
    [points, region, getCluster, isAirQuality]
  );

  // Air quality stations are not clustered: every station in view is drawn
  // and worse index values are drawn on top of better ones.
  const airQualityPoints = useMemo(() => {
    if (!isAirQuality || !parameter) return [];
    const [minLon, minLat, maxLon, maxLat] = getBBox(region);
    return points
      .map(({ geometry, properties }) => {
        const [longitude, latitude] = geometry.coordinates;
        const row = properties.weatherData.find(
          ({ epochtime }: { epochtime: number }) => sliderTime === epochtime
        );
        return {
          name: properties.name as string,
          longitude,
          latitude,
          value: row?.[parameter] as number | null | undefined,
          details: (detailParameters ?? []).map((detail) => ({
            parameter: detail,
            value: row?.[detail] as number | null | undefined,
          })),
        };
      })
      .filter(
        ({ longitude, latitude }) =>
          longitude >= minLon &&
          longitude <= maxLon &&
          latitude >= minLat &&
          latitude <= maxLat
      )
      .sort((a, b) => (a.value ?? 0) - (b.value ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    isAirQuality,
    parameter,
    detailParameters,
    points,
    region,
    sliderTime,
    mapBounds,
  ]);

  if (isAirQuality) {
    return (
      <>
        {airQualityPoints.map(
          ({ name, longitude, latitude, value, details }) => (
          <AirQualityMarker
            key={`${name}-${longitude}-${latitude}`}
            name={name}
            coordinate={[longitude, latitude]}
            value={value}
            details={details}
            library={library}
          />
          )
        )}
      </>
    );
  }

  const renderCluster = () =>
    markers.map(({ geometry, properties }) => {
      const [longitude, latitude] = geometry.coordinates;
      const { weatherData, name } = properties;
      const { smartSymbol, temperature, windDirection, windSpeedMS } =
        weatherData.find(
          ({ epochtime }: { epochtime: number }) => sliderTime === epochtime
        ) || {};

      if (!smartSymbol) {
        return null;
      }

      return library === 'maplibre' ?
        (
          <MlTimeseriesMarker
            key={`${name}-${longitude}-${latitude}-${zoom}`}
            name={name}
            coordinate={[longitude, latitude]}
            zoom={zoom}
            smartSymbol={smartSymbol}
            temperature={temperature}
            windDirection={windDirection}
            windSpeedMS={windSpeedMS}
          />
        )
        : (
          <TimeseriesMarker
            key={`${name}-${longitude}-${latitude}`}
            name={name}
            coordinate={{ latitude, longitude }}
            smartSymbol={smartSymbol}
            temperature={temperature}
            windDirection={windDirection}
            windSpeedMS={windSpeedMS}
          />
      );
    });

  return <>{renderCluster()}</>;
};

export default connector(TimeseriesOverlay);
