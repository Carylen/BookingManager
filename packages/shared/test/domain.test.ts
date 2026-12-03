import { describe, expect, it } from 'vitest';
import {
  type CommissionRuleLike,
  NightUsage,
  decideStockSource,
  displayStatus,
  eachNight,
  fmtRange,
  formatRp,
  packLanes,
  reassignStockSources,
  reconIssues,
  resolveCommission,
} from '../src';

const Q = [{ n: 1, validFrom: '2026-01-01', validTo: '2026-12-31' }];

describe('stock source', () => {
  it('uses own quota while every night has room, else Eazy stock', () => {
    const usage = NightUsage.from([
      { id: 'a', roomTypeId: 'fam', checkIn: '2026-12-01', checkOut: '2026-12-04', stockSource: 'own_quota' },
    ]);
    expect(decideStockSource(Q, usage, 'fam', '2026-12-02', '2026-12-03')).toBe('eazy_stock');
    expect(decideStockSource(Q, usage, 'fam', '2026-12-04', '2026-12-06')).toBe('own_quota');
    // Night outside any allocation has zero quota
    expect(decideStockSource(Q, usage, 'fam', '2027-01-01', '2027-01-02')).toBe('eazy_stock');
  });

  it('reassigns unlocked stays after quota increase, keeping locked ones', () => {
    const stays = [
      {
        id: 'kevin',
        roomTypeId: 'fam',
        checkIn: '2026-12-01',
        checkOut: '2026-12-04',
        stockSource: 'own_quota' as const,
        locked: true,
        receivedAt: '2026-11-24',
      },
      {
        id: 'dimas',
        roomTypeId: 'fam',
        checkIn: '2026-12-02',
        checkOut: '2026-12-03',
        stockSource: 'eazy_stock' as const,
        locked: false,
        receivedAt: '2026-12-01',
      },
    ];
    const one = reassignStockSources(stays, new Map([['fam', Q]]));
    expect(one.get('dimas')).toBe('eazy_stock');
    const two = reassignStockSources(stays, new Map([['fam', [{ ...Q[0]!, n: 2 }]]]));
    expect(two.get('dimas')).toBe('own_quota');
    expect(two.has('kevin')).toBe(false);
  });
});

describe('commission', () => {
  const rules: CommissionRuleLike[] = [
    {
      id: 'all',
      roomTypeId: null,
      model: 'percent',
      value: 1500,
      stack: false,
      validFrom: '2026-01-01',
      validTo: null,
      label: '',
    },
    {
      id: 'suite',
      roomTypeId: 'suite',
      model: 'percent',
      value: 1300,
      stack: false,
      validFrom: '2026-06-01',
      validTo: null,
      label: '',
    },
    {
      id: 'pref',
      roomTypeId: null,
      model: 'percent',
      value: 200,
      stack: true,
      validFrom: '2026-12-01',
      validTo: '2026-12-31',
      label: '',
    },
  ];
  const base = { rules, total: 1_000_000, nights: 2 };

  it('picks the most specific rule and stacks programs', () => {
    const r = resolveCommission({ ...base, roomTypeId: 'suite', date: '2026-12-05' });
    expect(r.base?.id).toBe('suite');
    expect(r.pctBp).toBe(1500);
    expect(r.amount).toBe(150_000);
  });

  it('falls back to the general rule outside the program period', () => {
    const r = resolveCommission({ ...base, roomTypeId: 'premium', date: '2026-11-20' });
    expect(r.amount).toBe(150_000);
    expect(r.stacked).toHaveLength(0);
  });

  it('prefers override, then email amount', () => {
    expect(resolveCommission({ ...base, roomTypeId: 'x', date: '2026-12-05', override: 1 }).source).toBe(
      'override',
    );
    expect(resolveCommission({ ...base, roomTypeId: 'x', date: '2026-12-05', fromEmail: 99 }).amount).toBe(
      99,
    );
  });

  it('returns zero when nothing applies', () => {
    expect(resolveCommission({ ...base, rules: [], roomTypeId: 'x', date: '2026-12-05' }).amount).toBe(0);
  });
});

describe('reconciliation', () => {
  it('orders overbooking, then Eazy diff, then unsold', () => {
    const issues = reconIssues([
      {
        roomTypeId: 'p',
        cells: [
          { night: '2026-12-03', bookingManager: 1, ycs: 0, eazy: 1 },
          { night: '2026-12-04', bookingManager: 1, ycs: 2, eazy: 0 },
          { night: '2026-12-05', bookingManager: 1, ycs: null, eazy: null },
        ],
      },
    ]);
    expect(issues.map((i) => i.kind)).toEqual(['overbooking', 'eazy_diff', 'unsold']);
    expect(issues[0]?.diff).toBe(1);
  });
});

describe('helpers', () => {
  it('formats rupiah and ranges', () => {
    expect(formatRp(1180000)).toBe('Rp 1.180.000');
    expect(formatRp(-177000)).toBe('− Rp 177.000');
    expect(fmtRange('2026-11-30', '2026-12-03')).toBe('30 Nov – 3 Des');
    expect(fmtRange('2026-12-03', '2026-12-05')).toBe('3 – 5 Des');
    expect(eachNight('2026-12-03', '2026-12-05')).toEqual(['2026-12-03', '2026-12-04']);
  });

  it('derives display status from dates', () => {
    const b = {
      status: 'confirmed' as const,
      checkIn: '2026-12-02',
      checkOut: '2026-12-03',
      acknowledgedAt: 'x',
    };
    expect(displayStatus(b, '2026-12-02')).toBe('upcoming');
    expect(displayStatus(b, '2026-12-03')).toBe('done');
    expect(displayStatus({ ...b, checkIn: '2026-12-01' }, '2026-12-02')).toBe('in_house');
    expect(displayStatus({ ...b, status: 'new', acknowledgedAt: null }, '2026-12-02')).toBe('new');
  });

  it('packs lanes without overlap', () => {
    const lanes = packLanes(
      [
        { checkIn: '2026-12-01', checkOut: '2026-12-03' },
        { checkIn: '2026-12-02', checkOut: '2026-12-04' },
        { checkIn: '2026-12-03', checkOut: '2026-12-05' },
      ],
      1,
    );
    expect(lanes).toHaveLength(2);
  });
});
