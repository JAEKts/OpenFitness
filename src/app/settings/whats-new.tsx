import { Card } from '@/components/card';
import { Header, Heading, Page, Txt } from '@/components/ui';
import { shortDate } from '@/lib/dates';
import { versions } from '@/lib/whats-new';

/** What each version brought, the newest first. */
export default function WhatsNew() {
  return (
    <Page header={<Header back title="What’s new" />}>
      {versions.map(({ name, day, changes }) => (
        <Card key={name}>
          <Heading
            inside
            action={
              <Txt kind="small" quiet>
                {shortDate(day)}
              </Txt>
            }>
            {name}
          </Heading>
          {changes.map((change) => (
            <Txt key={change}>{change}</Txt>
          ))}
        </Card>
      ))}
    </Page>
  );
}
