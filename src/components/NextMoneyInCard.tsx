import { addDaysToIsoDate, formatMinor, isValidCalendarIsoDate } from '@/domain/money';
import { computeUsableCashEstimate } from '@/domain/rev7';
import { fixedCostKey,fixedCostPayment,fixedCostRows,newFixedCost,walletCashWithReserves,type FixedCostRow } from '@/domain/fixedCosts';
import type { Wallet } from '@/domain/types';
import { listAllLocalTransactionsIncludingDeleted } from '@/data/sqlite';
import { useSpendly } from '@/store/SpendlyContext';
import { useSpendlyTheme } from '@/theme/tokens';
import { usePreferences } from '@/components/Preferences';
import { saveFixedCosts,useFixedCostPlans } from './useFixedCosts';
import { Ionicons } from '@expo/vector-icons';
import React, { useEffect,useMemo,useRef,useState } from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

interface Props {
  currencyCode: string;
  eligibleBalanceMinor: number;
  todayIso: string;
  scopeLabel: string;
  wallet:Wallet|undefined;
}

/** SP-BUD-01: Optional wallet-scoped, offline-persistent reserves. No ledger
 * change happens until an explicit settlement (or undo of a settlement). */
export function NextMoneyInCard(props:Props){
 return props.wallet?<Workspace key={fixedCostKey(props.wallet)} {...props} wallet={props.wallet}/>:null;
}

function Workspace({currencyCode,eligibleBalanceMinor,todayIso,scopeLabel,wallet}:Props&{wallet:Wallet}){
 const theme=useSpendlyTheme();
 const {value:{mask}}=usePreferences();
 const {transactions,addTransaction,deleteTransaction,undoDeleteTransaction,refreshLocal}=useSpendly();
 const plans=useFixedCostPlans([wallet]);
 const snapshot=plans.get(wallet.id)!;
 const settings=snapshot.settings;
 const [expanded,setExpanded]=useState(false);
 const defaultDate=addDaysToIsoDate(todayIso,10);
 const [nextDate,setNextDate]=useState(settings.nextDate??defaultDate);
 const [newLabel,setNewLabel]=useState('');
 const [newAmount,setNewAmount]=useState('');
 const [error,setError]=useState<string|null>(null);
 const [busy,setBusy]=useState(false);
 const lock=useRef(false);
 useEffect(()=>{if(snapshot.ready)setNextDate(settings.nextDate??defaultDate);},[snapshot.ready,settings.nextDate,defaultDate]);
 const reserves=useMemo(()=>fixedCostRows(settings,transactions,wallet.id),[settings,transactions,wallet.id]);
 const estimate=useMemo(()=>computeUsableCashEstimate({todayIso,nextMoneyInDate:isValidCalendarIsoDate(nextDate.trim())?nextDate.trim():null,eligibleBalanceMinor,obligations:reserves}),[todayIso,nextDate,eligibleBalanceMinor,reserves]);
 const display=estimate.status==='ok'?estimate:walletCashWithReserves(eligibleBalanceMinor,1,true,reserves);
 const money=(minor:number)=>mask?'••••':formatMinor(minor,currencyCode,{hideZeroDecimals:true});

 async function run(action:()=>Promise<void>){
   if(lock.current||!snapshot.ready)return;
   lock.current=true;setBusy(true);setError(null);
   try{await action();}catch(err){setError(err instanceof Error?err.message:'Could not save fixed cost.');}
   finally{lock.current=false;setBusy(false);}
 }
 function dateToSave(){const text=nextDate.trim();return isValidCalendarIsoDate(text)?text:settings.nextDate;}
 function persistDate(){
   const text=nextDate.trim();
   if(!isValidCalendarIsoDate(text)||settings.nextDate===text)return;
   void run(()=>saveFixedCosts(wallet,snapshot,{...settings,nextDate:text}));
 }
 function addReserve(){
   void run(async()=>{
     if(!newLabel.trim())throw Error('Enter a name for the upcoming bill (e.g. Rent).');
     const cost=newFixedCost(newLabel.trim(),newAmount);
     await saveFixedCosts(wallet,snapshot,{nextDate:dateToSave(),costs:[...settings.costs,cost]});
     setNewLabel('');setNewAmount('');
   });
 }
 function removeReserve(id:string){
   void run(()=>saveFixedCosts(wallet,snapshot,{nextDate:dateToSave(),costs:settings.costs.filter(cost=>cost.id!==id)}));
 }
 function settleReserve(cost:FixedCostRow){
   void run(async()=>{
     if(cost.paid){await deleteTransaction(cost.id);return;}
     // A soft-deleted payment is the same bill, not a second purchase. Restore
     // only the matching prior entry; a mismatched edit is never overwritten.
     const previous=(await listAllLocalTransactionsIncludingDeleted()).find(row=>row.id===cost.id&&row.userId===wallet.userId);
     if(previous){
       if(previous.type!=='expense'||previous.walletId!==wallet.id||previous.amountMinor!==cost.amountMinor)throw Error('The previous payment changed. Remove this fixed cost and add a corrected one.');
       if(previous.deletedAt)await undoDeleteTransaction(previous.id);
       else await refreshLocal();
       return;
     }
     await addTransaction(fixedCostPayment(cost,wallet.id));
   });
 }

  return (
    <View style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}>
      <Pressable
        accessibilityRole="button"
        onPress={() => setExpanded((prev) => !prev)}
        style={styles.headerRow}
      >
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={[styles.title, { color: theme.textPrimary }]}>Until next money-in</Text>
          <Text style={{ color: theme.textMuted, fontSize: 12 }}>
            {scopeLabel} · Estimate from current cash &amp; planned bills
          </Text>
        </View>
        <Ionicons
          name={expanded ? 'chevron-up' : 'chevron-down'}
          size={18}
          color={theme.textSecondary}
        />
      </Pressable>

      {/* Primary Cash & optional Usable Cash summary */}
      <View style={[styles.summaryBox, { backgroundColor: theme.surfaceElevated, borderColor: theme.border }]}>
        <View style={styles.metricRow}>
          <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '600' }}>Cash</Text>
          <Text style={{ color: theme.textPrimary, fontSize: 15, fontWeight: '800' }}>
            {money(eligibleBalanceMinor)}
          </Text>
        </View>
        {display.showSecondaryLine && (
          <View style={styles.metricRow}>
            <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
              Usable Cash (after reserves)
            </Text>
            <Text style={{ color: display.usableCashMinor < 0 ? theme.expense : theme.accent, fontSize: 15, fontWeight: '800' }}>
              {money(display.usableCashMinor)}
            </Text>
          </View>
        )}
        {estimate.status === 'ok' ? (
          <View style={styles.metricRow}>
            <Text style={{ color: theme.textSecondary, fontSize: 12.5, fontWeight: '600' }}>
              Daily estimate ({estimate.daysUntilMoneyIn}d)
            </Text>
            <Text style={{ color: theme.accent, fontSize: 15, fontWeight: '800' }}>
              {money(estimate.dailyBudgetMinor)}{mask?'':'/day'}
            </Text>
          </View>
        ) : (
          <Text style={{ color: theme.expense, fontSize: 12, fontWeight: '600' }}>
            {estimate.status === 'missing_date'
              ? 'Enter a valid expected money-in date (YYYY-MM-DD).'
              : 'Expected date reached — check if money arrived or update the date.'}
          </Text>
        )}
        {display.shortfallMinor > 0 && (
          <Text style={{ color: theme.expense, fontSize: 12, fontWeight: '700' }}>
            Shortfall: {money(display.shortfallMinor)}
          </Text>
        )}
      </View>

      {expanded && (
        <View style={{ gap: 10 }}>
          <View style={{ gap: 4 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Expected money-in date (excluded)
            </Text>
            <TextInput
              accessibilityLabel="Expected money-in date"
              value={nextDate}
              onChangeText={setNextDate}
              onEndEditing={persistDate}
              editable={!busy}
              placeholder="YYYY-MM-DD"
              placeholderTextColor={theme.textMuted}
              style={[styles.input, { color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
            />
          </View>

          <View style={{ gap: 6 }}>
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '600' }}>
              Fixed costs / unpaid essentials (optional)
            </Text>
            {reserves.map((r) => (
              <View
                key={r.id}
                style={[styles.reserveRow, { borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
              >
                <Pressable accessibilityRole="button" accessibilityLabel={r.paid?`Undo settlement ${r.label}`:`Settle ${r.label}`} disabled={busy||!snapshot.ready} onPress={() => settleReserve(r)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1 }}>
                  <Ionicons
                    name={r.paid ? 'checkbox' : 'square-outline'}
                    size={18}
                    color={r.paid ? theme.accent : theme.textMuted}
                  />
                  <Text style={{ color: r.paid ? theme.textMuted : theme.textPrimary, fontSize: 13.5, fontWeight: '600', textDecorationLine: r.paid ? 'line-through' : 'none' }}>
                    {r.label}
                  </Text>
                  <Text style={{color:theme.textMuted,fontSize:11}}>{r.paid?'Paid · Undo':'Settle'}</Text>
                </Pressable>
                <Text style={{ color: theme.textPrimary, fontSize: 13, fontWeight: '700' }}>
                  {money(r.amountMinor)}
                </Text>
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove fixed cost ${r.label}`} disabled={busy||!snapshot.ready} onPress={() => removeReserve(r.id)} hitSlop={8}>
                  <Ionicons name="trash-outline" size={16} color={theme.textMuted} />
                </Pressable>
              </View>
            ))}

            <View style={{ flexDirection: 'row', gap: 6 }}>
              <TextInput
                accessibilityLabel="Fixed cost label"
                value={newLabel}
                maxLength={80}
                editable={!busy}
                onChangeText={setNewLabel}
                placeholder="e.g. Rent"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { flex: 1.4, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
              />
              <TextInput
                accessibilityLabel="Fixed cost amount"
                value={newAmount}
                editable={!busy}
                onChangeText={setNewAmount}
                keyboardType="decimal-pad"
                placeholder="Amount"
                placeholderTextColor={theme.textMuted}
                style={[styles.input, { flex: 1, color: theme.textPrimary, borderColor: theme.border, backgroundColor: theme.surfaceElevated }]}
              />
              <Pressable accessibilityRole="button" disabled={busy||!snapshot.ready} onPress={addReserve} style={[styles.addBtn, { backgroundColor: theme.accent }]}>
                <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 13 }}>Add</Text>
              </Pressable>
            </View>
            {(error||snapshot.error) && <Text style={{ color: theme.expense, fontSize: 12, fontWeight: '600' }}>{error||snapshot.error}</Text>}
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 16, padding: 14, gap: 10 },
  headerRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 15, fontWeight: '800' },
  summaryBox: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 6 },
  metricRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  reserveRow: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8 },
  input: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, fontSize: 13.5 },
  addBtn: { borderRadius: 10, paddingHorizontal: 14, justifyContent: 'center', alignItems: 'center' },
});
