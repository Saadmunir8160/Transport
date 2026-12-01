import { useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useTheme } from '../providers';
import { radius, spacing } from '../tokens';
import { ContourField } from '../brand/ContourArt';
import { Icon, type IconName } from '../icons/Icon';
import { Button } from './Button';
import { Text } from './Text';

/**
 * Empty and error states share one layout: a contour texture, an icon in a
 * soft tile, a clear title, one sentence, and at most one action.
 */
export function StateView({
  kind = 'empty',
  icon,
  title,
  body,
  actionLabel,
  onAction,
}: {
  kind?: 'empty' | 'error';
  icon?: IconName;
  title: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  const { colors } = useTheme();
  const [size, setSize] = useState({ w: 0, h: 0 });
  const onLayout = (e: LayoutChangeEvent) =>
    setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });

  return (
    <View style={styles.state} onLayout={onLayout} accessibilityRole={kind === 'error' ? 'alert' : undefined}>
      {size.w > 0 && (
        <ContourField width={size.w} height={size.h} seed={kind === 'error' ? 13 : 5} opacity={0.045} />
      )}
      <View
        style={[
          styles.stateIcon,
          { backgroundColor: kind === 'error' ? colors.dangerSoft : colors.accentSoft },
        ]}>
        <Icon name={icon ?? (kind === 'error' ? 'alert' : 'ridge')} size={30} color={kind === 'error' ? 'danger' : 'primary'} />
      </View>
      <Text variant="heading" align="center">
        {title}
      </Text>
      {body && (
        <Text variant="body" color="textMuted" align="center" style={styles.stateBody}>
          {body}
        </Text>
      )}
      {actionLabel && onAction && (
        <Button label={actionLabel} onPress={onAction} variant={kind === 'error' ? 'primary' : 'secondary'} size="md" style={{ alignSelf: 'center' }} />
      )}
    </View>
  );
}

/** Slides in from the top while the device has no connection. */
export function OfflineBanner({ visible, title, hint }: { visible: boolean; title: string; hint?: string }) {
  const { colors } = useTheme();
  if (!visible) return null;
  return (
    <Animated.View
      entering={FadeInUp.duration(240)}
      exiting={FadeOutUp.duration(180)}
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.banner, { backgroundColor: colors.text }]}>
      <Icon name="wifiOff" size={20} tint={colors.background} />
      <View style={{ flex: 1 }}>
        <Text variant="bodyStrong" style={{ color: colors.background }}>
          {title}
        </Text>
        {hint && (
          <Text variant="caption" style={{ color: colors.background, opacity: 0.8 }}>
            {hint}
          </Text>
        )}
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  state: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xxxl,
    paddingHorizontal: spacing.xl,
    overflow: 'hidden',
    borderRadius: radius.lg,
  },
  stateIcon: {
    width: 64,
    height: 64,
    borderRadius: radius.lg,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  stateBody: { maxWidth: 300 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.md,
  },
});
