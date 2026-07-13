import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { NONS_PRIMARY } from '@/lib/media';

// Small reusable confirmation dialog — port of nons-library's
// ConfirmModal.tsx. Centered overlay rather than a bottom sheet, since it's
// typically opened from on top of another sheet (e.g. a collection's
// rename/delete sheet) and a second bottom sheet stacked on the first would
// read as broken.

const DANGER_COLOR = '#ff6b6b';

interface ConfirmDialogProps {
  visible: boolean;
  title: string;
  message?: string;
  confirmText?: string;
  cancelText?: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}

export function ConfirmDialog({
  visible,
  title,
  message,
  confirmText = 'Confirm',
  cancelText = 'Cancel',
  danger = true,
  busy = false,
  onConfirm,
  onCancel,
}: ConfirmDialogProps) {
  const theme = useTheme();

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : onCancel}>
        <Pressable onPress={() => {}}>
          <ThemedView type="backgroundElement" style={styles.dialog}>
            <ThemedText type="smallBold" style={styles.title}>
              {title}
            </ThemedText>
            {message ? (
              <ThemedText type="small" themeColor="textSecondary" style={styles.message}>
                {message}
              </ThemedText>
            ) : null}
            <View style={styles.actions}>
              <Pressable onPress={onCancel} disabled={busy} style={styles.actionButton} hitSlop={8}>
                <Text style={[styles.actionText, { color: theme.textSecondary }]}>{cancelText}</Text>
              </Pressable>
              <Pressable onPress={onConfirm} disabled={busy} style={styles.actionButton} hitSlop={8}>
                {busy ? (
                  <ActivityIndicator size="small" color={danger ? DANGER_COLOR : NONS_PRIMARY} />
                ) : (
                  <Text style={[styles.actionText, styles.confirmText, { color: danger ? DANGER_COLOR : NONS_PRIMARY }]}>
                    {confirmText}
                  </Text>
                )}
              </Pressable>
            </View>
          </ThemedView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  dialog: {
    width: '100%',
    maxWidth: 340,
    borderRadius: Spacing.three,
    padding: Spacing.four,
  },
  title: {
    marginBottom: Spacing.one,
  },
  message: {
    marginBottom: Spacing.three,
  },
  actions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: Spacing.four,
  },
  actionButton: {
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.one,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '600',
  },
  confirmText: {
    fontWeight: '700',
  },
});
