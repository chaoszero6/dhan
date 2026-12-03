import * as Clipboard from 'expo-clipboard';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { maskId } from '@/crypto/core';
import { VAULT_TEMPLATES } from '@/features/vaultTemplates';
import { addAttachment, decryptPayload, encryptPayload, isUnlocked, readAttachmentDataUri, removeAttachment, type VaultPayload } from '@/services/vault';
import { useApp } from '@/store';
import { haptic } from '@/ui/haptics';
import { TextField } from '@/ui/inputs';
import { EmptyState, Screen, useToast } from '@/ui/layout';
import { Button, Card, Row, Txt } from '@/ui/primitives';
import { radius, space, useTheme } from '@/ui/theme';

export default function VaultItemScreen() {
  const t = useTheme();
  const toast = useToast();
  const { id, template } = useLocalSearchParams<{ id: string; template?: string }>();
  const existing = useApp((s) => s.vaultItems.find((v) => v.id === id));
  const upsert = useApp((s) => s.upsert);
  const remove = useApp((s) => s.remove);
  const tpl = VAULT_TEMPLATES.find((x) => x.key === (existing?.template ?? template)) ?? VAULT_TEMPLATES[VAULT_TEMPLATES.length - 1];
  const [title, setTitle] = useState(existing?.title ?? tpl.label);
  const [expiry, setExpiry] = useState(existing?.expiry ?? '');
  const [payload, setPayload] = useState<VaultPayload>(() => (existing && isUnlocked() ? decryptPayload(existing.payload) : { fields: {}, attachments: [] }));
  const [editing, setEditing] = useState(!existing);
  const [revealed, setRevealed] = useState<Record<string, boolean>>({});
  const [images, setImages] = useState<Record<string, string>>({});

  useEffect(() => {
    if (!isUnlocked()) router.replace('/vault');
  }, []);

  useEffect(() => {
    payload.attachments.forEach(async (a) => {
      if (!images[a.id]) {
        const uri = await readAttachmentDataUri(a.id, a.mime);
        if (uri) setImages((m) => ({ ...m, [a.id]: uri }));
      }
    });
  }, [payload.attachments, images]);

  if (!isUnlocked()) return <Screen back><EmptyState icon="🔐" title="Vault locked" detail="" /></Screen>;

  const save = async () => {
    await upsert('vaultItems', { ...(existing ?? {}), template: tpl.key, title, expiry: expiry || undefined, payload: encryptPayload(payload) });
    haptic.success();
    setEditing(false);
    if (!existing) router.back();
  };

  const addPhoto = async (camera: boolean) => {
    const perm = camera ? await ImagePicker.requestCameraPermissionsAsync() : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) return toast('Permission needed to add a photo');
    const r = camera ? await ImagePicker.launchCameraAsync({ quality: 0.7 }) : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.7 });
    if (r.canceled || !r.assets[0]) return;
    const a = await addAttachment(r.assets[0].uri, r.assets[0].fileName ?? 'photo.jpg', r.assets[0].mimeType ?? 'image/jpeg');
    setPayload((p) => ({ ...p, attachments: [...p.attachments, a] }));
    toast('Photo encrypted & saved — remember to delete it from your gallery');
  };

  const copy = async (v: string) => {
    await Clipboard.setStringAsync(v);
    haptic.tap();
    toast('Copied — clipboard clears in 30s');
    setTimeout(async () => {
      if ((await Clipboard.getStringAsync()) === v) await Clipboard.setStringAsync('');
    }, 30000);
  };

  return (
    <Screen title={existing ? title : `New ${tpl.label}`} subtitle={`${tpl.icon} ${tpl.label}`} back right={existing && !editing ? <Button small kind="secondary" title="Edit" onPress={() => setEditing(true)} /> : undefined}>
      {editing ? (
        <Animated.View entering={FadeIn.duration(180)} style={{ gap: space.md }}>
          <TextField label="Title" value={title} onChange={setTitle} placeholder={`${tpl.label} – Self`} />
          {tpl.fields.map((f) => (
            <TextField key={f.key} label={f.label} value={payload.fields[f.key] ?? ''} placeholder={f.placeholder} onChange={(v) => setPayload({ ...payload, fields: { ...payload.fields, [f.key]: v } })} />
          ))}
          {tpl.hasExpiry ? <TextField label="Expiry date (YYYY-MM-DD)" value={expiry} onChange={setExpiry} placeholder="2030-06-30" /> : null}
          <TextField label="Notes" value={payload.notes ?? ''} multiline onChange={(notes) => setPayload({ ...payload, notes })} />
        </Animated.View>
      ) : (
        <Card>
          {tpl.fields.map((f) => {
            const v = payload.fields[f.key];
            if (!v) return null;
            const show = !f.secret || revealed[f.key];
            return (
              <Row key={f.key} justify="space-between" style={{ paddingVertical: 10 }}>
                <View style={{ flex: 1 }}>
                  <Txt variant="tiny" faint>{f.label.toUpperCase()}</Txt>
                  <Pressable onPress={() => f.secret && setRevealed({ ...revealed, [f.key]: !revealed[f.key] })}>
                    <Txt variant="h3" style={{ fontVariant: ['tabular-nums'], letterSpacing: 1 }}>{show ? v : maskId(v)}</Txt>
                  </Pressable>
                </View>
                {f.secret ? <Txt onPress={() => setRevealed({ ...revealed, [f.key]: !revealed[f.key] })} style={{ padding: 8 }}>{show ? '🙈' : '👁️'}</Txt> : null}
                <Txt onPress={() => copy(v)} style={{ padding: 8 }} accessibilityLabel={`Copy ${f.label}`}>📋</Txt>
              </Row>
            );
          })}
          {expiry ? <Txt dim style={{ marginTop: 8 }}>Expires {expiry}</Txt> : null}
          {payload.notes ? <Txt dim style={{ marginTop: 8 }}>{payload.notes}</Txt> : null}
        </Card>
      )}

      <Txt variant="h3" style={{ marginTop: space.xl, marginBottom: space.sm }}>Photos</Txt>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {payload.attachments.map((a) => (
          <View key={a.id}>
            {images[a.id] ? <Image source={{ uri: images[a.id] }} style={{ width: 150, height: 100, borderRadius: radius.md }} contentFit="cover" /> : <View style={{ width: 150, height: 100, borderRadius: radius.md, backgroundColor: t.surfaceAlt }} />}
            {editing ? (
              <Txt
                onPress={async () => {
                  await removeAttachment(a.id);
                  setPayload((p) => ({ ...p, attachments: p.attachments.filter((x) => x.id !== a.id) }));
                }}
                style={{ position: 'absolute', top: 4, right: 4, backgroundColor: t.surface, borderRadius: 12, paddingHorizontal: 6 }}
              >
                ✕
              </Txt>
            ) : null}
          </View>
        ))}
      </View>
      {editing ? (
        <Row gap={8} style={{ marginTop: space.md }}>
          <Button small kind="secondary" title="📷 Camera" onPress={() => addPhoto(true)} />
          <Button small kind="secondary" title="🖼️ Gallery" onPress={() => addPhoto(false)} />
        </Row>
      ) : null}

      {editing ? <Button title="Save securely" icon="🔒" style={{ marginTop: space.xl }} onPress={save} /> : null}
      {existing ? (
        <Button
          title="Delete document"
          kind="ghost"
          style={{ marginTop: space.md }}
          onPress={async () => {
            for (const a of payload.attachments) await removeAttachment(a.id);
            await remove('vaultItems', existing.id);
            router.back();
          }}
        />
      ) : null}
    </Screen>
  );
}
