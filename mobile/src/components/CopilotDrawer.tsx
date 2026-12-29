import React from 'react';
import { Modal, ScrollView, Text, View } from 'react-native';
import { Button, Input } from './ui';
import { useHotTheme } from '../context/ThemeContext';
import { useAssistantViewModel } from '../viewmodels/useAssistantViewModel';
import { COPILOT_SCOPE } from '../copy/plainWords';
import type { AssistantRoute } from '../data/repositories/assistantRepository';

const questions = ['Which wallet pays for ZESA?', 'Calculate ZESA units for $10', 'Why did my last recharge fail?', 'NetOne PIN or any-network airtime?'];

export function CopilotDrawer({ visible, onClose, onNavigate }: { visible: boolean; onClose: () => void; onNavigate: (route: AssistantRoute) => void }) {
  const vm = useAssistantViewModel();
  const { colors } = useHotTheme();
  const route = vm.response?.route;
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <View style={{ flex: 1, backgroundColor: colors.scrim, justifyContent: 'flex-end' }}>
        <View accessibilityViewIsModal style={{ maxHeight: '90%', width: '100%', maxWidth: 640, alignSelf: 'center', backgroundColor: colors.surface,
          padding: 20, borderTopLeftRadius: 24, borderTopRightRadius: 24 }}>
          <ScrollView keyboardShouldPersistTaps="handled">
            <Text accessibilityRole="header" style={{ color: colors.textPrimary, fontSize: 24, fontWeight: '800', marginBottom: 8 }}>HOT Copilot</Text>
            <Text style={{ color: colors.textSecondary, fontSize: 14, lineHeight: 20, marginBottom: 12 }}>{COPILOT_SCOPE}</Text>
            {questions.map(question => <Button key={question} variant="ghost" onPress={() => vm.ask(question)}>{question}</Button>)}
            <Input label="Your question" maxLength={200} value={vm.question} onChangeText={vm.setQuestion} error={vm.error} />
            <Button disabled={!vm.question.trim() || vm.loading} loading={vm.loading} onPress={() => vm.ask()}>Ask Copilot</Button>
            {vm.response && <Text accessibilityLiveRegion="polite" style={{ color: colors.textPrimary, lineHeight: 22, marginVertical: 12 }}>{vm.response.answer}</Text>}
            {route && <Button variant="secondary" onPress={() => { onClose(); onNavigate(route); }}>Open {route}</Button>}
            <Button variant="ghost" onPress={onClose}>Close</Button>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}
