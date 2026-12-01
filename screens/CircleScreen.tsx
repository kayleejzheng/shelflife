// Circle: hero sign, join requests (owner), ingredient requests (Share / Not now), members, activity.
import { useCallback, useEffect, useState } from 'react';
import { Alert, Image, Share, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { jarMessage } from '../lib/jarTerminology';
import { useApp } from '../lib/app';
import { matchesIngredient } from '../lib/categories';
import { colors, plural, timeAgo } from '../lib/theme';
import { useEcoStats } from '../lib/useEcoStats';
import JarGauge from '../components/JarGauge';
import MemberBadge from '../components/MemberBadge';
import { fraction } from '../lib/items';
import {
  Avatar, Button, Card, Chip, ChipRow, DashedButton, EmptyText, Field, Header, IconButton, Screen, SectionLabel, Segmented, T, TextLink,
} from '../components/ui';
import PromptModal from '../components/PromptModal';
import { CIRCLE_KINDS } from './OnboardingScreen';

type JoinRequest = { id: string; user_id: string; created_at: string; name: string };
type IngredientRequest = { id: string; requester_id: string; item_name: string; created_at: string };
type Activity = { id: string; actor_id: string; message: string; created_at: string };

export default function CircleScreen() {
  const { circle, pop, refresh } = useApp();
  if (!circle) return <NoCircle onBack={pop} onDone={refresh} />;
  return <CircleDetail key={circle.id} />;
}

function Hero({ name, count, role }: { name: string; count: number; role: string }) {
  const { circle, members } = useApp();
  const { stats } = useEcoStats();
  const score = stats?.jarScore;
  const owner = members.find(member => member.id === circle?.created_by);
  const initials = name.match(/\b\d+[a-z]\b/i)?.[0].toUpperCase() ?? name.split(/\s+/).slice(0, 2).map(word => word[0]).join('').toUpperCase();
  const change = score?.current != null && score.previous != null ? score.current - score.previous : null;
  return (
    <Card tone="field" style={{ flexDirection: 'row', gap: 14, alignItems: 'center', padding: 12, borderRadius: 20 }}>
      <JarGauge width={62} height={94} fill={0}>
        {owner?.avatar_url ? <Image accessibilityLabel={`${owner.display_name ?? 'Jar owner'} profile photo`} source={{ uri: owner.avatar_url }} style={{ width: 42, height: 48, borderRadius: 9 }} />
          : <View style={{ width: 40, height: 44, borderWidth: 1, borderColor: colors.forest, borderRadius: 9, backgroundColor: colors.sageTint, alignItems: 'center', justifyContent: 'center' }}><T size={18} weight="heavy" color={colors.forest}>{initials}</T></View>}
      </JarGauge>
      <View style={{ flex: 1, gap: 6 }}>
        <T size={16} weight="heavy" color={colors.forest}>{name}</T>
        <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}><T size={11} color={colors.brownLight}>{plural(count, 'member')}</T><MemberBadge owner={role === 'Owner'} /></View>
        <View style={{ backgroundColor: colors.sageTint, padding: 7, borderRadius: 14, flexDirection: 'row', gap: 7, alignItems: 'center' }}>
          <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: 2, borderColor: colors.forest, alignItems: 'center', justifyContent: 'center' }}><T size={14} weight="heavy" color={colors.forest}>{score?.current ?? '—'}</T></View>
          <View style={{ flex: 1, gap: 2 }}><T size={10} weight="heavy" color={colors.forest}>Average Eco Score{stats ? ` in ${stats.current.name}` : ''}</T><T size={9} color={colors.forest}>{change === null ? 'Log food used or tossed to start' : `${change >= 0 ? '▲' : '▼'} ${Math.abs(change)} ${Math.abs(change) === 1 ? 'point' : 'points'} from ${stats?.previous.name ?? 'last month'}`}</T></View>
        </View>
      </View>
    </Card>
  );
}

function CircleDetail() {
  const { supabase, userId, circle, members, pop, refresh, nameOf, logActivity } = useApp();
  const c = circle!;
  const isOwner = c.created_by === userId;
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [requests, setRequests] = useState<IngredientRequest[]>([]);
  const [hidden, setHidden] = useState<string[]>([]);
  const [myStock, setMyStock] = useState<{ name: string; quantity: number | null; amount_left: number | null }[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [asking, setAsking] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [editName, setEditName] = useState(c.name);
  const [editKind, setEditKind] = useState(c.kind ?? 'Roommates');
  const [saving, setSaving] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    const [jr, rq, act, stock] = await Promise.all([
      isOwner
        ? supabase.from('circle_join_requests').select('id, user_id, created_at').eq('circle_id', c.id).eq('status', 'pending')
        : Promise.resolve({ data: [] as { id: string; user_id: string; created_at: string }[] }),
      supabase.from('circle_requests').select('id, requester_id, item_name, created_at').eq('circle_id', c.id).eq('status', 'open').order('created_at', { ascending: false }),
      supabase.from('circle_activity').select('id, actor_id, message, created_at').eq('circle_id', c.id).order('created_at', { ascending: false }).limit(10),
      supabase.from('items').select('name, quantity, amount_left').eq('owner_id', userId).eq('status', 'in_stock'),
    ]);
    const pending = jr.data ?? [];
    let names: Record<string, string> = {};
    if (pending.length) {
      const { data: people } = await supabase.from('profiles').select('id, display_name').in('id', pending.map((p) => p.user_id));
      names = Object.fromEntries((people ?? []).map((p) => [p.id, p.display_name ?? 'Someone']));
    }
    setJoinRequests(pending.map((p) => ({ ...p, name: names[p.user_id] ?? 'Someone' })));
    setRequests(rq.data ?? []);
    setActivity(act.data ?? []);
    setMyStock(stock.data ?? []);
    setRefreshing(false);
  }, [isOwner, c.id, userId, supabase]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return load(); });
    return () => { active = false; };
  }, [load]);

  async function approve(r: JoinRequest) {
    const { error } = await supabase.rpc('approve_join', { request_id: r.id });
    if (error) return Alert.alert('Could not approve', jarMessage(error.message));
    await refresh();
    load();
  }

  async function decline(r: JoinRequest) {
    await supabase.from('circle_join_requests').update({ status: 'declined' }).eq('id', r.id);
    load();
  }

  function removeMember(id: string, name: string) {
    Alert.alert(`Remove ${name}?`, 'They will lose access to the shared pantry and list.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.rpc('remove_member', { c: c.id, member: id });
          if (error) return Alert.alert('Could not remove', jarMessage(error.message));
          refresh();
        },
      },
    ]);
  }

  async function askFor({ item }: Record<string, string>) {
    if (!item.trim()) return;
    const { error } = await supabase.from('circle_requests').insert({ circle_id: c.id, item_name: item.trim() });
    if (error) return Alert.alert('Request failed', jarMessage(error.message));
    logActivity(`${nameOf(userId)} asked for ${item.trim()}`);
    setAsking(false);
    load();
  }

  async function resolveRequest(r: IngredientRequest, status: 'fulfilled' | 'cancelled') {
    await supabase.from('circle_requests').update({ status, fulfilled_by: status === 'fulfilled' ? userId : null }).eq('id', r.id);
    if (status === 'fulfilled') logActivity(`${nameOf(userId)} shared ${r.item_name} with ${nameOf(r.requester_id)}`);
    load();
  }

  async function saveJar() {
    if (!editName.trim()) return Alert.alert('Give your jar a name');
    setSaving(true);
    const { error } = await supabase.from('circles').update({ name: editName.trim(), kind: editKind }).eq('id', c.id);
    setSaving(false);
    if (error) return Alert.alert('Could not save jar', jarMessage(error.message));
    await refresh();
    setRenaming(false);
  }

  function openSettings() { setEditName(c.name); setEditKind(c.kind ?? 'Roommates'); setRenaming(true); }

  function invite() {
    Share.share({ message: `Join my ShelfLife jar "${c.name}"! In the app, go to Profile > My Jars and enter code ${c.invite_code}` });
  }

  function leave() {
    if (isOwner) {
      return Alert.alert('Delete this jar?', 'Everyone will be removed and the shared grocery list will be deleted.', [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase.from('circles').delete().eq('id', c.id);
            if (error) return Alert.alert('Could not delete', jarMessage(error.message));
            await refresh();
          },
        },
      ]);
    }
    Alert.alert(`Leave ${c.name}?`, undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Leave',
        style: 'destructive',
        onPress: async () => {
          await supabase.from('circle_members').delete().eq('circle_id', c.id).eq('user_id', userId);
          await refresh();
        },
      },
    ]);
  }

  // "you have 8": how much of the requested thing is in your pantry
  function youHave(itemName: string) {
    const word = itemName.replace(/^\d+(\.\d+)?\s*/, '');
    const hits = myStock.filter((s) => matchesIngredient(s.name, word));
    if (!hits.length) return null;
    const n = hits.reduce((sum, h) => sum + (h.quantity ?? 1) * (h.amount_left ?? 1), 0);
    return fraction(n);
  }

  if (renaming && isOwner) return (
    <Screen footer={<Button label={saving ? 'Saving...' : 'Save changes'} disabled={saving} onPress={saveJar} />}>
      <Header title="Jars" onBack={() => setRenaming(false)} />
      <View style={{ alignItems: 'center', marginVertical: 12 }}><Avatar id={c.id} name={c.name} size={88} /></View>
      <Field label="Jar name" value={editName} onChangeText={setEditName} hint="Shown to everyone in your jar" />
      <Card tone="field"><T size={12} color={colors.brownLight}>Invite code</T><T weight="heavy" style={{ letterSpacing: 2 }}>{c.invite_code}</T><Button small variant="secondary" label="Share invite code" onPress={invite} /></Card>
      <T size={12} weight="heavy">Who’s in it?</T><ChipRow>{CIRCLE_KINDS.map((kind) => <Chip key={kind.key} label={kind.key} icon={kind.icon} selected={editKind === kind.key} onPress={() => setEditKind(kind.key)} />)}</ChipRow>
      <Button variant="danger" label="Delete jar" onPress={leave} />
    </Screen>
  );

  const sortedMembers = [...members].sort((a, b) => (a.id === c.created_by ? -1 : b.id === c.created_by ? 1 : a.id === userId ? -1 : 0));
  const visibleRequests = requests.filter((r) => !hidden.includes(r.id));

  return (
    <>
      <Screen onRefresh={load} refreshing={refreshing}>
        <Header title="Jars" onBack={pop} right={isOwner ? <IconButton icon="settings-outline" label="Jar settings" onPress={openSettings} /> : undefined} />
        <Hero name={c.name} count={members.length} role={isOwner ? 'Owner' : 'Member'} />

        {joinRequests.map((r) => (
          <Card key={r.id} tone="amber" style={{ gap: 10 }}>
            <T size={13} weight="heavy">{joinRequests.length === 1 ? '1 request to join' : `${joinRequests.length} requests to join`}</T>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <Avatar id={r.user_id} name={r.name} size={29} />
              <View>
                <T size={13} weight="heavy">{r.name}</T>
                <T size={10} weight="regular" color={colors.brownLight}>{`Used your invite code · ${timeAgo(r.created_at)}`}</T>
              </View>
            </View>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <Button small label="Approve" onPress={() => approve(r)} style={{ flex: 1 }} />
              <Button small variant="secondary" label="Decline" onPress={() => decline(r)} style={{ flex: 1 }} />
            </View>
          </Card>
        ))}

        <SectionLabel size={12}>Ingredient requests</SectionLabel>
        {visibleRequests.map((r) => {
          const mine = r.requester_id === userId;
          const have = mine ? null : youHave(r.item_name);
          return (
            <Card key={r.id} style={{ gap: 10 }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                <Avatar id={r.requester_id} name={nameOf(r.requester_id)} url={members.find((m) => m.id === r.requester_id)?.avatar_url} size={29} />
                <View style={{ flex: 1 }}>
                  <T size={13} weight="heavy">{mine ? `You asked for ${r.item_name}` : `${nameOf(r.requester_id)} is asking for ${r.item_name}`}</T>
                  <T size={10} weight="regular" color={colors.brownLight}>{`${timeAgo(r.created_at)}${have ? ` · you have ${have}` : ''}`}</T>
                </View>
              </View>
              {mine ? (
                <View style={{ alignItems: 'flex-end' }}><TextLink label="Cancel request" color={colors.terra} onPress={() => resolveRequest(r, 'cancelled')} /></View>
              ) : (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <Button small label="Share" onPress={() => resolveRequest(r, 'fulfilled')} style={{ flex: 1 }} />
                  <Button small variant="secondary" label="Not now" onPress={() => setHidden((h) => [...h, r.id])} style={{ flex: 1 }} />
                </View>
              )}
            </Card>
          );
        })}
        <DashedButton label="Request an ingredient" onPress={() => setAsking(true)} />

        <SectionLabel size={12} right={<Button small variant="secondary" icon="person-add-outline" label="Invite" onPress={invite} />}>{`Members · ${members.length}`}</SectionLabel>
        <Card tone="input" style={{ gap: 0, paddingVertical: 4 }}>
          {sortedMembers.map((m, i) => {
            const owner = m.id === c.created_by;
            return (
              <View key={m.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: colors.linePaper }}>
                <Avatar id={m.id} name={m.display_name} url={m.avatar_url} size={29} />
                <T size={13} weight="heavy" style={{ flex: 1 }}>{`${m.display_name ?? 'Someone'}${m.id === userId ? ' (you)' : ''}`}</T>
                <MemberBadge owner={owner} />
                {isOwner && !owner ? <TextLink label="Remove" color={colors.terra} size={11} onPress={() => removeMember(m.id, m.display_name ?? 'this member')} /> : null}
              </View>
            );
          })}
        </Card>

        <SectionLabel size={12}>Recent activity</SectionLabel>
        {activity.length ? (
          <Card tone="input" style={{ gap: 0, paddingVertical: 4 }}>
            {activity.map((a, i) => (
              <View key={a.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 9, borderTopWidth: i ? 1 : 0, borderColor: colors.linePaper }}>
                <Ionicons name="ellipse" size={8} color={colors.sage} />
                <T size={12} weight="semibold" style={{ flex: 1 }}>{a.message.endsWith(' joined the circle') ? a.message.slice(0, -18) + ' joined the jar' : a.message}</T>
                <T size={10} weight="regular" color={colors.brownLight}>{timeAgo(a.created_at)}</T>
              </View>
            ))}
          </Card>
        ) : (
          <EmptyText>Nothing yet.</EmptyText>
        )}

        <View style={{ alignItems: 'center', marginTop: 6 }}>
          <TextLink label={isOwner ? 'Delete jar' : 'Leave jar'} color={colors.terra} onPress={leave} />
        </View>
      </Screen>

      <PromptModal
        visible={asking}
        title="Request an ingredient"
        submitLabel="Send request"
        onClose={() => setAsking(false)}
        onSubmit={askFor}
        fields={[{ key: 'item', label: 'What do you need?', placeholder: '2 eggs', hint: 'Everyone in your jar will see it.' }]}
      />

    </>
  );
}

// Shown when you're not in a jar yet (same Join / Create choices as onboarding)
function NoCircle({ onBack, onDone }: { onBack: () => void; onDone: () => Promise<void> }) {
  const { supabase } = useApp();
  const [mode, setMode] = useState<'join' | 'create'>('create');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('Roommates');
  const [code, setCode] = useState('');
  const [preview, setPreview] = useState<{ name: string; member_count: number } | null>(null);
  const [pending, setPending] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);

  const loadPending = useCallback(async () => {
    const { data } = await supabase.from('circle_join_requests').select('circle_id').eq('status', 'pending');
    setPending((data ?? []).map((d) => d.circle_id));
  }, [supabase]);

  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => { if (active) return loadPending(); });
    return () => { active = false; };
  }, [loadPending]);

  useEffect(() => {
    const cd = code.trim();
    if (cd.length < 6) return;
    const t = setTimeout(async () => {
      const { data } = await supabase.rpc('circle_preview', { code: cd });
      setPreview(Array.isArray(data) && data.length ? data[0] : null);
    }, 350);
    return () => clearTimeout(t);
  }, [code, supabase]);

  async function create() {
    if (!name.trim()) return Alert.alert('Give your jar a name');
    setBusy(true);
    const { error } = await supabase.from('circles').insert({ name: name.trim(), kind });
    setBusy(false);
    if (error) return Alert.alert('Could not create', jarMessage(error.message));
    await onDone();
  }

  async function join() {
    if (!code.trim()) return Alert.alert('Enter an invite code');
    setBusy(true);
    const { data, error } = await supabase.rpc('request_join', { code: code.trim() });
    setBusy(false);
    if (error) return Alert.alert('Could not join', jarMessage(error.message));
    setCode('');
    loadPending();
    Alert.alert('Request sent', `The owner of ${data} needs to approve you. Pull down here to refresh once they do.`);
  }

  return (
    <Screen onRefresh={() => { loadPending(); onDone(); }}>
      <Header title="Jars" onBack={onBack} subtitle="Share a pantry with the people you live with." />
      {pending.length > 0 && (
        <Card tone="amber">
          <T size={13} weight="semibold">Waiting for the owner to approve your request to join.</T>
        </Card>
      )}
      <Segmented tone="brown" value={mode} onChange={setMode} options={[{ key: 'join', label: 'Join' }, { key: 'create', label: 'Create' }]} />
      {mode === 'create' ? (
        <>
          <Field label="Jar name" placeholder="Apt 4B roommates" value={name} onChangeText={setName} />
          <T size={12} weight="heavy" color={colors.brownLight}>{"Who's in it?"}</T>
          <ChipRow>
            {CIRCLE_KINDS.map((k) => <Chip key={k.key} label={k.key} icon={k.icon} selected={kind === k.key} onPress={() => setKind(k.key)} />)}
          </ChipRow>
          <Button label={busy ? 'Creating...' : 'Create jar'} onPress={create} disabled={busy} />
        </>
      ) : (
        <>
          <Field label="Invite code" placeholder="ABC123" value={code} onChangeText={(value) => { setCode(value); setPreview(null); }} autoCapitalize="characters" />
          {preview && code.trim().length >= 6 ? (
            <Card style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <JarGauge fill={0.6} width={28} height={35} />
              <View style={{ flex: 1 }}>
                <T size={13} weight="heavy">{preview.name}</T>
                <T size={11} weight="regular" color={colors.brownLight}>{`${plural(preview.member_count, 'person', 'people')} already in this jar`}</T>
              </View>
            </Card>
          ) : null}
          <Button label={busy ? 'Sending...' : 'Request to join'} onPress={join} disabled={busy} />
        </>
      )}
    </Screen>
  );
}
