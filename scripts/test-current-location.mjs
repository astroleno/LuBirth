import assert from 'node:assert/strict';
import { createServer } from 'vite';

const server = await createServer({ optimizeDeps: { noDiscovery: true, include: [] },
  server: { middlewareMode: true, hmr: false, ws: false }, appType: 'custom', logLevel: 'error' });
try {
  const { currentObservation, locateCurrent, nearbyCity } = await server.ssrLoadModule('/src/history/currentLocation.ts');
  const { createJourneyStore } = await server.ssrLoadModule('/src/history/journeyStore.ts');
  const { resolveObservation } = await server.ssrLoadModule('/src/history/observation.ts');
  assert.equal(nearbyCity(30.28, 120.15), '杭州附近');
  assert.equal(nearbyCity(31.23, 121.47), '上海附近');
  assert.equal(nearbyCity(25, 135), '当前位置');
  assert.equal(nearbyCity(40.71, -74.01), '当前位置');
  const location = await locateCurrent(false, {
    permissions: { query: async () => ({ state: 'granted' }) },
    geolocation: { getCurrentPosition(ok) { ok({ coords: { latitude: 30.2815, longitude: 120.1522 } }); } },
  });
  assert.equal(location.observer.name, '杭州附近');
  assert.equal(location.observer.latitude, 30.28);
  assert.equal(location.observer.longitude, 120.15);
  assert.equal(await locateCurrent(false, { get geolocation() { throw new Error('unavailable'); } }), null);
  let calls = 0;
  const geo = { getCurrentPosition: () => { ++calls; } };
  assert.equal(await locateCurrent(false, { geolocation: geo }), null);
  assert.equal(await locateCurrent(false, { geolocation: geo, permissions: {
    query: async () => { throw new Error('blocked'); },
  } }), null);
  assert.equal(calls, 0);
  console.log('PASS local names and no unsolicited permission prompts');

  // The two instants share an ambiguous wall clock at the end of DST.
  const ny = date => currentObservation(40.71, -74.01, '当前位置', new Date(date), 'America/New_York');
  const first = ny('2026-11-01T05:30:01.000Z'), second = ny('2026-11-01T06:30:01.000Z');
  assert.equal(first.clock, '01:30:01');
  assert.equal(second.clock, first.clock);
  assert.equal(first.utc, '2026-11-01T05:30:01.000Z');
  assert.equal(second.utc, '2026-11-01T06:30:01.000Z');
  const dateline = currentObservation(1.87, -157.43, '当前位置', new Date('2026-12-31T10:05:00Z'), 'Pacific/Kiritimati');
  assert.equal(dateline.civilDate, '2027-01-01');
  assert.equal(dateline.clock, '00:05:00');
  assert.equal(dateline.utc, '2026-12-31T10:05:00.000Z');
  console.log('PASS daylight saving fold and international date line');

  const data = new Map();
  const session = { getItem: key => data.get(key) ?? null, setItem: (k, v) => data.set(k, v) };
  const store = createJourneyStore({ session, now: new Date(first.utc) });
  const shanghai = store.getSnapshot().current;
  assert.equal(store.setCurrentPlace(shanghai, first), true);
  assert.equal(store.setCurrentPlace(shanghai, second), false);
  assert.equal(data.size, 0);
  store.setCulture('modern');
  assert.doesNotMatch(JSON.stringify([...data]), /40\.71|-74\.01|browser-location/);
  const next = createJourneyStore({ session, now: new Date(second.utc) }).getSnapshot().current;
  assert.equal(next.utc, second.utc);
  assert.equal(next.observer.name, '上海');
  const birth = resolveObservation('2000-01-01', '00:05', shanghai.observer, shanghai.timeBasis, { kind: 'birth', label: '出生' });
  store.setBirth(birth);
  assert.equal(store.setCurrentPlace(first, second), false);
  const saved = createJourneyStore({ session, now: new Date(second.utc) }).getSnapshot();
  assert.equal(saved.current.utc, birth.utc);
  assert.equal(saved.current.source.kind, 'birth');
  console.log('PASS device privacy, refresh, late position and saved personal observations');
} finally {
  await server.close();
}
