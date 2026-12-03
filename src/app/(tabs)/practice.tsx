import { useEffect, useState } from "react";

import { MemberSwitcher } from "@/components/member-bits";
import { PracticePlayer, clock } from "@/components/practice-player";
import {
  Card,
  CardList,
  EmptyState,
  ErrorBox,
  IconTile,
  ListItem,
  Loading,
  Screen,
  Section,
  Text,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { supabase } from "@/lib/supabase";
import type { PracticeBit, Song } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

/** Song bits the teacher shared, to practise at home */
export default function Practice() {
  const { memberships, activeStudent: m, setActiveStudentId } = useApp();
  const [openId, setOpenId] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    if (!m?.academy || m.status !== "approved")
      return { bits: [] as PracticeBit[], songs: [] as Song[], for: m?.id };
    const bits = must(
      await supabase
        .from("practice_bits")
        .select("*")
        .eq("academy_id", m.academy.id)
        .eq("shared", true)
        .order("created_at", { ascending: false })
        .returns<PracticeBit[]>(),
    ).filter((b) => !b.batch_id || b.batch_id === m.batch_id);
    const songIds = [...new Set(bits.map((b) => b.song_id))];
    const songs = songIds.length
      ? must(
          await supabase
            .from("songs")
            .select("*")
            .in("id", songIds)
            .returns<Song[]>(),
        )
      : [];
    return { bits, songs, for: m.id };
  });

  useEffect(() => {
    if (data && data.for !== m?.id) reload();
  }, [data, m?.id, reload]);

  if (loading) return <Loading />;
  const bits = data?.bits ?? [];
  const open = bits.find((b) => b.id === openId) ?? null;
  const song = open ? data?.songs.find((s) => s.id === open.song_id) : null;

  return (
    <Screen>
      <ErrorBox message={error} />
      <MemberSwitcher
        members={memberships}
        value={m?.id ?? null}
        onChange={setActiveStudentId}
        kind="academy"
      />
      {open && song ? (
        <Card>
          <Text variant="small" muted>
            {song.title}
          </Text>
          <Text variant="heading" style={{ marginBottom: 10 }}>
            {open.name}
          </Text>
          <PracticePlayer
            key={open.id}
            bit={open}
            song={song}
            studentId={m?.id}
          />
        </Card>
      ) : null}

      {bits.length === 0 ? (
        <EmptyState
          icon="musical-notes-outline"
          title="No practice music yet"
          text="When your teacher shares a part of a song, it shows up here. Play it on repeat, slower, with a pause to get back in place."
        />
      ) : (
        <Section title="Shared by your teacher">
          <CardList>
            {bits.map((b) => {
              const s = data?.songs.find((x) => x.id === b.song_id);
              return (
                <ListItem
                  key={b.id}
                  left={
                    <IconTile
                      name={b.id === openId ? "pause" : "play"}
                      tone={b.id === openId ? "accent" : "neutral"}
                      size={34}
                    />
                  }
                  title={b.name}
                  subtitle={`${s?.title ?? "Song"} · ${clock(b.start_s)}–${clock(b.end_s)}`}
                  onPress={() => setOpenId(b.id === openId ? null : b.id)}
                />
              );
            })}
          </CardList>
        </Section>
      )}
    </Screen>
  );
}
