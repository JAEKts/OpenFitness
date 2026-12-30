import { type ErrorBoundaryProps, router } from 'expo-router';
import { Linking, StyleSheet, View } from 'react-native';

import { Button, Header, Page, Txt } from '@/components/ui';

/** Takes the place of a page that stopped working. Without it, a phone closes the whole app. */
export function PageBroke({ error, retry }: ErrorBoundaryProps) {
  return (
    <Page header={<Header back={router.canGoBack()} title="This page broke" />}>
      <View style={styles.content}>
        <Txt>There’s a mistake in the app. What you logged is still there, and the other pages should work.</Txt>
        <Button label="Try again" onPress={retry} />
        <Button
          look="outlined"
          label="Report it on GitHub"
          onPress={() => Linking.openURL('https://github.com/JAEKts/OpenFitness/issues/new')}
        />
        <Txt quiet>Add this line to your report, so it’s easier to find:</Txt>
        <Txt selectable>{error.message}</Txt>
      </View>
    </Page>
  );
}

const styles = StyleSheet.create({ content: { gap: 12, paddingTop: 8 } });
