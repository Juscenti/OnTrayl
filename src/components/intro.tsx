import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { F, light } from '@/theme';

let played = false;

/**
 * V1 zine intro: TRAYL stamps onto torn paper, the tagline slides in, then it fades away.
 * Total ≤ 1.5 s, plays once per cold start, and never blocks touches (pointerEvents none),
 * so an already-loaded app is usable underneath it.
 */
export function Intro() {
  const [show, setShow] = useState(!played);
  const [stamp] = useState(() => new Animated.Value(0));
  const [tag] = useState(() => new Animated.Value(0));
  const [fade] = useState(() => new Animated.Value(1));

  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
    if (played) return;
    played = true;
    Animated.sequence([
      Animated.timing(stamp, { toValue: 1, duration: 380, easing: Easing.out(Easing.back(2)), useNativeDriver: true }),
      Animated.timing(tag, { toValue: 1, duration: 320, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      Animated.delay(450),
      Animated.timing(fade, { toValue: 0, duration: 300, useNativeDriver: true }),
    ]).start(() => setShow(false));
  }, [stamp, tag, fade]);

  if (!show) return null;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, styles.root, { opacity: fade }]}>
      <ZineBackdrop />
      <Animated.Text
        style={[
          styles.word,
          {
            opacity: stamp,
            transform: [
              { scale: stamp.interpolate({ inputRange: [0, 1], outputRange: [1.6, 1] }) },
              { rotate: '-3deg' },
            ],
          },
        ]}>
        TRAYL
      </Animated.Text>
      <Animated.Text
        style={[
          styles.tag,
          { opacity: tag, transform: [{ translateX: tag.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] },
        ]}>
        a running zine{'\n'}you carry in your ear
      </Animated.Text>
    </Animated.View>
  );
}

/** Torn brick sheet and a forest-green corner over paper, like the V1 cover. */
export function ZineBackdrop() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={styles.brick} />
      <View style={styles.green} />
      <View style={styles.paper} />
      <View style={styles.underline} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { backgroundColor: light.bg, alignItems: 'center', justifyContent: 'center', zIndex: 1000 },
  brick: {
    position: 'absolute',
    left: -60,
    bottom: -40,
    width: '85%',
    height: '55%',
    backgroundColor: light.brick,
    borderTopRightRadius: 220,
    borderTopLeftRadius: 40,
    transform: [{ rotate: '8deg' }],
  },
  green: {
    position: 'absolute',
    right: -80,
    top: -60,
    width: '60%',
    height: '30%',
    backgroundColor: light.accent,
    borderBottomLeftRadius: 180,
    transform: [{ rotate: '-10deg' }],
  },
  paper: {
    position: 'absolute',
    left: '8%',
    right: '8%',
    top: '30%',
    height: '34%',
    backgroundColor: '#F6F0E2',
    borderRadius: 6,
    transform: [{ rotate: '-2deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 12,
    elevation: 4,
  },
  underline: {
    position: 'absolute',
    left: '22%',
    right: '18%',
    top: '57%',
    height: 3,
    backgroundColor: light.brick,
    transform: [{ rotate: '-4deg' }],
  },
  word: { fontFamily: F.zine, fontSize: 76, color: light.accent, letterSpacing: 4 },
  tag: { fontFamily: F.serifItalic, fontSize: 22, lineHeight: 26, color: light.brick, marginTop: 8, textAlign: 'center' },
});

