// The PNG renderer of the clock dial for the bot: resvg compiled to WebAssembly (no native binaries, no fonts needed:
// the numerals of the dial are paths). Initialised once per process; a failure leaves the bot on its text fallback.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { Resvg, initWasm } from '@resvg/resvg-wasm';
import type { ClockImageRenderer } from '../contracts';

/** The wasm binary of the package: its exported subpath, else next to its entry point. */
function wasmPath(): string {
  const require = createRequire(import.meta.url);
  try {
    return require.resolve('@resvg/resvg-wasm/index_bg.wasm');
  } catch {
    return join(dirname(require.resolve('@resvg/resvg-wasm')), 'index_bg.wasm');
  }
}

let ready: Promise<void> | null = null;

/** Loads the WebAssembly module (once; a second call shares the first one) and returns the renderer. Rejects when it cannot. */
export async function createClockImageRenderer(): Promise<ClockImageRenderer> {
  ready ??= initWasm(readFileSync(wasmPath())).catch((error: unknown) => {
    ready = null;
    throw error;
  });
  await ready;
  return {
    render(svg) {
      return new Resvg(svg, { fitTo: { mode: 'width', value: 512 }, background: '#ffffff' }).render().asPng();
    },
  };
}
