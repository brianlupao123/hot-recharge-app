import { isolatedPreview, productionBuild } from '../core/config/endpoints';
import { useMemo } from 'react';
import type { HotPalette } from '../theme/sunlightVendorTheme';
import { useHotTheme } from '../context/ThemeContext';
import { useAuth } from '../context/AuthContext';
import { Button, Notice } from '../components/ui';
import React, { useState } from 'react';
import { StyleSheet } from 'react-native';
import { KeyboardSafeScroll, Container } from '../components/ui';
import { SESSION_ENDED_NOTICE } from '../copy/plainWords';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { LandingHero } from '../components/landing/LandingHero';
import { LandingServiceGrid } from '../components/landing/LandingServiceGrid';
import { LandingStepper } from '../components/landing/LandingStepper';
import { LandingFooter } from '../components/landing/LandingFooter';
import { ApkDownloadQrModal } from '../components/ApkDownloadQrModal';
import { Tokens } from '../theme/tokens';

export default function LandingScreen({ navigation }: any) {
  const { colors: palette } = useHotTheme();
  const styles = useMemo(() => createStyles(palette), [palette]);
  const [qrVisible, setQrVisible] = useState(false);
  const openDownload = isolatedPreview ? undefined : () => setQrVisible(true);

  const { preview, sessionExpiredNotice, dismissSessionExpiredNotice } = useAuth();
  return (
    <>
      <KeyboardSafeScroll includeBottomInset={false} style={styles.screen} contentContainerStyle={styles.content}>
        <LandingNavbar
          onSignInPress={() => navigation.navigate('Login')}
          onGetStartedPress={() => navigation.navigate('Login', { initialTab: 'signup' })}
          onNavLinkPress={() => navigation.navigate('Login')}
          onDownloadApkPress={openDownload}
        />
        {sessionExpiredNotice ? (
          <Container maxWidth={920} style={{ paddingTop: Tokens.spacing.md }}>
            <Notice
              tone="warning"
              live
              title={SESSION_ENDED_NOTICE.title}
              actionLabel={SESSION_ENDED_NOTICE.action}
              onAction={() => {
                dismissSessionExpiredNotice();
                navigation.navigate('Login');
              }}
            >
              {SESSION_ENDED_NOTICE.body}
            </Notice>
          </Container>
        ) : null}
        <LandingHero
          onSignInPress={() => navigation.navigate('Login')}
          onSignUpPress={() => navigation.navigate('Login', { initialTab: 'signup' })}
          onDownloadApkPress={openDownload}
        />
        {!productionBuild && (
          <Container maxWidth={920} style={{ paddingVertical: Tokens.spacing.md }}>
            <Button variant="secondary" onPress={() => { void preview().then(() => navigation.replace("MainTabs")); }}>Open demo preview</Button>
          </Container>
        )}
        <LandingServiceGrid
          onServiceSelect={() => navigation.navigate('Login')}
        />
        <LandingStepper />
        <LandingFooter />
      </KeyboardSafeScroll>

      <ApkDownloadQrModal visible={qrVisible} onClose={() => setQrVisible(false)} />
    </>
  );
}

const createStyles = (palette: HotPalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.canvas
  },
  content: {
    flexGrow: 1
  }
});
