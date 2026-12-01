// Settings: account, reminders (expiring food + weekly check-in), support, log out.
import { useState } from 'react';
import Ionicons from '@expo/vector-icons/Ionicons';
import { Alert, Linking, View } from 'react-native';
import { useApp } from '../lib/app';
import { notificationPermission, setReminders } from '../lib/notifications';
import { colors, SUPPORT_EMAIL } from '../lib/theme';
import { Button, Card, Divider, Header, NavRow, Screen, SectionLabel, T, Toggle } from '../components/ui';
import PromptModal, { PromptField } from '../components/PromptModal';

type Editing = 'email' | 'password' | 'phone' | null;

export default function SettingsScreen() {
  const { supabase, userId, email, profile, pop, refresh } = useApp();
  const [notifications, setNotifications] = useState(profile?.notifications ?? true);
  const [editing, setEditing] = useState<Editing>(null);


  async function toggleNotifications(on: boolean) {
    setNotifications(on);
    const ok = !on || await notificationPermission(true).catch(() => false);
    if (on && !ok) {
      setNotifications(false);
      Alert.alert('Notifications are off', 'Allow notifications for Expo Go in your phone settings to get reminders.');
      return;
    }
    const { error } = await supabase.from('profiles').update({ notifications: on }).eq('id', userId);
    if (error) {
      setNotifications(profile?.notifications ?? false);
      Alert.alert('Could not save notification preference', error.message);
      return;
    }
    await setReminders(on, userId, false).catch(() => Alert.alert('Could not update device reminders', 'Your preference is saved. Open the app again to retry.'));
    await refresh();
  }

  const forms: Record<Exclude<Editing, null>, { title: string; fields: PromptField[] }> = {
    email: { title: 'Change email', fields: [{ key: 'value', label: 'New email', initial: email, inputProps: { autoCapitalize: 'none', keyboardType: 'email-address' } }] },
    password: { title: 'Change password', fields: [{ key: 'value', label: 'New password', placeholder: 'At least 8 characters', inputProps: { secureTextEntry: true } }] },
    phone: { title: profile?.phone ? 'Phone number' : 'Add phone number', fields: [{ key: 'value', label: 'Phone', initial: profile?.phone ?? '', inputProps: { keyboardType: 'phone-pad' } }] },
  };

  async function submit({ value }: Record<string, string>) {
    const v = value.trim();
    if (editing === 'email') {
      const { error } = await supabase.auth.updateUser({ email: v });
      if (error) return Alert.alert('Could not change email', error.message);
      Alert.alert('Almost done', 'Check your new inbox to confirm the change.');
    } else if (editing === 'password') {
      if (v.length < 8) return Alert.alert('Use at least 8 characters');
      const { error } = await supabase.auth.updateUser({ password: v });
      if (error) return Alert.alert('Could not change password', error.message);
      Alert.alert('Password updated');
    } else if (editing === 'phone') {
      const { error } = await supabase.from('profiles').update({ phone: v || null }).eq('id', userId);
      if (error) return Alert.alert('Could not save', error.message);
      refresh();
    }
    setEditing(null);
  }

  function logOut() {
    Alert.alert('Log out?', undefined, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Log out', style: 'destructive', onPress: () => supabase.auth.signOut() },
    ]);
  }

  return (
    <>
      <Screen>
        <Header title="Settings" onBack={pop} />

        <SectionLabel size={12}>Account</SectionLabel>
        <Card style={{ gap: 0, paddingVertical: 2, backgroundColor: colors.panel }}>
          <NavRow icon="mail-outline" label="Change email" onPress={() => setEditing('email')} />
          <Divider />
          <NavRow icon="lock-closed-outline" label="Change password" onPress={() => setEditing('password')} />
          <Divider />
          <NavRow icon="call-outline" label={profile?.phone ? 'Phone number' : 'Add phone number'} sublabel={profile?.phone ?? undefined} onPress={() => setEditing('phone')} />
        </Card>

        <SectionLabel size={12}>Preferences</SectionLabel>
        <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: colors.panel }}>
          <Ionicons name="notifications-outline" size={20} color={colors.brown} />
          <View style={{ flex: 1 }}>
            <T size={14} weight="bold">Notifications</T>
            <T size={12} weight="regular" color={colors.brownLight}>Alerts and reminders</T>
          </View>
          <Toggle value={notifications} onChange={toggleNotifications} />
        </Card>

        <SectionLabel size={12}>Support</SectionLabel>
        <Card style={{ gap: 0, paddingVertical: 2, backgroundColor: colors.panel }}>
          <NavRow icon="help-circle-outline" label="Help & support" onPress={() => Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=ShelfLife%20help`)} />
        </Card>

        <View style={{ marginTop: 12 }}>
          <Button variant="danger" label="Log out" onPress={logOut} />
        </View>
      </Screen>

      {editing && (
        <PromptModal visible title={forms[editing].title} fields={forms[editing].fields} onClose={() => setEditing(null)} onSubmit={submit} />
      )}
    </>
  );
}
