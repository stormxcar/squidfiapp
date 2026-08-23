import { useCallback, useState } from "react";
import { useNavigation, usePreventRemove } from "@react-navigation/native";
import { useDialog } from "@/data/dialog-context";

type GuardOptions = {
  dirty: boolean;
  /** Return false when saving failed and the screen must remain open. */
  onSave: () => boolean | void | Promise<boolean | void>;
  /** Reset the draft before the navigation action is replayed. */
  onDiscard?: () => void;
};

type RequestLeave = (() => void) & {
  allowNextRemove: (action: () => void) => void;
};

/**
 * Protects a draft screen from accidental back navigation.
 *
 * It handles both the in-app back button (via requestLeave) and native/header
 * navigation actions (Android back, gesture, or router.replace). The dialog is
 * deliberately the same custom dialog used by the rest of the app.
 */
export function useUnsavedChangesGuard({ dirty, onSave, onDiscard }: GuardOptions) {
  const navigation = useNavigation();
  const { showDialog } = useDialog();
  const [allowRemove, setAllowRemove] = useState(false);

  const replay = useCallback(
    (action: () => void) => {
      // usePreventRemove observes the next render. Replaying on the next tick
      // prevents the original navigation action from opening the dialog again.
      setAllowRemove(true);
      onDiscard?.();
      setTimeout(action, 0);
    },
    [onDiscard],
  );

  const allowNextRemove = useCallback((action: () => void) => {
    setAllowRemove(true);
    setTimeout(action, 0);
  }, []);

  const saveAndReplay = useCallback(
    async (action: () => void) => {
      try {
        const result = await onSave();
        if (result === false) return;
        setAllowRemove(true);
        setTimeout(action, 0);
      } catch {
        // Save handlers are responsible for showing their contextual error.
      }
    },
    [onSave],
  );

  const openDialog = useCallback(
    (leave: () => void) => {
      showDialog({
        title: "Thay đổi chưa được lưu",
        message: "Bạn đang có nội dung mới. Hãy lưu lại hoặc bỏ thay đổi trước khi rời màn hình.",
        tone: "warning",
        icon: "save-outline",
        actions: [
          { label: "Ở lại", variant: "secondary" },
          { label: "Bỏ thay đổi", variant: "danger", onPress: () => replay(leave) },
          { label: "Lưu thay đổi", variant: "primary", onPress: () => void saveAndReplay(leave) },
        ],
      });
    },
    [replay, saveAndReplay, showDialog],
  );

  usePreventRemove(dirty && !allowRemove, ({ data }) => {
    openDialog(() => navigation.dispatch(data.action));
  });

  const requestLeave = useCallback(() => {
    if (!dirty) {
      navigation.goBack();
      return;
    }
    openDialog(() => navigation.goBack());
  }, [dirty, navigation, openDialog]);

  return Object.assign(requestLeave, { allowNextRemove }) as RequestLeave;
}
