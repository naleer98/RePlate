// @vitest-environment jsdom
import React from 'react';
import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import '@testing-library/jest-dom/vitest';
import VoiceMarkdown, { markdownToSpeech } from '../src/components/VoiceMarkdown';

const reply = '## Food available\n\n**Fresh rice** and *tea*. தமிழ் සිංහල\n\n- Rice\n- Tea\n\n1. Choose food\n2. Request pickup';

describe('Voice assistant Markdown', () => {
  it('renders semantic Markdown and mixed-script text', () => {
    render(<VoiceMarkdown text={reply} />);

    expect(screen.getByRole('heading', { name: 'Food available' })).toBeInTheDocument();
    expect(screen.getByText('Fresh rice').tagName).toBe('STRONG');
    expect(screen.getByText('tea').tagName).toBe('EM');
    expect(screen.getByText(/தமிழ் සිංහල/)).toBeInTheDocument();
    const [bullets, steps] = screen.getAllByRole('list');
    expect(bullets.tagName).toBe('UL');
    expect(steps.tagName).toBe('OL');
    expect(within(steps).getAllByRole('listitem')).toHaveLength(2);
  });

  it('reads formatting as plain speech and omits embedded HTML', () => {
    const withHtml = `${reply}\n\n<button>Unexpected control</button>`;
    render(<VoiceMarkdown text={withHtml} />);

    expect(screen.queryByRole('button')).not.toBeInTheDocument();
    expect(markdownToSpeech(withHtml)).toBe(
      'Food available\nFresh rice and tea. தமிழ் සිංහල\nRice\nTea\nChoose food\nRequest pickup',
    );
  });
});
