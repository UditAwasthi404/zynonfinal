import { Alert } from "react-native";

/**
 * Native confirm for destructive actions (delete, block, log out). Resolves
 * true only if the user taps the destructive button.
 */
export function confirmDestructive(
  title: string,
  message: string | undefined,
  confirmLabel = "Delete",
): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      title,
      message,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        { text: confirmLabel, style: "destructive", onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    );
  });
}
