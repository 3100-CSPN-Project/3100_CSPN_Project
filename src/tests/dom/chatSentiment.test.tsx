import { test, expect } from '@jest/globals';
import { render, screen } from '@testing-library/react';
import { getMood, shouldFlag } from '../../lib/chatSentiment';
import ChatTextBox from '../../components/ChatTextBox';

test('comments get the right mood', () => {
  expect(getMood('What a great game, love this team!')).toBe('positive');
  expect(getMood('This bullpen is terrible')).toBe('negative');
  expect(getMood('not good')).toBe('negative');
  expect(getMood('Top of the 5th now')).toBe('neutral');
});

test('baseball words are understood', () => {
  expect(getMood('walk-off homer, LFG')).toBe('positive');
  expect(getMood('another blown save, they choked')).toBe('negative');
});

test('very negative comments are flagged', () => {
  expect(shouldFlag('you are trash and the worst, I hate you')).toBe(true);
  expect(shouldFlag('This bullpen is terrible')).toBe(false);
  expect(shouldFlag('great game!')).toBe(false);
});

test('chat comments show their mood', () => {
  render(<ChatTextBox author="vishal" body="great game!" />);
  expect(screen.getByText('positive')).toBeInTheDocument();
});
