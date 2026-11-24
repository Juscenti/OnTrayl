import { StyleSheet, Text, View } from 'react-native';

// @rnmapbox/maps is native-only; the web build shows a placeholder.
export function RunMap() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>The map is available in the Android and iOS apps.</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000' },
  text: { color: '#fff' },
});
