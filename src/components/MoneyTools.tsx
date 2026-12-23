import {dayInZone} from '@/domain/calendar';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, Text, TextInput, View } from 'react-native';
import { getSyncMeta, setSyncMeta } from '@/data/sqlite';
import { useCatalog } from '@/components/CategoryEditor';
import { armGoalReminder, progressGoalReminder } from '@/domain/reminders';
import { CustomReminders } from './CustomReminders';
import { isReserved } from '@/domain/effects';
import { selectRecentEligibleEntries } from '@/domain/rev7';
import { formatMinor, isoTimestampToLocalDate, parseAmountToMinor } from '@/domain/money';
import {
  advance,
  recurringDraft,
  outstanding,
  PlanningSchema,
  settle,
  type Plan,
  type Rule,
  makeTemplate, templateDraft, type TemplateDraft,
} from '@/domain/planning';
import { generateUuidV4, type Wallet } from '@/domain/types';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';

interface ToolProps {
  section: 'Goals' | 'Templates' | 'Recurring payments' | 'Lend & Borrow';
  onClose: () => void;
  onLoad: (draft: TemplateDraft) => void;
}

const kinds = {
  Goals: 'goal',
  Templates: 'template',
  'Recurring payments': 'rule',
  'Lend & Borrow': 'debt',
} satisfies Record<ToolProps['section'], Plan['kind']>;

function dueReminderLabel(dueIso: string, todayIso: string): { text: string; urgent: boolean } | null {
  const dueMs = Date.parse(dueIso + 'T00:00:00Z');
  const todayMs = Date.parse(todayIso + 'T00:00:00Z');
  if (!Number.isFinite(dueMs) || !Number.isFinite(todayMs)) return null;
  const diffDays = Math.round((dueMs - todayMs) / 86_400_000);
  if (diffDays < 0) return { text: `Overdue by ${Math.abs(diffDays)}d`, urgent: true };
  if (diffDays === 0) return { text: 'Due today', urgent: true };
  if (diffDays <= 7) return { text: `Due in ${diffDays}d`, urgent: false };
  return { text: `Due ${dueIso}`, urgent: false };
}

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
  const { user, activeWallet, wallets } = useSpendly();
  const theme = useSpendlyTheme();
  const [templateWalletId,setTemplateWalletId]=useState(activeWallet?.id);
  const validWallets=wallets.filter(w=>!w.archived&&!w.deletedAt&&w.userId===(user?.id??null));
  const chosen=props.section==='Templates'?(validWallets.find(w=>w.id===templateWalletId)??activeWallet):activeWallet;
  if (!chosen)
    return <Text style={{ color: theme.textPrimary }}>Select a wallet first.</Text>;
  const storageKey = [
    'plans_v1',
    user?.id ?? 'guest',
    chosen.id,
    chosen.currencyCode,
    kinds[props.section],
  ].join('_');
  return <View style={{gap:8}}>
    {props.section==='Templates' && <View style={{flexDirection:'row',flexWrap:'wrap',gap:6}}>
      {validWallets.map(w=><Pressable key={w.id} accessibilityRole="button" accessibilityState={{selected:w.id===chosen.id}} onPress={()=>setTemplateWalletId(w.id)}
      style={{padding:10,borderRadius:10,backgroundColor:w.id===chosen.id?theme.accent:theme.keyBg}}>
      <Text style={{color:w.id===chosen.id?theme.onAccent:theme.textPrimary,fontWeight:'600'}}>{w.name}</Text></Pressable>)}
    </View>}
    <Workspace key={storageKey} {...props} storageKey={storageKey} wallet={chosen} />
  </View>;
}

function Workspace({
  section,
  onLoad,
  onClose,
  storageKey,
  wallet,
}: ToolProps & { storageKey: string; wallet: Wallet }) {
  const theme = useSpendlyTheme();
  const { todayIso, addTransaction, transactions, wallets } = useSpendly();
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
  const [templateFixed,setTemplateFixed]=useState(false);
  const [goalThreshold,setGoalThreshold]=useState('');
  const [editingReminder,setEditingReminder]=useState(false);
  const [templateCategory,setTemplateCategory]=useState('');
  const {expenseNames,incomeNames}=useCatalog();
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
    setIncoming((row?.kind === 'rule' || row?.kind === 'template') && row.direction === 'income');
    setTemplateFixed(row?.kind==='template' && row.amountMode!=='variable');
    setTemplateCategory(row?.kind==='template'?row.category??'':'');
    setGoalThreshold(row?.kind==='goal'&&row.reminder?decimal(row.reminder.threshold):'');
    setEditingReminder(false);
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
      return replace(makeTemplate({id,name,fixed:templateFixed,expression:amount,category:templateCategory,
        direction:incoming?'income':'expense'}));
    }
    const common = { id, name, amount: amountOf(amount) };
    if (kind === 'goal') {
      const nextSaved=amountOf(saved,true);
      const prev=old?.kind==='goal'?old:undefined;
      const reminder=editingReminder
        ? (goalThreshold.trim()?armGoalReminder(amountOf(goalThreshold),nextSaved,common.amount):undefined)
        : progressGoalReminder(prev?.reminder,prev?.saved??0,nextSaved,common.amount);
      return replace({...common,kind,due:date,saved:nextSaved,reminder});
    }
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
          backgroundColor: selected ? theme.accent : theme.keyBg,
          opacity: busy ? 0.6 : 1,
        }}
      >
        <Text style={{ fontWeight: '600', color: selected ? theme.onAccent : theme.textPrimary }}>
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
      {kind === 'debt' && rows && rows.length > 0 && (() => {
        let receivable = 0;
        let payable = 0;
        for (const r of rows) {
          if (r.kind !== 'debt') continue;
          const rem = outstanding(r);
          if (r.direction === 'lent') receivable += rem;
          else payable += rem;
        }
        return (
          <View
            style={{
              flexDirection: 'row',
              gap: 8,
              backgroundColor: theme.keyBg,
              borderRadius: 14,
              padding: 12,
            }}
          >
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                RECEIVABLE (LENT)
              </Text>
              <Text style={{ color: theme.income, fontSize: 15, fontWeight: '700', marginTop: 2 }}>
                {money(receivable)}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700' }}>
                PAYABLE (BORROWED)
              </Text>
              <Text style={{ color: theme.expense, fontSize: 15, fontWeight: '700', marginTop: 2 }}>
                {money(payable)}
              </Text>
            </View>
          </View>
        );
      })()}
      {/* SP-REC-01: Three newest eligible local Personal entries above Quick Templates */}
      {kind === 'template' && !editing && (() => {
        const recents = selectRecentEligibleEntries({
          transactions,
          wallets: wallets.filter(w=>w.userId===wallet.userId),
          mode: 'expense',
          limit: 3,
        });
        if (recents.length === 0) return null;
        return (
          <View style={{ gap: 6, marginBottom: 6 }}>
            <Text style={{ color: theme.textMuted, fontSize: 10.5, fontWeight: '700', letterSpacing: 0.5 }}>
              RECENT ({recents.length}) · OPEN A DRAFT
            </Text>
            {recents.map((tx) => {
              const w = wallets.find((item) => item.id === tx.walletId);
              const amtStr = decimal(tx.amountMinor);
              return (
                <Pressable
                  key={tx.id}
                  accessibilityRole="button"
                  onPress={() => {
                    onLoad({expression:'',walletId:tx.walletId,category:tx.category,direction:'expense',note:tx.note});
                  }}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    borderRadius: 12,
                    borderWidth: 1,
                    borderColor: theme.border,
                    backgroundColor: theme.surfaceElevated,
                    paddingHorizontal: 12,
                    paddingVertical: 9,
                  }}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: theme.textPrimary, fontSize: 13.5, fontWeight: '700' }}>
                      {tx.category || 'Expense'}{tx.note ? ` · ${tx.note}` : ''}
                    </Text>
                    <Text style={{ color: theme.textMuted, fontSize: 11.5 }}>
                      {w?.name ?? 'Wallet'}
                    </Text>
                  </View>
                  <Pressable accessibilityRole="button" accessibilityLabel={'Reuse amount '+amtStr}
                    onPress={event=>{event.stopPropagation();onLoad({expression:amtStr,walletId:tx.walletId,category:tx.category,direction:'expense',note:tx.note});}}
                    style={{backgroundColor:theme.keyBg,borderRadius:8,padding:8}}>
                    <Text style={{ color: theme.expense, fontSize: 13.5, fontWeight: '800' }}>
                      Reuse {formatMinor(tx.amountMinor, w?.currencyCode ?? wallet.currencyCode, { hideZeroDecimals: true })}
                    </Text>
                  </Pressable>
                </Pressable>
              );
            })}
          </View>
        );
      })()}
      {kind==='goal'&&!editing&&<CustomReminders wallet={wallet}/>}
      {!rows ? (
        !error && <Text style={primary}>Loading…</Text>
      ) : editing ? (
        <>
          {field(kind === 'debt' ? 'Person alias' : 'Name', name, setName, 60)}
          {kind==='template' ? <>
            <Text style={secondary}>Choose the draft type and category for {wallet.name}.</Text>
            <View style={group}>
              {button('Expense',()=>{setIncoming(false);setTemplateCategory('');},!incoming,true)}
              {button('Income',()=>{setIncoming(true);setTemplateCategory('');},incoming,true)}
            </View>
            <View style={group}>
              {(incoming?incomeNames:expenseNames).filter(c=>!isReserved(c)).map(c=>
                <React.Fragment key={c}>{button(c,()=>setTemplateCategory(c),templateCategory===c,true)}</React.Fragment>)}
            </View>
            <View style={group}>
              {button('Variable amount',()=>setTemplateFixed(false),!templateFixed,true)}
              {button('Fixed amount',()=>setTemplateFixed(true),templateFixed,true)}
            </View>
            {templateFixed ? field('Calculation',amount,setAmount,120) :
              <Text style={secondary}>Amount stays blank when you use this template.</Text>}
          </> : field(kind === 'goal' ? 'Target' : 'Amount',amount,setAmount,24)}
          {kind === 'goal' && <>
            {field('Saved so far', saved, setSaved)}
            <Text style={secondary}>Optional reminder when saved reaches an amount. In-app only.</Text>
            {editingReminder ? field('Reminder amount (blank cancels)',goalThreshold,setGoalThreshold) :
              button(goalThreshold?'Edit / re-arm reminder':'Set amount reminder',()=>setEditingReminder(true))}
          </>}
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
                  {row.name} · {row.kind==='template'&&row.amountMode==='variable'?'Variable amount':money(row.amount)}
                </Text>
                {row.kind === 'goal' && (
                  <>
                    <Text style={secondary}>
                      {money(row.saved)} saved ·{' '}
                      {row.saved >= row.amount ? 'Reached' : money(row.amount - row.saved) + ' left'}{' '}
                      · Due {row.due}
                    </Text>
                    {row.reminder && <Text accessibilityRole={row.reminder.state==='fired'?'alert':undefined}
                      style={{color:row.reminder.state==='fired'?theme.income:theme.textSecondary,fontWeight:'600'}}>
                      {row.reminder.state==='fired'?'Reminder: savings threshold reached!':row.reminder.state==='armed'?'Reminder armed':'Reminder acknowledged'} · {money(row.reminder.threshold)}
                    </Text>}
                    {row.reminder?.state==='fired'&&button('Acknowledge reminder',()=>void write(()=>replace({...row,reminder:{threshold:row.reminder!.threshold,state:'acknowledged'}})))}
                    {row.reminder&&button('Cancel reminder',()=>void write(()=>replace({...row,reminder:undefined})))}
                  </>
                )}
                {row.kind === 'template' && (
                  <>
                    <Text style={secondary}>{row.category??'Calculation'} · {wallet.name}{row.direction?' · '+row.direction:''}</Text>
                    {button('Open draft', () => onLoad(templateDraft(row,wallet.id)))}
                    {row.amountMode!=='variable'&&<Text style={secondary}>{row.expression} · editable</Text>}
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
                {row.kind === 'debt' && (() => {
                  const rem = outstanding(row);
                  const settled = row.amount - rem;
                  const reminder = rem > 0 ? dueReminderLabel(row.due, todayIso) : null;
                  return (
                    <>
                      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
                        <View
                          style={{
                            paddingHorizontal: 8,
                            paddingVertical: 3,
                            borderRadius: 999,
                            backgroundColor: row.direction === 'lent' ? '#10B98122' : '#EF444422',
                          }}
                        >
                          <Text
                            style={{
                              fontSize: 11.5,
                              fontWeight: '700',
                              color: row.direction === 'lent' ? theme.income : theme.expense,
                            }}
                          >
                            {row.direction === 'lent' ? 'Lent (Receivable)' : 'Borrowed (Payable)'}
                          </Text>
                        </View>
                        {reminder && (
                          <View
                            style={{
                              paddingHorizontal: 8,
                              paddingVertical: 3,
                              borderRadius: 999,
                              backgroundColor: reminder.urgent ? '#EF444422' : theme.keyBg,
                            }}
                          >
                            <Text
                              style={{
                                fontSize: 11.5,
                                fontWeight: '700',
                                color: reminder.urgent ? theme.expense : theme.textSecondary,
                              }}
                            >
                              {reminder.text}
                            </Text>
                          </View>
                        )}
                      </View>
                      <Text style={secondary}>
                        Outstanding: {money(rem)} · Paid: {money(settled)} · Due {row.due}
                      </Text>
                      {row.payments.length > 0 && (
                        <View style={{ gap: 2, paddingLeft: 8, borderLeftWidth: 2, borderColor: theme.border }}>
                          {row.payments.map((entry, i) => (
                            <Text key={i} style={secondary}>
                              {entry.date} · {money(entry.amount)} settled
                            </Text>
                          ))}
                        </View>
                      )}
                      {rem > 0 &&
                        (paying === row.id ? (
                          <>
                            {field('Partial or full amount', payment, setPayment)}
                            <View style={group}>
                              {button(
                                'Confirm settlement',
                                () =>
                                  void write(() => replace(settle(row, amountOf(payment), todayIso))),
                                true,
                              )}
                              {button('Cancel', () => {
                                setPaying('');
                                setPayment('');
                              })}
                            </View>
                          </>
                        ) : (
                          button(
                            row.direction === 'lent' ? 'Record recovery' : 'Record repayment',
                            () => {
                              postId.current = generateUuidV4();
                              setPaying(row.id);
                              setPayment('');
                            },
                          )
                        ))}
                    </>
                  );
                })()}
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
