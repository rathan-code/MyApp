import { CameraView, useCameraPermissions } from "expo-camera";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";

import { MemberSwitcher } from "@/components/member-bits";
import {
  Button,
  Card,
  EmptyState,
  ErrorBox,
  Field,
  Icon,
  Notice,
  Screen,
  Text,
  useColors,
} from "@/components/ui";
import { useApp } from "@/lib/app-state";
import { formatClock } from "@/lib/attendance";
import { errorMessage, supabase } from "@/lib/supabase";

type Result = {
  status: "present" | "late";
  action: "checked_in" | "checked_out" | "already";
  batch: string;
  at: string;
};

/** Scan the poster at the door (or type its code) to check in or out */
export default function CheckIn() {
  const params = useLocalSearchParams<{ student?: string }>();
  const { mode, memberships, children } = useApp();
  const pool = (mode === "parent" ? children : memberships).filter(
    (m) => m.status === "approved",
  );
  const [studentId, setStudentId] = useState(
    params.student ?? pool[0]?.id ?? null,
  );
  const student = pool.find((m) => m.id === studentId) ?? pool[0] ?? null;
  const [permission, requestPermission] = useCameraPermissions();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const lock = useRef(false);
  const [paused, setPaused] = useState(false);
  const c = useColors();

  async function submit(value: string) {
    if (!student || lock.current) return;
    lock.current = true;
    setPaused(true);
    setBusy(true);
    setError(null);
    const { data, error } = await supabase.rpc("check_in_qr", {
      p_student_id: student.id,
      p_code: value,
    });
    setBusy(false);
    if (error) {
      setError(errorMessage(error));
      // let them try again after a moment (stops the camera firing many times a second)
      setTimeout(() => {
        lock.current = false;
        setPaused(false);
      }, 2500);
      return;
    }
    setResult(data as Result);
  }

  if (!student) {
    return (
      <Screen>
        <EmptyState
          icon="qr-code-outline"
          title="Nothing to check in to"
          text="You need to be an approved student of an academy first."
        />
      </Screen>
    );
  }

  if (result) {
    const out = result.action === "checked_out";
    const late = result.status === "late";
    return (
      <Screen
        center
        footer={<Button title="Done" onPress={() => router.back()} />}
      >
        <View
          style={[
            styles.done,
            {
              backgroundColor: out
                ? c.infoSoft
                : late
                  ? c.warningSoft
                  : c.successSoft,
            },
          ]}
        >
          <Icon
            name={out ? "exit-outline" : "checkmark"}
            size={56}
            color={out ? c.info : late ? c.warning : c.success}
          />
        </View>
        <Text variant="title" center>
          {out
            ? "Checked out"
            : result.action === "already"
              ? "Already checked in"
              : late
                ? "Checked in · late"
                : "You’re checked in"}
        </Text>
        <Text muted center>
          {`${mode === "parent" ? `${student.full_name.split(" ")[0]} · ` : ""}${result.batch} · ${formatClock(result.at)}`}
        </Text>
        {!out && student.academy ? (
          <Text variant="small" muted center>
            {mode === "parent"
              ? "Marked as present."
              : "Your parents got an alert. Have a great class!"}
          </Text>
        ) : null}
      </Screen>
    );
  }

  const canScan = Platform.OS !== "web" || typeof navigator !== "undefined";

  return (
    <Screen>
      <MemberSwitcher
        members={pool}
        value={student.id}
        onChange={setStudentId}
        kind={mode === "parent" ? "child" : "academy"}
      />
      {canScan &&
        (permission?.granted ? (
          <View style={styles.cameraBox}>
            <CameraView
              style={StyleSheet.absoluteFill}
              facing="back"
              barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
              onBarcodeScanned={
                busy || paused ? undefined : (r) => submit(r.data)
              }
            />
            <View style={styles.frame} pointerEvents="none" />
          </View>
        ) : (
          <Card style={{ alignItems: "center", paddingVertical: 26, gap: 10 }}>
            <Icon name="camera-outline" size={36} color={c.accent} />
            <Text variant="label" center>
              Scan the QR poster at the door
            </Text>
            <Text variant="small" muted center>
              StudioPass uses the camera only to read the QR.
            </Text>
            <Button
              title={
                permission && !permission.canAskAgain
                  ? "Camera is blocked in settings"
                  : "Turn on camera"
              }
              icon="scan"
              disabled={!!permission && !permission.canAskAgain}
              onPress={requestPermission}
            />
          </Card>
        ))}
      <ErrorBox message={error} />
      <Field
        label="No camera? Type the code under the QR"
        placeholder="8 letters and numbers"
        value={code}
        onChangeText={(v) => {
          setCode(v.toUpperCase());
          lock.current = false;
        }}
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={12}
        icon="keypad-outline"
      />
      <Button
        title="Check in"
        loading={busy}
        disabled={code.replace(/[^A-Z0-9]/gi, "").length < 6}
        onPress={() => submit(code)}
      />
      <Notice tone="neutral" icon="information-circle-outline">
        <Text variant="small" muted>
          {`Opens ${student.academy?.checkin_open_before_min ?? 15} min before class. Scan again when you leave to check out.`}
        </Text>
      </Notice>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cameraBox: {
    height: 300,
    borderRadius: 20,
    overflow: "hidden",
    backgroundColor: "#000",
    alignItems: "center",
    justifyContent: "center",
  },
  frame: {
    width: 200,
    height: 200,
    borderRadius: 24,
    borderWidth: 3,
    borderColor: "rgba(255,255,255,0.9)",
  },
  done: {
    width: 110,
    height: 110,
    borderRadius: 55,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 40,
  },
});
