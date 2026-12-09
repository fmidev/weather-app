import { consumeMarkerPress, markMarkerPressIn } from '@utils/markerPress';

describe('markerPress', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-12-09T12:00:00Z'));
    // Clear any mark left by an earlier test.
    consumeMarkerPress();
  });

  afterEach(() => {
    jest.useRealTimers();
  });

  it('is false when no marker was touched', () => {
    expect(consumeMarkerPress()).toBe(false);
  });

  it('is true for the map tap that started on a marker', () => {
    markMarkerPressIn();
    jest.advanceTimersByTime(200);
    expect(consumeMarkerPress()).toBe(true);
  });

  it('is used up by the first map tap', () => {
    markMarkerPressIn();
    expect(consumeMarkerPress()).toBe(true);
    expect(consumeMarkerPress()).toBe(false);
  });

  it('expires when the map tap comes much later', () => {
    markMarkerPressIn();
    jest.advanceTimersByTime(1500);
    expect(consumeMarkerPress()).toBe(false);
  });
});
