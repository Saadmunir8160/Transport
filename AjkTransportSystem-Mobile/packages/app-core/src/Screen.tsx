import type { ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Backdrop, IconButton, Text, readableColumn, spacing, useLocale, useTheme } from '@azadmove/ui';

/** height of the photo header band, below the status bar */
const HEADER = 112;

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
      {/* a clear photo band behind the title; forms and lists sit on the plain page below */}
      <Backdrop band height={HEADER + 28 + insets.top} />
      {(back || title || right) && (
        <View style={styles.header}>
          {back && router.canGoBack() && <IconButton icon="back" accessibilityLabel={t('common.back')} onPress={() => router.back()} />}
          {title && (
            <Text variant="title" style={styles.title} numberOfLines={1} accessibilityRole="header">
              {title}
            </Text>
          )}
          {/* wrapped: a Button sets its own alignSelf, which would lift it to the top of the band */}
          {right && <View style={styles.right}>{right}</View>}
        </View>
      )}
      {body}
      {footer && (
        <View style={[styles.footer, { paddingBottom: (nav ? 0 : insets.bottom) + spacing.lg, borderTopColor: colors.border }]}>
          <View style={styles.footerInner}>{footer}</View>
        </View>
      )}
      {nav}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  // the header owns the photo band: back button and title sit at its foot, content starts below it
  header: {
    ...readableColumn,
    minHeight: HEADER,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
  },
  title: { flex: 1 },
  right: { alignSelf: 'flex-end' },
  body: { ...readableColumn, paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl, gap: spacing.lg },
  footer: { paddingHorizontal: spacing.xl, paddingTop: spacing.md, borderTopWidth: StyleSheet.hairlineWidth },
  footerInner: { ...readableColumn, gap: spacing.sm },
});
