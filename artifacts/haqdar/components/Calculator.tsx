import React, { useState, useCallback, useRef } from "react";
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  Platform,
  Linking,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import * as Haptics from "expo-haptics";
import * as Location from "expo-location";
import { useHotkeys } from "@/context/HotkeyContext";

const DOMAIN = process.env.EXPO_PUBLIC_DOMAIN ?? "";
const API_BASE = DOMAIN ? `https://${DOMAIN}/api` : "/api";

interface Props {
  onSecretTriggered: () => void;
}

type BtnType = "digit" | "operator" | "special" | "equals";

interface CalcBtn {
  label: string;
  type: BtnType;
  wide?: boolean;
}

const BUTTONS: CalcBtn[][] = [
  [
    { label: "AC", type: "special" },
    { label: "+/-", type: "special" },
    { label: "%", type: "special" },
    { label: "÷", type: "operator" },
  ],
  [
    { label: "7", type: "digit" },
    { label: "8", type: "digit" },
    { label: "9", type: "digit" },
    { label: "×", type: "operator" },
  ],
  [
    { label: "4", type: "digit" },
    { label: "5", type: "digit" },
    { label: "6", type: "digit" },
    { label: "−", type: "operator" },
  ],
  [
    { label: "1", type: "digit" },
    { label: "2", type: "digit" },
    { label: "3", type: "digit" },
    { label: "+", type: "operator" },
  ],
  [
    { label: "0", type: "digit", wide: true },
    { label: ".", type: "digit" },
    { label: "=", type: "equals" },
  ],
];

export default function Calculator({ onSecretTriggered }: Props) {
  const insets = useSafeAreaInsets();
  const { getHotkeyForKey, sosNumber } = useHotkeys();
  const [display, setDisplay] = useState("0");
  const [prevValue, setPrevValue] = useState<number | null>(null);
  const [operator, setOperator] = useState<string | null>(null);
  const [waitingForOperand, setWaitingForOperand] = useState(false);
  const [secretBuffer, setSecretBuffer] = useState("");
  const lastPercentRef = useRef<number>(0);

  const checkSecret = useCallback(
    (newBuffer: string) => {
      if (newBuffer.endsWith("9911=")) {
        onSecretTriggered();
        setSecretBuffer("");
        return true;
      }
      return false;
    },
    [onSecretTriggered]
  );

  const haptic = () => {
    if (Platform.OS !== "web") {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const sendSosMessage = useCallback(async (number: string) => {
    if (Platform.OS !== "web") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }

    let locationText = "";
    try {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status === "granted") {
        const loc = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        const { latitude, longitude } = loc.coords;
        locationText = ` My location: https://maps.google.com/?q=${latitude},${longitude}`;
      }
    } catch {
      // location unavailable — send without it
    }

    const message = `I need help!${locationText}`;
    try {
      await fetch(`${API_BASE}/sos/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ to: number, message }),
      });
    } catch {
      // fail silently — this is a discreet emergency feature
    }
  }, []);

  const handlePress = useCallback(
    (btn: CalcBtn) => {
      haptic();

      if (btn.type === "digit") {
        const digit = btn.label;
        const nb = secretBuffer + digit;
        setSecretBuffer(nb);
        checkSecret(nb);

        if (waitingForOperand) {
          setDisplay(digit === "." ? "0." : digit);
          setWaitingForOperand(false);
        } else {
          setDisplay((prev) => {
            if (digit === "." && prev.includes(".")) return prev;
            if (prev === "0" && digit !== ".") return digit;
            return prev + digit;
          });
        }
        return;
      }

      if (btn.type === "special") {
        if (btn.label === "AC") {
          setDisplay("0");
          setPrevValue(null);
          setOperator(null);
          setWaitingForOperand(false);
          setSecretBuffer("");
          lastPercentRef.current = 0;
        } else if (btn.label === "+/-") {
          const raw = display.trim();
          const isSingleDigit = /^[0-9]$/.test(raw);
          const hotkey = isSingleDigit ? getHotkeyForKey(raw) : undefined;
          const target = hotkey ? hotkey.phoneNumber : raw.replace(/[^0-9+]/g, "");

          if (target.length > 0 && target !== "0") {
            if (Platform.OS !== "web") {
              Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
            }
            Linking.openURL(`tel:${target}`).catch(() => {});
          } else {
            setDisplay((prev) =>
              prev.startsWith("-") ? prev.slice(1) : "-" + prev
            );
          }
        } else if (btn.label === "%") {
          const now = Date.now();
          const timeSinceLast = now - lastPercentRef.current;

          if (timeSinceLast < 800) {
            // Double-tap % — send SOS if configured
            lastPercentRef.current = 0;
            if (sosNumber) {
              void sendSosMessage(sosNumber);
            }
            // Don't modify display on SOS trigger
          } else {
            lastPercentRef.current = now;
            setDisplay((prev) => String(parseFloat(prev) / 100));
          }
        }
        return;
      }

      if (btn.type === "operator") {
        const nb = secretBuffer + btn.label;
        setSecretBuffer(nb);
        lastPercentRef.current = 0;
        const current = parseFloat(display);
        if (prevValue !== null && operator && !waitingForOperand) {
          const result = calculate(prevValue, current, operator);
          setDisplay(String(result));
          setPrevValue(result);
        } else {
          setPrevValue(current);
        }
        setOperator(btn.label);
        setWaitingForOperand(true);
        return;
      }

      if (btn.type === "equals") {
        const nb = secretBuffer + "=";
        const triggered = checkSecret(nb);
        if (!triggered) setSecretBuffer(nb);
        lastPercentRef.current = 0;

        const current = parseFloat(display);
        if (prevValue !== null && operator) {
          const result = calculate(prevValue, current, operator);
          setDisplay(String(result));
          setPrevValue(null);
          setOperator(null);
          setWaitingForOperand(true);
        }
      }
    },
    [display, prevValue, operator, waitingForOperand, secretBuffer, checkSecret, getHotkeyForKey, sosNumber, sendSosMessage]
  );

  const calculate = (a: number, b: number, op: string): number => {
    switch (op) {
      case "+": return a + b;
      case "−": return a - b;
      case "×": return a * b;
      case "÷": return b !== 0 ? a / b : 0;
      default: return b;
    }
  };

  const formatDisplay = (val: string) => {
    const num = parseFloat(val);
    if (isNaN(num)) return val;
    if (Math.abs(num) > 1e12) return num.toExponential(4);
    const formatted = parseFloat(num.toPrecision(10)).toString();
    return val.endsWith(".") ? formatted + "." : formatted;
  };

  const displayLen = formatDisplay(display).length;
  const fontSize = displayLen > 12 ? 36 : displayLen > 8 ? 52 : 72;

  return (
    <View
      style={[
        styles.container,
        {
          paddingTop: Platform.OS === "web" ? 67 : insets.top,
          paddingBottom: Platform.OS === "web" ? 34 : insets.bottom,
        },
      ]}
    >
      <View style={styles.display}>
        <Text style={[styles.displayText, { fontSize }]} numberOfLines={1} adjustsFontSizeToFit>
          {formatDisplay(display)}
        </Text>
      </View>
      <View style={styles.buttons}>
        {BUTTONS.map((row, ri) => (
          <View key={ri} style={styles.row}>
            {row.map((btn) => (
              <TouchableOpacity
                key={btn.label}
                style={[
                  styles.btn,
                  btn.wide && styles.btnWide,
                  btn.type === "operator" && styles.btnOperator,
                  btn.type === "special" && styles.btnSpecial,
                  btn.type === "equals" && styles.btnOperator,
                ]}
                onPress={() => handlePress(btn)}
                activeOpacity={0.7}
              >
                <Text
                  style={[
                    styles.btnText,
                    (btn.type === "operator" || btn.type === "equals") &&
                      styles.btnTextOperator,
                    btn.type === "special" && styles.btnTextSpecial,
                  ]}
                >
                  {btn.label}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        ))}
      </View>
    </View>
  );
}

const BTN_SIZE = 80;
const BTN_GAP = 12;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#1C1C1E",
    justifyContent: "flex-end",
    paddingHorizontal: 16,
  },
  display: {
    paddingHorizontal: 8,
    paddingBottom: 24,
    alignItems: "flex-end",
  },
  displayText: {
    color: "#FFFFFF",
    fontWeight: "200" as const,
    letterSpacing: -2,
  },
  buttons: {
    gap: BTN_GAP,
    paddingBottom: 8,
  },
  row: {
    flexDirection: "row",
    gap: BTN_GAP,
    justifyContent: "center",
  },
  btn: {
    width: BTN_SIZE,
    height: BTN_SIZE,
    borderRadius: BTN_SIZE / 2,
    backgroundColor: "#3A3A3C",
    alignItems: "center",
    justifyContent: "center",
  },
  btnWide: {
    width: BTN_SIZE * 2 + BTN_GAP,
    alignItems: "flex-start",
    paddingLeft: 28,
  },
  btnOperator: {
    backgroundColor: "#FF9500",
  },
  btnSpecial: {
    backgroundColor: "#636366",
  },
  btnText: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "400" as const,
  },
  btnTextOperator: {
    color: "#FFFFFF",
    fontSize: 34,
    fontWeight: "300" as const,
  },
  btnTextSpecial: {
    color: "#000000",
    fontSize: 26,
    fontWeight: "500" as const,
  },
});
