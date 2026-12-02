/** Local reminders: SIP/EMI/chit dues, policy renewals, document expiry, and an evening spend nudge. Nothing leaves the phone. */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { formatINR } from '@/engine/format';
import { live, useApp } from '@/store';
import { upcomingItems } from './upcoming';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
});

export async function ensureNotificationPermission(): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  const cur = await Notifications.getPermissionsAsync();
  if (cur.granted) return true;
  const req = await Notifications.requestPermissionsAsync();
  return req.granted;
}

/** Rebuild every scheduled reminder from current data. Call after edits and on app start. */
export async function rescheduleReminders(): Promise<number> {
  if (Platform.OS === 'web') return 0;
  const s = useApp.getState();
  if (!s.settings.reminders) return 0;
  const perm = await Notifications.getPermissionsAsync();
  if (!perm.granted) return 0;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('reminders', { name: 'Payment reminders', importance: 3 /* AndroidImportance.DEFAULT */ });
  }
  await Notifications.cancelAllScheduledNotificationsAsync();
  const items = upcomingItems(live(s.holdings), live(s.liabilities), live(s.insurance), live(s.vaultItems), new Date(), 60);
  let n = 0;
  for (const it of items) {
    // remind the day before at 9 AM (or 7 days before for renewals / document expiry)
    const lead = it.kind === 'insurance' || it.kind === 'document' ? 7 : 1;
    const at = new Date(it.date);
    at.setDate(at.getDate() - lead);
    at.setHours(9, 0, 0, 0);
    if (at.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      content: { title: `${it.icon} ${it.title}`, body: `${lead === 1 ? 'Due tomorrow' : 'Due in a week'}${it.amount ? ` · ${formatINR(it.amount)}` : ''}. Keep the balance ready.` },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: at, channelId: 'reminders' },
    });
    n++;
  }
  if (s.settings.dailyNudge) {
    await Notifications.scheduleNotificationAsync({
      content: { title: 'How did today go? 💸', body: 'Take 10 seconds to review today’s spends in Dhan.' },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DAILY, hour: 21, minute: 0, channelId: 'reminders' },
    });
    n++;
  }
  return n;
}
