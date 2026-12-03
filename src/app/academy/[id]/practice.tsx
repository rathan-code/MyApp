import * as DocumentPicker from "expo-document-picker";
import { useLocalSearchParams } from "expo-router";
import { useState } from "react";
import { View } from "react-native";

import { PracticePlayer, clock } from "@/components/practice-player";
import {
  Accordion,
  Badge,
  Button,
  ButtonPair,
  Card,
  CardList,
  Chips,
  EmptyState,
  ErrorBox,
  Field,
  IconButton,
  Loading,
  Notice,
  Row,
  Screen,
  Section,
  Text,
  Toggle,
} from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import type { Batch, PracticeBit, Song } from "@/lib/types";
import { must, useLoad } from "@/lib/use-load";

const MIME: Record<string, string> = {
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
  aac: "audio/aac",
  wav: "audio/wav",
  ogg: "audio/ogg",
  webm: "audio/webm",
};

/** "1:05" or "65" -> 65 seconds */
function parseClock(s: string): number | null {
  const t = s.trim();
  if (/^\d+(\.\d+)?$/.test(t)) return Number(t);
  const m = t.match(/^(\d+):([0-5]?\d(?:\.\d+)?)$/);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/** Owner: upload songs, cut them into practice bits, share bits with students */
export default function PracticeAdmin() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [busy, setBusy] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [form, setForm] = useState<{
    songId: string;
    name: string;
    start: string;
    end: string;
    batch: string;
  } | null>(null);
  const [preview, setPreview] = useState<string | null>(null);

  const { data, loading, error, reload } = useLoad(async () => {
    const [songs, bits, batches, logs] = await Promise.all([
      supabase
        .from("songs")
        .select("*")
        .eq("academy_id", id)
        .order("created_at", { ascending: false })
        .returns<Song[]>(),
      supabase
        .from("practice_bits")
        .select("*")
        .eq("academy_id", id)
        .order("start_s")
        .returns<PracticeBit[]>(),
      supabase
        .from("batches")
        .select("*")
        .eq("academy_id", id)
        .order("start_time")
        .returns<Batch[]>(),
      supabase.from("practice_logs").select("bit_id, student_id"),
    ]);
    return {
      songs: must(songs),
      bits: must(bits),
      batches: must(batches),
      logs: (logs.data ?? []) as { bit_id: string; student_id: string }[],
    };
  });

  if (loading) return <Loading />;

  async function upload() {
    setActionError(null);
    const pick = await DocumentPicker.getDocumentAsync({
      type: "audio/*",
      copyToCacheDirectory: true,
    });
    if (pick.canceled || !pick.assets?.[0]) return;
    const f = pick.assets[0];
    if (f.size && f.size > 25 * 1024 * 1024)
      return setActionError(
        "That file is over 25 MB. Pick a shorter song or an MP3.",
      );
    const ext = (f.name.split(".").pop() ?? "mp3").toLowerCase();
    const type =
      f.mimeType && f.mimeType.startsWith("audio/")
        ? f.mimeType
        : (MIME[ext] ?? "audio/mpeg");
    setBusy("upload");
    try {
      const bytes = await (await fetch(f.uri)).arrayBuffer();
      const path = `${id}/${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}.${ext}`;
      const up = await supabase.storage
        .from("practice-audio")
        .upload(path, bytes, { contentType: type });
      if (up.error) throw up.error;
      const title =
        f.name
          .replace(/\.[^.]+$/, "")
          .replace(/[_-]+/g, " ")
          .slice(0, 100) || "Song";
      const ins = await supabase
        .from("songs")
        .insert({ academy_id: id, title, file_path: path });
      if (ins.error) throw ins.error;
      reload();
    } catch (e) {
      setActionError(errorMessage(e));
    } finally {
      setBusy(null);
    }
  }

  async function saveBit() {
    if (!form) return;
    const s = parseClock(form.start);
    const e = parseClock(form.end);
    if (!form.name.trim())
      return setActionError("Name the bit, like “Chorus” or “Steps 1–8”.");
    if (s == null || e == null)
      return setActionError("Times look like 0:45 or 1:20.");
    if (e <= s) return setActionError("The end must be after the start.");
    setBusy("bit");
    setActionError(null);
    const song = data!.songs.find((x) => x.id === form.songId)!;
    const { error } = await supabase
      .from("practice_bits")
      .insert({
        song_id: song.id,
        academy_id: id,
        name: form.name.trim(),
        start_s: s,
        end_s: e,
        batch_id: form.batch === "all" ? null : form.batch,
      });
    setBusy(null);
    if (error) return setActionError(errorMessage(error));
    setForm(null);
    reload();
  }

  async function share(b: PracticeBit, on: boolean) {
    setActionError(null);
    const { error } = await supabase.rpc("share_practice_bit", {
      p_bit_id: b.id,
      p_shared: on,
    });
    if (error) setActionError(errorMessage(error));
    reload();
  }

  async function removeBit(b: PracticeBit) {
    await supabase.from("practice_bits").delete().eq("id", b.id);
    reload();
  }

  async function removeSong(s: Song) {
    if (
      typeof window !== "undefined" &&
      "confirm" in window &&
      !window.confirm(`Delete “${s.title}” and its bits?`)
    )
      return;
    await supabase.storage.from("practice-audio").remove([s.file_path]);
    await supabase.from("songs").delete().eq("id", s.id);
    reload();
  }

  const batchOptions = [
    { value: "all", label: "All batches" },
    ...(data?.batches ?? []).map((b) => ({ value: b.id, label: b.name })),
  ];

  return (
    <Screen
      footer={
        <Button
          icon="cloud-upload-outline"
          title="Upload a song"
          loading={busy === "upload"}
          onPress={upload}
        />
      }
    >
      <ErrorBox message={error ?? actionError} />
      <Notice tone="accent" icon="musical-notes-outline">
        <Text variant="small">
          Cut the song into short bits (a chorus, steps 1–8). Students loop a
          bit at home, slower and with a pause to get back in place.
        </Text>
      </Notice>
      {!data?.songs.length ? (
        <EmptyState
          icon="musical-notes-outline"
          title="No songs yet"
          text="Upload the MP3 you’re teaching to. Only your academy can play it."
        />
      ) : (
        data.songs.map((s) => {
          const bits = data.bits.filter((b) => b.song_id === s.id);
          return (
            <Section
              key={s.id}
              title={s.title}
              action={
                <IconButton
                  icon="trash-outline"
                  label={`Delete ${s.title}`}
                  size={17}
                  onPress={() => removeSong(s)}
                />
              }
            >
              <CardList>
                {bits.map((b) => {
                  const players = new Set(
                    data.logs
                      .filter((l) => l.bit_id === b.id)
                      .map((l) => l.student_id),
                  ).size;
                  return (
                    <Accordion
                      key={b.id}
                      title={b.name}
                      subtitle={`${clock(b.start_s)}–${clock(b.end_s)} · ${batchOptions.find((o) => o.value === (b.batch_id ?? "all"))?.label}${players ? ` · ${players} practised` : ""}`}
                      right={
                        b.shared ? (
                          <Badge tone="success" label="Shared" />
                        ) : (
                          <Badge label="Draft" />
                        )
                      }
                    >
                      <View style={{ gap: 10 }}>
                        {preview === b.id ? (
                          <PracticePlayer bit={b} song={s} />
                        ) : (
                          <Button
                            small
                            kind="soft"
                            icon="play"
                            title="Preview"
                            onPress={() => setPreview(b.id)}
                          />
                        )}
                        <Toggle
                          title="Shared with students"
                          subtitle="They get an alert when you share"
                          value={b.shared}
                          onChange={(v) => share(b, v)}
                        />
                        <Button
                          small
                          kind="danger"
                          icon="trash-outline"
                          title="Delete bit"
                          onPress={() => removeBit(b)}
                        />
                      </View>
                    </Accordion>
                  );
                })}
              </CardList>
              {form?.songId === s.id ? (
                <Card>
                  <View style={{ gap: 10 }}>
                    <Field
                      label="Bit name"
                      placeholder="Chorus"
                      value={form.name}
                      onChangeText={(v) => setForm({ ...form, name: v })}
                      maxLength={60}
                      autoFocus
                    />
                    <Row style={{ gap: 8 }}>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Starts at"
                          placeholder="0:45"
                          value={form.start}
                          onChangeText={(v) => setForm({ ...form, start: v })}
                        />
                      </View>
                      <View style={{ flex: 1 }}>
                        <Field
                          label="Ends at"
                          placeholder="1:10"
                          value={form.end}
                          onChangeText={(v) => setForm({ ...form, end: v })}
                        />
                      </View>
                    </Row>
                    <Text variant="caption">For</Text>
                    <Chips
                      options={batchOptions}
                      value={form.batch}
                      onChange={(v) => setForm({ ...form, batch: v })}
                    />
                    <ButtonPair>
                      <Button
                        kind="outline"
                        title="Cancel"
                        onPress={() => setForm(null)}
                      />
                      <Button
                        title="Add bit"
                        loading={busy === "bit"}
                        onPress={saveBit}
                      />
                    </ButtonPair>
                  </View>
                </Card>
              ) : (
                <Button
                  small
                  kind="secondary"
                  icon="cut-outline"
                  title="Add a bit"
                  onPress={() =>
                    setForm({
                      songId: s.id,
                      name: "",
                      start: "",
                      end: "",
                      batch: "all",
                    })
                  }
                />
              )}
            </Section>
          );
        })
      )}
    </Screen>
  );
}
