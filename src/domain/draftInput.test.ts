import { describe, expect, it, vi } from 'vitest';
import { evaluatePost, type CalcToken } from './calculator';
import { DraftCommit, DraftInput } from './posting';

function fixture() {
  const commit = new DraftCommit();
  const input = new DraftInput(commit);
  // A single callback remains valid during the whole burst, as with native
  // touch and web keyboard events received before React renders again.
  const onPress = (token: CalcToken) => input.key(token);
  return { commit, input, onPress };
}

describe('calculator event-time draft', () => {
  it('preserves every rapid digit in order without a render between key events', () => {
    const { input, onPress } = fixture();
    const staleRender = input.read();
    for (const key of ['1', '2', '3', '4', '5'] as const) onPress(key);
    expect(staleRender).toEqual({ expression: '', limited: false });
    expect(input.read()).toEqual({ expression: '12345', limited: false });
  });

  it.each([
    [['5', '0', '0', '/', '5'], '500/5', 10_000],
    [['1', '2', '.', '5', '+', '7', '.', '2', '5'], '12.5+7.25', 1_975],
    [['9', '9', '9', 'BACKSPACE', '+', '1'], '99+1', 10_000],
    [['9', '9', 'CLEAR', '1', '0', '0'], '100', 10_000],
  ] as const)('preserves batched decimal, operator, backspace and clear input', (keys, expression, minor) => {
    const { input, onPress } = fixture();
    for (const key of keys) onPress(key);
    expect(input.read()).toEqual({ expression, limited: false });
    expect(evaluatePost(input.read().expression)).toMatchObject({ ok: true, minor });
  });

  it('posts the exact amount when Spend immediately follows the final digit', async () => {
    const { input, commit, onPress } = fixture();
    const write = vi.fn(async (_id: string, minor: number) => minor);
    const observedRender = input.read();
    for (const key of ['4', '3', '1'] as const) onPress(key);
    expect(observedRender.expression).toBe('');
    const first = commit.post(input.read().expression, 'expense', write);
    const duplicate = commit.post(input.read().expression, 'expense', write);
    expect(await first).toBe(43_100);
    expect(await duplicate).toBeUndefined();
    expect(write).toHaveBeenCalledTimes(1);
  });

  it('keeps the posting limit and correction synchronized in a burst', async () => {
    const { input, commit, onPress } = fixture();
    const write = vi.fn(async (_id: string, minor: number) => minor);
    input.write('1.' + '1'.repeat(12));
    onPress('2');
    expect(input.read().limited).toBe(true);
    expect(await commit.post(input.read().expression, 'expense', write)).toBeUndefined();
    expect(write).not.toHaveBeenCalled();
    onPress('BACKSPACE');
    expect(input.read().limited).toBe(false);
    expect(await commit.post(input.read().expression, 'expense', write)).toBe(111);
  });

  it('works after an external template load and a subsequent edit', () => {
    const { input, commit, onPress } = fixture();
    onPress('9');
    input.write('12.5');
    commit.reset();
    input.setLimited(false);
    onPress('6');
    expect(input.read()).toEqual({ expression: '12.56', limited: false });
  });
});
