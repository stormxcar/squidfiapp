import { useEffect, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import { radius, space } from "@/theme/tokens";
import { useTheme } from "@/theme/theme-context";
import { playSound } from "@/lib/sound-effects";

export type SelectOption<T extends string> = {
  value: T;
  label: string;
  description?: string;
  icon?: keyof typeof Ionicons.glyphMap;
};

export function SelectionSheet<T extends string>({
  visible,
  title,
  value,
  options,
  onSelect,
  onClose,
}: {
  visible: boolean;
  title: string;
  value: T;
  options: SelectOption<T>[];
  onSelect: (value: T) => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  useEffect(() => {
    if (visible) playSound("transition");
  }, [visible]);
  return (
    <Modal
      transparent
      visible={visible}
      animationType="slide"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <SafeAreaView
        style={[styles.overlay, { backgroundColor: colors.overlay }]}
        edges={["bottom"]}
      >
        <Pressable
          accessibilityLabel="Đóng danh sách lựa chọn"
          style={StyleSheet.absoluteFill}
          onPress={onClose}
        />
        <View
          style={[styles.sheet, { backgroundColor: colors.surface }]}
          accessibilityViewIsModal
        >
          <View style={[styles.handle, { backgroundColor: colors.mist }]} />
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.ink }]}>{title}</Text>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Đóng"
              onPress={onClose}
              style={styles.close}
            >
              <Ionicons name="close" size={21} color={colors.ink} />
            </Pressable>
          </View>
          <ScrollView
            style={styles.list}
            contentContainerStyle={styles.listContent}
            showsVerticalScrollIndicator={false}
          >
            {options.map((option) => {
              const selected = option.value === value;
              return (
                <Pressable
                  key={option.value}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  onPress={() => {
                    onSelect(option.value);
                    onClose();
                  }}
                  style={({ pressed }) => [
                    styles.option,
                    {
                      backgroundColor: selected
                        ? colors.tideSoft
                        : colors.paper,
                      borderColor: selected ? colors.tide : colors.mist,
                    },
                    pressed && styles.pressed,
                  ]}
                >
                  {option.icon ? (
                    <View
                      style={[
                        styles.icon,
                        {
                          backgroundColor: selected
                            ? colors.tide
                            : colors.surface,
                        },
                      ]}
                    >
                      <Ionicons
                        name={option.icon}
                        size={19}
                        color={selected ? colors.white : colors.tide}
                      />
                    </View>
                  ) : null}
                  <View style={styles.optionBody}>
                    <Text numberOfLines={1} ellipsizeMode="tail" style={[styles.optionLabel, { color: colors.ink }]}>
                      {option.label}
                    </Text>
                    {option.description ? (
                      <Text
                        numberOfLines={2}
                        ellipsizeMode="tail"
                        style={[styles.description, { color: colors.inkMuted }]}
                      >
                        {option.description}
                      </Text>
                    ) : null}
                  </View>
                  <Ionicons
                    name={selected ? "checkmark-circle" : "ellipse-outline"}
                    size={22}
                    color={selected ? colors.tide : colors.inkMuted}
                  />
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      </SafeAreaView>
    </Modal>
  );
}

export function SelectField<T extends string>({
  icon,
  label,
  value,
  options,
  onChange,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: T;
  options: SelectOption<T>[];
  onChange: (value: T) => void;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);
  const selected = options.find((option) => option.value === value);
  return (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={`${label}, ${selected?.label ?? value}`}
        onPress={() => setOpen(true)}
        style={({ pressed }) => [
          styles.field,
          { borderBottomColor: colors.mist },
          pressed && styles.pressed,
        ]}
      >
        <View style={[styles.fieldIcon, { backgroundColor: colors.tideSoft }]}>
          <Ionicons name={icon} size={19} color={colors.tide} />
        </View>
        <View style={styles.fieldBody}>
          <Text style={[styles.fieldLabel, { color: colors.inkMuted }]}>
            {label}
          </Text>
          <Text style={[styles.fieldValue, { color: colors.ink }]}>
            {selected?.label ?? value}
          </Text>
        </View>
        <Ionicons name="chevron-down" size={18} color={colors.inkMuted} />
      </Pressable>
      <SelectionSheet
        visible={open}
        title={`Chọn ${label.toLocaleLowerCase("vi")}`}
        value={value}
        options={options}
        onSelect={onChange}
        onClose={() => setOpen(false)}
      />
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: "flex-end" },
  sheet: {
    width: "100%",
    alignSelf: "stretch",
    maxHeight: "76%",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingTop: space.sm,
  },
  handle: {
    width: 42,
    height: 4,
    borderRadius: radius.pill,
    alignSelf: "center",
  },
  header: {
    width: "100%",
    minHeight: 58,
    paddingHorizontal: space.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "nowrap",
  },
  title: { flex: 1, minWidth: 0, fontFamily: "BeVietnamPro_700Bold", fontSize: 18 },
  close: {
    width: 42,
    height: 42,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
  },
  list: { flexGrow: 0 },
  listContent: {
    paddingHorizontal: space.lg,
    paddingBottom: space.xl,
    gap: space.sm,
  },
  option: {
    width: "100%",
    alignSelf: "stretch",
    minHeight: 62,
    borderRadius: radius.card,
    borderWidth: 1,
    padding: space.md,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
  },
  icon: {
    width: 38,
    height: 38,
    borderRadius: radius.pill,
    alignItems: "center",
    justifyContent: "center",
    marginRight: space.md,
    flexShrink: 0,
  },
  optionBody: { flex: 1, minWidth: 0, marginRight: space.sm },
  optionLabel: { fontFamily: "BeVietnamPro_600SemiBold", fontSize: 13 },
  description: {
    fontFamily: "BeVietnamPro_400Regular",
    fontSize: 10,
    lineHeight: 15,
    marginTop: 2,
  },
  pressed: { opacity: 0.72, transform: [{ scale: 0.985 }] },
  field: {
    width: "100%",
    alignSelf: "stretch",
    minHeight: 67,
    flexDirection: "row",
    flexWrap: "nowrap",
    alignItems: "center",
    borderBottomWidth: 1,
  },
  fieldIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.field,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  fieldBody: { flex: 1, minWidth: 0, marginLeft: space.md, marginRight: space.sm },
  fieldLabel: { fontFamily: "BeVietnamPro_400Regular", fontSize: 9 },
  fieldValue: {
    fontFamily: "BeVietnamPro_600SemiBold",
    fontSize: 13,
    marginTop: 2,
    flexShrink: 1,
  },
});
