import { View } from 'react-native';

import { Header, LinkRow, Page, Rule, Txt } from '@/components/ui';
import { programs } from '@/lib/programs';
import { openPage } from '@/lib/open-page';

/** Plans to start from, for anyone who'd rather not make their own. */
export default function Programs() {
  return (
    <Page header={<Header back title="Programs" />}>
      <Txt quiet>
        Pick one by how many days you train and what you have. It goes in your templates, where you can change
        everything.
      </Txt>
      {programs.map(({ id, name, days, needs }) => (
        <View key={id}>
          <LinkRow
            label={name}
            detail={`${days}. ${needs}`}
            onPress={() => openPage({ pathname: '/program', params: { id } })}
          />
          <Rule />
        </View>
      ))}
    </Page>
  );
}
