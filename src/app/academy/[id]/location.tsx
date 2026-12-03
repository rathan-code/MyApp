import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Linking, View } from 'react-native';

import { Accordion, Button, Chip, ErrorBox, Field, IconTile, List, ListItem, Loading, Notice, Row, Screen, Section, Text } from '@/components/ui';
import { getCurrentPosition, mapsLink, parseCoordinates } from '@/lib/attendance';
import { errorMessage, supabase } from '@/lib/supabase';
import type { Academy } from '@/lib/types';
import { must, useLoad } from '@/lib/use-load';

const RADII = [50, 100, 150, 200, 300];

type Point = { lat: number; lng: number; accuracy?: number | null };

export default function StudioLocation() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [point, setPoint] = useState<Point | null>(null);
  const [radius, setRadius] = useState<number | null>(null);
  const [pasted, setPasted] = useState('');
  const [locating, setLocating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const { data: academy, loading, error: loadError } = useLoad(async () =>
    must(await supabase.from('academies').select('*').eq('id', id).single<Academy>()),
  );

  if (loading) return <Loading />;
  if (!academy) return <Screen><ErrorBox message={loadError ?? 'Academy not found.'} /></Screen>;

  const saved = academy.latitude != null && academy.longitude != null ? { lat: academy.latitude, lng: academy.longitude } : null;
  const shown = point ?? saved;
  const chosenRadius = radius ?? academy.checkin_radius_m;

  async function pickCurrent() {
    setLocating(true);
    setError(null);
    try {
      const p = await getCurrentPosition();
      if (p.mocked) throw new Error('A fake-location app is on. Turn it off first.');
      setPoint({ lat: p.lat, lng: p.lng, accuracy: p.accuracy });
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLocating(false);
    }
  }

  function pickPasted() {
    const p = parseCoordinates(pasted);
    if (!p) return setError('Paste coordinates like 17.4400, 78.3489 (long-press the studio in Google Maps to copy them).');
    setError(null);
    setPoint(p);
  }

  async function save() {
    if (!shown) return setError('Pick the studio location first.');
    setSaving(true);
    setError(null);
    const { error } = await supabase.rpc('set_academy_location', {
      p_academy_id: id,
      p_lat: shown.lat,
      p_lng: shown.lng,
      p_radius_m: chosenRadius,
    });
    setSaving(false);
    if (error) return setError(errorMessage(error));
    router.back();
  }

  return (
    <Screen footer={<Button title="Save location" icon="checkmark" onPress={save} loading={saving} disabled={!shown} />}>
      <Text muted>
        Students can check in only when their phone is this close to the studio, from{' '}
        {academy.checkin_open_before_min} minutes before class until {academy.checkin_close_after_min} minutes after it
        starts.
      </Text>

      <Section title="Studio location">
        {shown ? (
          <ListItem
            left={<IconTile name="location" tone={point ? 'warning' : 'success'} size={48} />}
            title={`${shown.lat.toFixed(5)}, ${shown.lng.toFixed(5)}`}
            subtitle={
              point?.accuracy
                ? `GPS accuracy about ${Math.round(point.accuracy)} m${point.accuracy > 50 ? '. Move near a window and try again for a better fix.' : ''}${saved ? ' · not saved yet' : ''}`
                : point
                  ? 'Not saved yet'
                  : 'Saved · tap to check on Google Maps'
            }
            onPress={() => Linking.openURL(mapsLink(shown.lat, shown.lng))}
          />
        ) : (
          <Notice tone="warning" icon="location-outline">
            <Text>Not set yet. Students can’t check in until you set it.</Text>
          </Notice>
        )}
        <Button title="Use my current location" kind="secondary" icon="navigate" onPress={pickCurrent} loading={locating} />
        <Text muted variant="small" center>
          Best done while standing inside the studio.
        </Text>
        <List>
          <Accordion left={<IconTile name="clipboard-outline" tone="neutral" />} title="Paste from Google Maps instead" subtitle="If you’re not at the studio now">
            <Field
              label="Coordinates"
              placeholder="17.4400, 78.3489"
              value={pasted}
              onChangeText={setPasted}
              autoCapitalize="none"
              hint="In Google Maps, long-press the studio and copy the numbers shown."
            />
            <Button title="Use these coordinates" kind="outline" small onPress={pickPasted} style={{ alignSelf: 'flex-start' }} />
          </Accordion>
        </List>
      </Section>

      <Section title="Check-in distance">
        <Row style={{ flexWrap: 'wrap' }}>
          {RADII.map((r) => (
            <Chip key={r} label={`${r} m`} selected={chosenRadius === r} onPress={() => setRadius(r)} />
          ))}
        </Row>
        <Text muted variant="small">
          100 m works for most studios. Use more if your building is large or GPS is weak there.
        </Text>
      </Section>

      <ErrorBox message={error} />
      <View />
    </Screen>
  );
}
