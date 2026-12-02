import { describe, expect, it } from 'vitest';
import { cnic, plateNumber, pkMobile } from './validation';

describe('cnic', () => {
  it('normalises with or without dashes', () => {
    expect(cnic.parse('8210112345671')).toBe('82101-1234567-1');
    expect(cnic.parse('82101-1234567-1')).toBe('82101-1234567-1');
  });
  it.each(['8210112345', '82101-1234567-12', 'abcde-1234567-1'])('rejects %s', (v) => {
    expect(cnic.safeParse(v).success).toBe(false);
  });
});

describe('plateNumber', () => {
  it.each([
    ['mrp 1234', 'MRP 1234'],
    ['AJK-123', 'AJK 123'],
    ['  lea  12   3456 ', 'LEA 12 3456'],
  ])('normalises %s', (input, expected) => {
    expect(plateNumber.parse(input)).toBe(expected);
  });
  it.each(['1234', 'ABCD', 'A1', 'ABCDEFGHIJ 12345'])('rejects %s', (v) => {
    expect(plateNumber.safeParse(v).success).toBe(false);
  });
});

describe('pkMobile', () => {
  it.each([
    ['03001234567', '+923001234567'],
    ['+923001234567', '+923001234567'],
    ['923001234567', '+923001234567'],
    ['0300-123 4567', '+923001234567'],
    // typed after the "+92" shown in the field, as the placeholder suggests
    ['3001234567', '+923001234567'],
    ['300 1234567', '+923001234567'],
  ])('normalises %s', (input, expected) => {
    expect(pkMobile.parse(input)).toBe(expected);
  });

  it.each(['0300123456', '04001234567', '+9230012345678', '300123456', '4001234567', 'abc'])('rejects %s', (input) => {
    expect(pkMobile.safeParse(input).success).toBe(false);
  });
});
