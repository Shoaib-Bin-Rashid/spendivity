import {expect,it} from 'vitest';
import {dayInZone, instantInZone, localDay} from './calendar';

it('keeps calendar date across travel and UTC boundaries',()=>{
  expect(dayInZone('2026-12-18T18:00:00Z','Asia/Dhaka')).toBe('2026-12-19');
  expect(dayInZone('2026-12-18T18:00:00Z','America/New_York')).toBe('2026-12-18');
  expect(localDay({occurredAt:'2026-12-18T18:00:00Z',effectiveDate:'2026-12-18'})).toBe('2026-12-18');
});
it('uses calendar days across DST and rejects nonexistent local times',()=>{
  expect(instantInZone('2026-03-08 02:30','America/New_York')).toBeNull();
  expect(instantInZone('2026-03-08 03:30','America/New_York')).toBe('2026-03-08T07:30:00.000Z');
  expect(instantInZone('2028-02-29 00:01','Asia/Dhaka')).toBe('2028-02-28T18:01:00.000Z');
  expect(instantInZone('2027-02-29 00:01','Asia/Dhaka')).toBeNull();
});
