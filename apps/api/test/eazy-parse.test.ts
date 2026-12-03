import { describe, expect, it } from 'vitest';
import {
  isLoggedIn,
  isUnauthorized,
  parseCheckoutMaxTickets,
  parseQuota,
  parseRooms,
} from '../src/eazy/parse';

describe('eazy parse', () => {
  it('detects unauthorized vs logged-in home', () => {
    expect(isUnauthorized('<h1>Unauthorized Access</h1>')).toBe(true);
    expect(isUnauthorized(`<a href="https://eazyhospitality.com/login">Login</a>${' '.repeat(10)}`)).toBe(
      true,
    );
    const home = `${'x'.repeat(8000)}<a>My Property</a><a>Sign Out</a>`;
    expect(isUnauthorized(home)).toBe(false);
    expect(isLoggedIn(home)).toBe(true);
    expect(isLoggedIn('<a>Login</a>')).toBe(false);
  });

  it('reads the four ticket figures', () => {
    const html = 'Owned 10 Used 3 Entrusted 0 Available 7';
    expect(parseQuota(html)).toEqual({ owned: 10, used: 3, entrusted: 0, available: 7 });
    expect(parseQuota('<td>Available</td><td>7</td><td>Owned</td><td>10</td>')).toMatchObject({
      owned: 10,
      available: 7,
    });
    expect(parseQuota('no numbers here')).toBeNull();
  });

  it('parses room cards with prices and availability from Book Now anchors', () => {
    const html = `
      <div class="card"><h3>Premium Room</h3><del>Rp 1.900.000</del> Rp 1.235.000 <span>8 rooms available</span>
        <a href="/cek/checkout/29">Book Now</a></div>
      <div class="card"><h3>Family Suite</h3> Rp 2.015.000 <span>2 rooms available</span>
        <a href="/cek/checkout/32">Book Now</a></div>`;
    const rooms = parseRooms(html);
    expect(rooms).toHaveLength(2);
    expect(rooms[0]).toMatchObject({
      roomId: 29,
      memberPrice: 1_235_000,
      strikePrice: 1_900_000,
      available: 8,
    });
    expect(rooms[0]!.name).toMatch(/Premium Room/);
    expect(rooms[1]).toMatchObject({ roomId: 32, memberPrice: 2_015_000, available: 2 });
  });

  it('reads the free_night max (ticket guard) from checkout', () => {
    expect(parseCheckoutMaxTickets('<input name="free_night" type="number" max="7" min="0">')).toBe(7);
    expect(parseCheckoutMaxTickets('<input max="5" name="free_night">')).toBe(5);
    expect(parseCheckoutMaxTickets('<input name="other">')).toBeNull();
  });
});
