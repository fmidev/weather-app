// MapLibre reports a tap on a marker to the map as well. Markers record when
// they are touched so that the map can ignore that same tap instead of closing
// the callout the marker just opened.

const MARKER_PRESS_WINDOW_MS = 1000;

let lastMarkerPressIn: number | undefined;

export const markMarkerPressIn = (): void => {
  lastMarkerPressIn = Date.now();
};

/**
 * True if the map tap being handled started on a marker. The mark is used up,
 * so the next tap on the map is handled normally.
 */
export const consumeMarkerPress = (now: number = Date.now()): boolean => {
  const pressedAt = lastMarkerPressIn;
  lastMarkerPressIn = undefined;
  return pressedAt !== undefined && now - pressedAt < MARKER_PRESS_WINDOW_MS;
};
