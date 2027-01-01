import { Linking, Platform } from 'react-native';

import { Rows } from '@/components/card';
import { Section } from '@/components/section';
import { Header, LinkRow, Page, Txt } from '@/components/ui';
import { appVersion, sourceCode } from '@/lib/about-app';
import { openPage } from '@/lib/open-page';

/** Starts a report with the two things that everyone asks for first. You see all of it before you send it. */
function report() {
  const phone = Platform.OS === 'web' ? 'a browser' : `${Platform.OS === 'ios' ? 'iOS' : 'Android'} ${phoneVersion()}`;
  const text = `What happened, and what did you expect?\n\n\n\nOpenFitness ${appVersion} on ${phone}`;
  Linking.openURL(`${sourceCode}/issues/new?body=${encodeURIComponent(text)}`);
}
const phoneVersion = () => (Platform.OS === 'android' ? Platform.constants.Release : String(Platform.Version));

export default function About() {
  const links: { label: string; detail: string; to: () => void; leaves?: boolean }[] = [
    { label: 'What’s new', detail: 'In each version', to: () => openPage('/settings/whats-new') },
    {
      label: 'How the numbers are worked out',
      detail: 'Your target, your burn and the food lists',
      to: () => Linking.openURL(`${sourceCode}/blob/main/docs/how-it-works.md`),
      leaves: true,
    },
    { label: 'Report a problem', detail: 'Or ask for something. You need a GitHub account.', to: report, leaves: true },
    {
      label: 'Its code',
      detail: 'For anyone to read, change and share',
      to: () => Linking.openURL(sourceCode),
      leaves: true,
    },
    {
      label: 'Credits',
      detail: 'Where the lists come from, and the code it’s built on',
      to: () => openPage('/credits'),
    },
  ];
  return (
    <Page header={<Header back title="About" />}>
      <Section title={`OpenFitness ${appVersion}`}>
        <Txt quiet>
          Free software under the GNU Affero General Public License, version 3 or later. It comes with no warranty.
        </Txt>
      </Section>
      <Rows>
        {links.map(({ label, detail, to, leaves }) => (
          <LinkRow key={label} label={label} detail={detail} leaves={leaves} onPress={to} />
        ))}
      </Rows>
    </Page>
  );
}
