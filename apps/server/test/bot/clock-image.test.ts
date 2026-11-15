// The real PNG renderer of the bot's dial: resvg as WebAssembly, no native binaries, no fonts.
import { clockSvg } from '@words/core';
import { describe, expect, it } from 'vitest';
import { createClockImageRenderer } from '../../src/bot/clock-image';

describe('clock image renderer', () => {
  it('renders the dial of 11:45 to a PNG', async () => {
    const renderer = await createClockImageRenderer();
    const png = renderer.render(clockSvg(11, 45, { size: 512 }));
    expect([...png.slice(0, 4)]).toEqual([0x89, 0x50, 0x4e, 0x47]);
    expect(png.length).toBeGreaterThan(1000);
  });

  it('initialises the WebAssembly once: a second renderer works too', async () => {
    const first = await createClockImageRenderer();
    const second = await createClockImageRenderer();
    expect(second.render(clockSvg(3, 0)).length).toBeGreaterThan(1000);
    expect(first.render(clockSvg(0, 30)).length).toBeGreaterThan(1000);
  });
});
