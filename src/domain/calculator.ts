import { MAX_SAFE_MINOR } from './money';

export type CalcOperator = '+' | '-' | '*' | '/';
export type CalcToken =
  | '0'
  | '1'
  | '2'
  | '3'
  | '4'
  | '5'
  | '6'
  | '7'
  | '8'
  | '9'
  | '.'
  | CalcOperator
  | 'BACKSPACE'
  | 'CLEAR';

export type CalcEvalResult =
  | { ok: true; minor: number; hasOperator: boolean; cleanedExpression: string }
  | {
      ok: false;
      error: 'empty' | 'invalid' | 'divide_by_zero' | 'non_positive' | 'overflow';
    };

const MAX_EXPRESSION_LENGTH = 120;
const SCALE = 10n ** 12n;

function isOperator(ch: string): ch is CalcOperator {
  return ch === '+' || ch === '-' || ch === '*' || ch === '/';
}

function normalizeExpression(expr: string): string {
  return expr
    .replace(/[\u09e6-\u09ef]/g, digit => String(digit.charCodeAt(0) - 0x09e6))
    .replace(/\s+/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-');
}

function gcdBigInt(a: bigint, b: bigint): bigint {
  let x = a < 0n ? -a : a;
  let y = b < 0n ? -b : b;
  while (y !== 0n) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x === 0n ? 1n : x;
}

/**
 * Pure input state machine for the calculator keypad.
 * Keeps the expression clean: no duplicate operators, no invalid decimals,
 * and max 2 decimal digits per number segment.
 */
export function appendCalculatorToken(current: string, token: CalcToken, precision = 2): string {
  const expr = normalizeExpression(current);

  if (token === 'CLEAR') {
    return '';
  }

  if (token === 'BACKSPACE') {
    return expr.slice(0, -1);
  }

  if (expr.length >= MAX_EXPRESSION_LENGTH && !(isOperator(token) && (isOperator(expr.slice(-1)) || expr.endsWith('.')))) {
    return expr;
  }

  const lastChar = expr.slice(-1);

  if (isOperator(token)) {
    if (expr.length === 0) {
      return '';
    }
    if (isOperator(lastChar)) {
      return `${expr.slice(0, -1)}${token}`;
    }
    if (lastChar === '.') {
      return `${expr.slice(0, -1)}${token}`;
    }
    return `${expr}${token}`;
  }

  const segments = expr.split(/[+\-*/]/);
  const activeSegment = segments[segments.length - 1] ?? '';

  if (token === '.') {
    if (activeSegment.includes('.')) {
      return expr;
    }
    if (activeSegment.length === 0) {
      return expr.length + 2 > MAX_EXPRESSION_LENGTH ? expr : `${expr}0.`;
    }
    return `${expr}.`;
  }

  const dotIdx = activeSegment.indexOf('.');
  if (dotIdx !== -1 && activeSegment.length - dotIdx - 1 >= precision) {
    return expr;
  }

  if (activeSegment === '0') {
    return `${expr.slice(0, -1)}${token}`;
  }

  return `${expr}${token}`;
}

export function formatExpressionForDisplay(expr: string): string {
  const normalized = normalizeExpression(expr);
  if (!normalized) {
    return '0';
  }
  return normalized
    .replace(/\+/g, ' + ')
    .replace(/-/g, ' - ')
    .replace(/\*/g, ' x ')
    .replace(/\//g, ' / ')
    .trim();
}

export function appendDraftToken(current: string, token: CalcToken) {
  return appendCalculatorToken(current, token, 12);
}

function parseOperand(text: string): bigint | null {
  if (!/^(?:\d+(?:\.\d{1,12})?|\.\d{1,12})$/.test(text)) return null;
  const [whole, fraction = ''] = text.split('.');
  return BigInt(whole || '0') * SCALE + BigInt(fraction.padEnd(12, '0'));
}

// The permissive legacy preview must never authorize a ledger write.
export function evaluatePost(raw: string): CalcEvalResult {
  if (raw.length > MAX_EXPRESSION_LENGTH) return {ok:false,error:'overflow'};
  if (/\s/.test(raw) || /[+*/.\-]$/.test(normalizeExpression(raw))) {
    return {ok:false,error:'invalid'};
  }
  return evaluateExpressionToMinor(raw);
}

/**
 * Evaluates a calculator expression into integer minor units using exact BigInt
 * rational arithmetic so chained * and / (e.g. 1/3*3) suffer zero precision loss.
 * Tolerates a trailing operator for smooth live previews.
 */
export function evaluateExpressionToMinor(rawExpr: string): CalcEvalResult {
  if (rawExpr.length > MAX_EXPRESSION_LENGTH) return {ok:false,error:'overflow'};
  let expr = normalizeExpression(rawExpr);
  if (!expr) {
    return { ok: false, error: 'empty' };
  }

  while (expr.length > 0 && (isOperator(expr.slice(-1)) || expr.slice(-1) === '.')) {
    expr = expr.slice(0, -1);
  }
  if (!expr) {
    return { ok: false, error: 'empty' };
  }

  const tokens: Array<bigint | CalcOperator> = [];
  let numBuf = '';
  let hasOperator = false;

  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i] ?? '';
    if ((ch >= '0' && ch <= '9') || ch === '.') {
      numBuf += ch;
    } else if (isOperator(ch)) {
      if (!numBuf) {
        return { ok: false, error: 'invalid' };
      }
      const minor = parseOperand(numBuf);
      if (minor === null) {
        return { ok: false, error: 'invalid' };
      }
      tokens.push(BigInt(minor));
      tokens.push(ch);
      numBuf = '';
      hasOperator = true;
    } else {
      return { ok: false, error: 'invalid' };
    }
  }

  if (!numBuf) {
    return { ok: false, error: 'invalid' };
  }
  const finalNum = parseOperand(numBuf);
  if (finalNum === null) {
    return { ok: false, error: 'invalid' };
  }
  tokens.push(BigInt(finalNum));

  // Pass 1: resolve * and / using exact reduced BigInt rationals (scaled to twelve decimals)
  interface Rational {
    num: bigint;
    den: bigint;
  }

  const reduce = (num: bigint, den: bigint): Rational => {
    const g = gcdBigInt(num, den);
    const sign = den < 0n ? -1n : 1n;
    return { num: (num / g) * sign, den: (den / g) * sign };
  };

  const additiveTokens: Array<Rational | '+' | '-'> = [];
  const first = tokens[0];
  if (typeof first !== 'bigint') {
    return { ok: false, error: 'invalid' };
  }
  let acc: Rational = { num: first, den: 1n };

  for (let i = 1; i < tokens.length; i += 2) {
    const op = tokens[i];
    const rhs = tokens[i + 1];
    if (typeof op !== 'string' || typeof rhs !== 'bigint') {
      return { ok: false, error: 'invalid' };
    }

    if (op === '*') {
      acc = reduce(acc.num * rhs, acc.den * SCALE);
    } else if (op === '/') {
      if (rhs === 0n) {
        return { ok: false, error: 'divide_by_zero' };
      }
      acc = reduce(acc.num * SCALE, acc.den * rhs);
    } else if (op === '+' || op === '-') {
      additiveTokens.push(acc);
      additiveTokens.push(op);
      acc = { num: rhs, den: 1n };
    } else {
      return { ok: false, error: 'invalid' };
    }
  }
  additiveTokens.push(acc);

  // Pass 2: resolve + and - in exact rational form
  const startRat = additiveTokens[0];
  if (!startRat || typeof startRat === 'string') {
    return { ok: false, error: 'invalid' };
  }
  let total: Rational = startRat;

  for (let i = 1; i < additiveTokens.length; i += 2) {
    const op = additiveTokens[i];
    const rhs = additiveTokens[i + 1];
    if (!rhs || typeof rhs === 'string') {
      return { ok: false, error: 'invalid' };
    }
    if (op === '+') {
      total = reduce(total.num * rhs.den + rhs.num * total.den, total.den * rhs.den);
    } else if (op === '-') {
      total = reduce(total.num * rhs.den - rhs.num * total.den, total.den * rhs.den);
    }
  }

  // Round half-up to nearest minor unit once at the very end
  const isNeg = total.num < 0n;
  const absNum = isNeg ? -total.num : total.num;
  const denominator = total.den * SCALE;
  const roundedBig = (absNum * 200n + denominator) / (denominator * 2n);
  const signedBig = isNeg ? -roundedBig : roundedBig;

  if (signedBig <= 0n) {
    return { ok: false, error: 'non_positive' };
  }
  if (signedBig > BigInt(MAX_SAFE_MINOR)) {
    return { ok: false, error: 'overflow' };
  }

  return {
    ok: true,
    minor: Number(signedBig),
    hasOperator,
    cleanedExpression: expr,
  };
}
