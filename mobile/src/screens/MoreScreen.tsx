import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { useHotTheme } from '../context/ThemeContext';
import { Container, KeyboardSafeScroll, PageHeader, Card, Icon, type IconName } from '../components/ui';
import { CopilotDrawer } from '../components/CopilotDrawer';
import { Tokens } from '../theme/tokens';
import { SCREEN_COPY } from '../copy/plainWords';
import { useMoreViewModel } from '../viewmodels/useMoreViewModel';

export default function MoreScreen({ navigation }: any) {
  const { colors } = useHotTheme();
  const vm = useMoreViewModel();

  const Row = ({ icon, title, description, onPress }: { icon: IconName; title: string; description: string; onPress: () => void }) => (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      style={({ pressed }) => ({
        minHeight: 64,
        flexDirection: 'row',
        alignItems: 'center',
        gap: Tokens.spacing.md,
        paddingVertical: Tokens.spacing.sm,
        paddingHorizontal: Tokens.spacing.md,
        borderBottomWidth: 1,
        borderBottomColor: colors.surfaceBorder,
        backgroundColor: pressed ? colors.surfaceHighlight : 'transparent'
      })}
    >
      <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.accentSubtle }}>
        <Icon name={icon} size={22} color={colors.accent} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.textPrimary }}>{title}</Text>
        <Text style={{ fontSize: 14, lineHeight: 20, color: colors.textSecondary }}>{description}</Text>
      </View>
      <Icon name="chevronRight" size={20} color={colors.textSecondary} />
    </Pressable>
  );

  return (
    <KeyboardSafeScroll>
      <Container maxWidth={720} style={{ paddingVertical: Tokens.spacing.lg }}>
        <PageHeader eyebrow="Menu" icon="more" title={SCREEN_COPY.more.title} subtitle={SCREEN_COPY.more.subtitle} />
        <Card>
          {vm.items.map(item => (
            <Row key={item.key} icon={item.icon as IconName} title={item.title} description={item.description}
              onPress={() => navigation.navigate(item.route)} />
          ))}
          <Row icon="help" title="Ask HOT Copilot" description="Get answers about your purchases and wallets" onPress={vm.openCopilot} />
        </Card>
        <CopilotDrawer visible={vm.copilotOpen} onClose={vm.closeCopilot} onNavigate={(screen) => navigation.navigate(screen)} />
      </Container>
    </KeyboardSafeScroll>
  );
}
