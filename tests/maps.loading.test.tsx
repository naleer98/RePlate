// @vitest-environment jsdom
import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router-dom';
import { SriLankaMap } from '../src/components/SriLankaMap';

const scriptId = 'replate-gmaps-script';

beforeEach(() => vi.stubEnv('VITE_GOOGLE_MAPS_API_KEY', 'synthetic-browser-key'));

afterEach(() => {
  cleanup();
  document.getElementById(scriptId)?.remove();
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

function renderMap() {
  return render(<MemoryRouter><SriLankaMap donations={[]} /></MemoryRouter>);
}

it('initializes the current map when the script finishes after leaving and re-entering the map view', () => {
  renderMap().unmount();
  renderMap();
  const Map = vi.fn(function () {});
  vi.stubGlobal('google', { maps: { Map } });
  act(() => { document.getElementById(scriptId)!.dispatchEvent(new Event('load')); });
  expect(Map).toHaveBeenCalledTimes(1);
  expect(Map.mock.instances).toHaveLength(1);
});

it('shows the existing location directory if the Google Maps script fails', () => {
  renderMap();
  act(() => { document.getElementById(scriptId)!.dispatchEvent(new Event('error')); });
  expect(screen.getByRole('heading', { name: /location directory/i })).toBeTruthy();
});
