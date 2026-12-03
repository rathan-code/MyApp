import {
  setAudioModeAsync,
  useAudioPlayer,
  useAudioPlayerStatus,
} from "expo-audio";
import { useEffect, useRef, useState } from "react";
import { View } from "react-native";

import { Button, Chips, ErrorBox, Row, Text, useColors } from "@/components/ui";
import { errorMessage, supabase } from "@/lib/supabase";
import type { PracticeBit, Song } from "@/lib/types";

export function clock(s: number) {
  const m = Math.floor(s / 60);
  return `${m}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
}

/** A signed link to a song in the private practice-audio bucket */
export async function songUrl(path: string): Promise<string> {
  const { data, error } = await supabase.storage
    .from("practice-audio")
    .createSignedUrl(path, 60 * 60);
  if (error || !data) throw error ?? new Error("Could not open the song");
  return data.signedUrl;
}

/** Decorative bars standing in for a waveform; the played part is coloured */
export function Bars({
  seed,
  progress,
  height = 44,
}: {
  seed: string;
  progress: number;
  height?: number;
}) {
  const c = useColors();
  const bars = barHeights(seed);
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: 2, height }}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {bars.map((b, i) => (
        <View
          key={i}
          style={{
            flex: 1,
            height: b * height,
            borderRadius: 2,
            backgroundColor: i / bars.length <= progress ? c.accent : c.border,
          }}
        />
      ))}
    </View>
  );
}

/** 42 bar heights (0–1) that look like a waveform, the same every time for a seed */
function barHeights(seed: string): number[] {
  let h = 0;
  for (const ch of seed) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const out: number[] = [];
  for (let i = 0; i < 42; i++) {
    h = (h * 1103515245 + 12345) >>> 0;
    const wave = Math.sin(i / 3.2) * 0.25 + 0.55;
    out.push(Math.max(0.15, Math.min(1, wave + ((h % 100) / 100 - 0.5) * 0.6)));
  }
  return out;
}

const REPEATS = [
  { value: "1", label: "1×" },
  { value: "3", label: "3×" },
  { value: "5", label: "5×" },
  { value: "0", label: "Loop" },
];
const GAPS = [
  { value: "0", label: "No gap" },
  { value: "2", label: "2 s" },
  { value: "5", label: "5 s" },
];
const SPEEDS = [
  { value: "0.75", label: "0.75×" },
  { value: "1", label: "1×" },
  { value: "1.25", label: "1.25×" },
];

/**
 * Plays one bit of a song again and again, with a gap between repeats (time to get back in position)
 * and a slower speed for learning.
 */
export function PracticePlayer({
  bit,
  song,
  studentId,
}: {
  bit: PracticeBit;
  song: Song;
  studentId?: string;
}) {
  const player = useAudioPlayer(null, { updateInterval: 100 });
  const status = useAudioPlayerStatus(player);
  const [repeats, setRepeats] = useState("3");
  const [gap, setGap] = useState("2");
  const [speed, setSpeed] = useState("1");
  const [round, setRound] = useState(0);
  const [running, setRunning] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The status listener reads the latest settings from here
  const live = useRef({
    running: false,
    waiting: false,
    round: 0,
    repeats: 3,
    gap: 2,
  });

  useEffect(() => {
    let alive = true;
    setAudioModeAsync({ playsInSilentMode: true }).catch(() => {});
    songUrl(song.file_path)
      .then((uri) => {
        if (!alive) return;
        player.replace({ uri });
        setReady(true);
      })
      .catch((e) => alive && setError(errorMessage(e)));
    return () => {
      alive = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [song.file_path, player]);

  // At the end of the bit: stop, wait the gap, go again
  useEffect(() => {
    const sub = player.addListener("playbackStatusUpdate", (st) => {
      const l = live.current;
      if (!l.running || l.waiting || !st.playing || st.currentTime < bit.end_s)
        return;
      player.pause();
      const next = l.round + 1;
      if (l.repeats && next >= l.repeats) {
        l.running = false;
        l.round = 0;
        setRunning(false);
        setRound(0);
        player.seekTo(bit.start_s);
        return;
      }
      l.round = next;
      l.waiting = true;
      setRound(next);
      setWaiting(true);
      timer.current = setTimeout(async () => {
        await player.seekTo(bit.start_s);
        player.play();
        live.current.waiting = false;
        setWaiting(false);
      }, l.gap * 1000);
    });
    return () => sub.remove();
  }, [player, bit]);

  async function start() {
    setError(null);
    live.current = {
      running: true,
      waiting: false,
      round: 0,
      repeats: Number(repeats),
      gap: Number(gap),
    };
    setRound(0);
    setRunning(true);
    player.setPlaybackRate(Number(speed));
    await player.seekTo(bit.start_s);
    player.play();
    if (studentId)
      supabase
        .rpc("log_practice", { p_bit_id: bit.id, p_student_id: studentId })
        .then(() => {});
  }

  function stop() {
    if (timer.current) clearTimeout(timer.current);
    live.current = {
      ...live.current,
      running: false,
      waiting: false,
      round: 0,
    };
    setWaiting(false);
    setRunning(false);
    setRound(0);
    player.pause();
  }
  const len = bit.end_s - bit.start_s;
  const progress = running
    ? Math.max(0, Math.min(1, (status.currentTime - bit.start_s) / len))
    : 0;

  return (
    <View style={{ gap: 12 }}>
      <ErrorBox message={error} />
      <Bars seed={bit.id} progress={progress} />
      <Row style={{ justifyContent: "space-between" }}>
        <Text variant="small" muted>
          {clock(bit.start_s)}
        </Text>
        <Text variant="small" muted>
          {running
            ? waiting
              ? "Get ready…"
              : `Round ${round + 1}${Number(repeats) ? ` of ${repeats}` : ""}`
            : `${Math.round(len)} s bit`}
        </Text>
        <Text variant="small" muted>
          {clock(bit.end_s)}
        </Text>
      </Row>
      <View style={{ gap: 6 }}>
        <Text variant="caption">Repeat</Text>
        <Chips
          options={REPEATS}
          value={repeats}
          onChange={(v) => {
            setRepeats(v);
            live.current.repeats = Number(v);
          }}
        />
        <Text variant="caption">Gap between repeats</Text>
        <Chips
          options={GAPS}
          value={gap}
          onChange={(v) => {
            setGap(v);
            live.current.gap = Number(v);
          }}
        />
        <Text variant="caption">Speed</Text>
        <Chips
          options={SPEEDS}
          value={speed}
          onChange={(v) => {
            setSpeed(v);
            player.setPlaybackRate(Number(v));
          }}
        />
      </View>
      {running ? (
        <Button kind="outline" icon="stop" title="Stop" onPress={stop} />
      ) : (
        <Button
          icon="play"
          title={ready ? "Play" : "Loading song…"}
          disabled={!ready}
          onPress={start}
        />
      )}
    </View>
  );
}
