import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Backdrop, IconButton, Text, seedFrom, spacing, useLocale, useTheme } from '@azadmove/ui';

/**
 * Standard screen: safe areas, optional back button and title, scrolling
 * body, keyboard avoidance and an optional pinned footer (primary action).
 */
export function Screen({
  title,
  back = true,
  children,
  footer,
  scroll = true,
  right,
  nav,
}: {
  title?: string;
  back?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
  right?: ReactNode;
  /** bottom tab bar of the main screens; it handles the bottom safe area itself */
  nav?: ReactNode;
}) {
  const { colors } = useTheme();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();

  const body = scroll ? (
    <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.body, styles.fill]}>{children}</View>
  );

  return (
    <KeyboardAvoidingView behavior="height" style={[styles.fill, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      <Backdrop seed={seedFrom(title)} height={260 + insets.top} />
      {(back || title || right) && (
        <View style={styles.header}>
          {back && router.canGoBack() && <IconButton icon="back" accessibilityLabel={t('common.back')} onPress={() => router.back()} />}
          {title && (
            <Text variant="heading" style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          )}
          {right}
        </View>
      )}
      {body}
      {footer && <View style={[styles.footer, { paddingBottom: (nav ? 0 : insets.bottom) + spacing.lg, borderTopColor: colors.border }]}>{footer}</View>}
      {nav}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingHorizontal: spacing.xl, paddingVertical: spacing.md },
  title: { flex: 1 },
  body: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, gap: spacing.sm, borderTopWidth: StyleSheet.hairlineWidth },
});
