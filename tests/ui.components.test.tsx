// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom/vitest';
import '../src/i18n';
import { SplashScreen, SPLASH_SESSION_KEY } from '../src/components/SplashScreen';
import { AppProvider } from '../src/contexts/AppContext';

describe('SplashScreen & Trilingual UI Tests', () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    global.fetch = vi.fn(() =>
      Promise.resolve({
        ok: true,
        headers: new Headers({ 'content-type': 'application/json' }),
        json: async () => ({
          ok: true,
          geminiConfigured: false,
          firebaseConfigured: false,
          mapsConfigured: false,
        }),
      } as Response)
    );
  });

  it('renders original RePlate logo, Skip, Get Started, and switches to Tamil and Sinhala', async () => {
    const onComplete = vi.fn();
    await act(async () => {
      render(
        <AppProvider>
          <SplashScreen onComplete={onComplete} />
        </AppProvider>
      );
    });

    expect(screen.getByAltText('RePlate — Less Waste. Less Hunger.')).toBeInTheDocument();
    expect(screen.getByText('Skip')).toBeInTheDocument();
    expect(screen.getByText('Get Started')).toBeInTheDocument();

    // Switch to Tamil
    fireEvent.click(screen.getByText('தமிழ்'));
    expect(screen.getByText('தவிர்க்கவும்')).toBeInTheDocument();
    expect(screen.getByText('ஆரம்பிக்கலாம்')).toBeInTheDocument();

    // Switch to Sinhala
    fireEvent.click(screen.getByText('සිංහල'));
    expect(screen.getByText('මඟ හරින්න')).toBeInTheDocument();
    expect(screen.getByText('ආරම්භ කරන්න')).toBeInTheDocument();

    // Click Get Started -> saves sessionStorage
    fireEvent.click(screen.getByText('ආරම්භ කරන්න'));
    expect(sessionStorage.getItem(SPLASH_SESSION_KEY)).toBe('1');
  });
});
