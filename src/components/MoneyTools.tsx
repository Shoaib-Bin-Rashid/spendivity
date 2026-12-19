import {dayInZone} from '@/domain/calendar';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import { evaluatePost } from '@/domain/calculator';
import { formatMinor, isoTimestampToLocalDate, parseAmountToMinor } from '@/domain/money';
import {
  advance,
  recurringDraft,
  outstanding,
  PlanningSchema,
  settle,
  type Plan,
  type Rule,
} from '@/domain/planning';
import { generateUuidV4, type Wallet } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

interface ToolProps {
  section: 'Goals' | 'Templates' | 'Recurring payments' | 'Debt and lending';
  onClose: () => void;
  onLoad: (expression: string) => void;
}

const kinds = {
  Goals: 'goal',
  Templates: 'template',
  'Recurring payments': 'rule',
  'Debt and lending': 'debt',
} satisfies Record<ToolProps['section'], Plan['kind']>;

function decimal(minor: number) {
  return formatMinor(minor, 'BDT', { includeCurrency: false, hideZeroDecimals: true }).replace(
    /,/g,
    '',
  );
}

function amountOf(input: string, allowZero = false) {
  const value = input.includes(',') ? null : parseAmountToMinor(input);
  if (value === null || (!allowZero && value === 0))
    throw new Error('Enter a valid amount with up to two decimal places.');
  return value;
}

export function MoneyTools(props: ToolProps) {
  const { user, activeWallet } = useSpendly();
  const theme = useSpendlyTheme();
  if (!activeWallet)
    return <Text style={{ color: theme.textPrimary }}>Select a wallet first.</Text>;
  const storageKey = [
    'plans_v1',
    user?.id ?? 'guest',
    activeWallet.id,
    activeWallet.currencyCode,
    kinds[props.section],
  ].join('_');
  return <Workspace key={storageKey} {...props} storageKey={storageKey} wallet={activeWallet} />;
}

function Workspace({
  section,
  onLoad,
  onClose,
  storageKey,
  wallet,
}: ToolProps & { storageKey: string; wallet: Wallet }) {
  const theme = useSpendlyTheme();
  const { todayIso, addTransaction } = useSpendly();
  const kind = kinds[section];
  const [rows, setRows] = useState<Plan[] | null>(null);
  const snapshot = useRef<string | null>(null);
  const lock = useRef(false);
  const postId=useRef(generateUuidV4());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIso);
  const [end, setEnd] = useState('');
  const [saved, setSaved] = useState('0');
  const [incoming, setIncoming] = useState(false);
  const [monthly, setMonthly] = useState(true);
  const [payment, setPayment] = useState('');
  const [confirm, setConfirm] = useState('');
  const [paying, setPaying] = useState('');

  useEffect(() => {
    let active = true;
    void getSyncMeta(storageKey)
      .then((raw) => {
        if (!active) return;
        const plans = PlanningSchema.parse(JSON.parse(raw ?? '[]'));
        if (plans.some((plan) => plan.kind !== kind)) throw new Error();
        snapshot.current = raw;
        setRows(plans);
      })
      .catch(() => {
        if (active) setError('Could not read local plans. Close and reopen to retry.');
      });
    return () => {
      active = false;
    };
  }, [storageKey, kind]);

  const money = (n: number) => formatMinor(n, wallet.currencyCode, { hideZeroDecimals: true });
  function begin(row?: Plan) {
    setError('');
    postId.current=generateUuidV4();
    setName(row?.name ?? '');
    setAmount(row?.kind === 'template' ? row.expression : row ? decimal(row.amount) : '');
    setDate(row?.kind === 'rule' ? row.start : row && 'due' in row ? row.due : todayIso);
    setEnd(row?.kind === 'rule' ? row.end : '');
    setSaved(row?.kind === 'goal' ? decimal(row.saved) : '0');
    setIncoming(row?.kind === 'rule' && row.direction === 'income');
    setMonthly(row?.kind !== 'rule' || row.frequency === 'monthly');
    setConfirm('');
    setPaying('');
    setEditing(row ?? 'new');
  }

  async function write(change: () => Plan[], occurrence?:Rule) {
    if (lock.current || !rows) return;
    lock.current = true;

    setBusy(true);
    setError('');
    try {
      if ((await getSyncMeta(storageKey)) !== snapshot.current)
        throw new Error('Plans changed. Reopen to refresh.');
      const parsed = PlanningSchema.safeParse(await change());
      if (!parsed.success)
        throw new Error(
          'Check the name, amounts and calendar dates. End must follow start or match it.',
        );
      const raw = JSON.stringify(parsed.data);
      const plan={key:storageKey,value:raw,expected:snapshot.current};
      const first=parsed.data[0];
      if(occurrence){
        await addTransaction({...recurringDraft(occurrence,wallet.id,new Date(),wallet.timeZone),plan});
      }else if(first?.kind==='debt'&&parsed.data.length>=rows.length){
        const previous=rows.find(r=>r.id===first.id);
        const borrowed=first.direction==='borrowed';
        const payment=first.payments.at(-1);
        const isOpening=!previous;
        const direction=isOpening?(borrowed?'Borrow':'Lend'):(borrowed?'Repay':'Recover');
        await addTransaction({draftId:isOpening?first.id:postId.current,plan,walletId:wallet.id,
          type:borrowed===isOpening?'income':'expense',amountMinor:payment?.amount??first.amount,
          category:'Principal · '+direction,note:first.name});
      }else await setSyncMeta(storageKey, raw, snapshot.current);
      snapshot.current = raw;
      setRows(parsed.data);
      setEditing(null);
      setPaying('');
      setConfirm('');
    } catch (err) {
      setError(err instanceof Error && err.constructor===Error ? err.message : 'Could not confirm. Reopen and check History before retrying.');
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  function replace(next: Plan) {
    return [next, ...(rows ?? []).filter((plan) => plan.id !== next.id)];
  }

  function submit(): Plan[] {
    const old = editing === 'new' ? null : editing;
    const id = old?.id ?? postId.current;
    if (kind === 'template') {
      const result = evaluatePost(amount);
      if (!result.ok) throw new Error('Enter a valid positive calculation.');
      return replace({
        id,
        name,
        kind,
        expression: result.cleanedExpression,
        amount: result.minor,
      });
    }
    const common = { id, name, amount: amountOf(amount) };
    if (kind === 'goal')
      return replace({ ...common, kind, due: date, saved: amountOf(saved, true) });
    if (kind === 'debt')
      return replace({
        ...common,
        kind,
        due: date,
        direction: incoming ? 'borrowed' : 'lent',
        payments: [],
      });
    if (date < dayInZone(wallet.createdAt,wallet.timeZone))
      throw new Error('Start on or after wallet creation.');
    return replace({
      ...common,
      kind,
      start: date,
      end,
      direction: incoming ? 'income' : 'expense',
      frequency: monthly ? 'monthly' : 'weekly',
      paused: old?.kind === 'rule' && old.paused,
      index: old?.kind === 'rule' ? old.index : 0,
    });
  }

  const primary = { color: theme.textPrimary };
  const secondary = { color: theme.textSecondary };
  const group = {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  } satisfies import('react-native').ViewStyle;
  function button(title: string, action: () => void, selected = false, choice = false) {
    return (
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ disabled: busy, selected: choice ? selected : undefined }}
        disabled={busy}
        onPress={action}
        style={{
          minHeight: 48,
          minWidth: 48,
          justifyContent: 'center',
          paddingHorizontal: 14,
          borderRadius: 16,
          backgroundColor: selected ? '#A4F2BF' : theme.keyBg,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text style={{ fontWeight: '600', color: selected ? '#101713' : theme.textPrimary }}>
          {title}
        </Text>
      </Pressable>
    );
  }
  function field(label: string, value: string, change: (s: string) => void, maxLength = 24) {
    return (
      <View style={{ gap: 4 }}>
        <Text style={secondary}>{label}</Text>
        <TextInput
          accessibilityLabel={label}
          value={value}
          onChangeText={change}
          maxLength={maxLength}
          editable={!busy}
          style={{
            ...primary,
            minHeight: 48,
            padding: 12,
            borderRadius: 12,
            backgroundColor: theme.keyBg,
          }}
        />
      </View>
    );
  }
  const anchorLocked = editing && editing !== 'new' && editing.kind === 'rule' && editing.index > 0;

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ ...primary, fontSize: 20, fontWeight: '700' }}>
        {section} · {wallet.name}
      </Text>
      <Text style={secondary}>
        {wallet.currencyCode} · Plans stay on this device.{' '}
        {kind === 'debt'
          ? 'Saving a loan or settlement changes cash once. Principal stays outside spending and income.'
          : kind === 'rule'
            ? 'Check here for payments due. Confirm each posting manually.'
            : kind === 'goal'
              ? 'Updating progress does not move money.'
              : 'Load a calculation and choose Income or Spend.'}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={{ color: theme.expense }}>
          {error}
        </Text>
      )}
      {!rows ? (
        !error && <Text style={primary}>Loading…</Text>
      ) : editing ? (
        <>
          {field(kind === 'debt' ? 'Person alias' : 'Name', name, setName, 60)}
          {field(
            kind === 'template' ? 'Calculation' : kind === 'goal' ? 'Target' : 'Amount',
            amount,
            setAmount,
            kind === 'template' ? 120 : 24,
          )}
          {kind === 'goal' && field('Saved so far', saved, setSaved)}
          {(kind === 'debt' || kind === 'rule') && (
            <View style={group}>
              {button(
                kind === 'debt' ? 'Lent' : 'Expense',
                () => setIncoming(false),
                !incoming,
                true,
              )}
              {button(
                kind === 'debt' ? 'Borrowed' : 'Income',
                () => setIncoming(true),
                incoming,
                true,
              )}
            </View>
          )}
          {kind === 'rule' && !anchorLocked && (
            <View style={group}>
              {button('Weekly', () => setMonthly(false), !monthly, true)}
              {button('Monthly', () => setMonthly(true), monthly, true)}
            </View>
          )}
          {kind !== 'template' &&
            !anchorLocked &&
            field(kind === 'rule' ? 'Start (YYYY-MM-DD)' : 'Due (YYYY-MM-DD)', date, setDate, 10)}
          {anchorLocked && (
            <Text style={secondary}>
              Started {date} · {monthly ? 'Monthly' : 'Weekly'}. Create a new schedule to change the
              interval.
            </Text>
          )}
          {kind === 'rule' && field('Optional end (YYYY-MM-DD)', end, setEnd, 10)}
          <View style={group}>
            {button('Cancel', () => {
              setEditing(null);
              setError('');
            })}
            {button('Save', () => void write(submit), true)}
          </View>
        </>
      ) : (
        <>
          <View style={group}>
            {button(
              'Add ' + { goal: 'goal', rule: 'schedule', debt: 'loan', template: 'template' }[kind],
              () => begin(),
              true,
            )}
            {button('Close', onClose)}
          </View>
          {!rows.length && <Text style={secondary}>Nothing saved for this wallet yet.</Text>}
          {rows.map((row) => {
            const due = row.kind === 'rule' ? advance(row) : null;
            return (
              <View
                key={row.id}
                style={{
                  gap: 8,
                  borderTopWidth: 1,
                  borderColor: theme.border,
                  paddingVertical: 12,
                }}
              >
                <Text style={{ ...primary, fontSize: 17, fontWeight: '600' }}>
                  {row.name} · {money(row.amount)}
                </Text>
                {row.kind === 'goal' && (
                  <Text style={secondary}>
                    {money(row.saved)} saved ·{' '}
                    {row.saved >= row.amount ? 'Reached' : money(row.amount - row.saved) + ' left'}{' '}
                    · Due {row.due}
                  </Text>
                )}
                {row.kind === 'template' && (
                  <>
                    <Text style={secondary}>{row.expression}</Text>
                    {button('Load calculation', () => onLoad(row.expression))}
                  </>
                )}
                {row.kind === 'rule' && (
                  <>
                    <Text style={secondary}>
                      {row.direction} · {row.frequency} ·{' '}
                      {row.paused ? 'Paused' : due ? 'Next ' + due : 'Ended'}
                    </Text>
                    {due && (
                      <View style={group}>
                        {button(
                          row.paused ? 'Resume' : 'Pause',
                          () => void write(() => replace({ ...row, paused: !row.paused })),
                        )}
                        {!row.paused && (
                          <>
                            {button(
                              'Skip ' + due,
                              () => void write(() => replace({ ...row, index: row.index + 1 })),
                            )}
                            {due <= todayIso &&
                              button(
                                'Confirm ' + row.direction + ' ' + money(row.amount),
                                () => void write(() => replace({...row,index:row.index+1}),row),
                                true,
                              )}
                          </>
                        )}
                      </View>
                    )}
                  </>
                )}
                {row.kind === 'debt' && (
                  <>
                    <Text style={secondary}>
                      {row.direction} · {money(outstanding(row))} outstanding · Due {row.due}
                    </Text>
                    {row.payments.map((entry, i) => (
                      <Text key={i} style={secondary}>
                        {entry.date} · {money(entry.amount)} settled
                      </Text>
                    ))}
                    {outstanding(row) > 0 &&
                      (paying === row.id ? (
                        <>
                          {field('Payment', payment, setPayment)}
                          {button(
                            'Confirm settlement',
                            () =>
                              void write(() => replace(settle(row, amountOf(payment), todayIso))),
                            true,
                          )}
                        </>
                      ) : (
                        button(
                          row.direction === 'lent' ? 'Record recovery' : 'Record repayment',
                          () => {
                            postId.current=generateUuidV4();
                            setPaying(row.id);
                            setPayment('');
                          },
                        )
                      ))}
                  </>
                )}
                <View style={group}>
                  {row.kind !== 'debt' && button('Edit', () => begin(row))}
                  {row.kind==='debt'&&outstanding(row)>0 ? null : confirm === row.id ? (
                    <>
                      {button('Keep', () => setConfirm(''))}
                      {button(
                        'Confirm removal',
                        () => void write(() => rows.filter((item) => item.id !== row.id)),
                      )}
                    </>
                  ) : (
                    button('Remove', () => setConfirm(row.id))
                  )}
                </View>
              </View>
            );
          })}
        </>
      )}
    </View>
  );
}
