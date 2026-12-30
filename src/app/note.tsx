import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useLeaveGuard } from '@/components/leave-guard';
import { TextBox } from '@/components/text-box';
import { Button, Header, Page } from '@/components/ui';
import { getNote, saveNote } from '@/db/notes';
import { dayInText } from '@/lib/dates';
import { goBack } from '@/lib/go-back';
import { useQuery, useSave } from '@/state/database';
import { useLogTarget } from '@/state/log-target';
import { say } from '@/state/toast';

/** A few words about a day, for when you look back at it. */
export default function Note() {
  const { day, isToday } = useLogTarget();
  const save = useSave();
  const saved = useQuery(({ db }) => getNote(db, day), [day]);
  const [text, setText] = useState(saved ?? '');
  const { leave, question } = useLeaveGuard(text);
  const note = text.trim();

  return (
    <Page header={<Header back title={isToday ? 'Note' : `Note, ${dayInText(day)}`} />}>
      <View style={styles.content}>
        <TextBox
          label="Note"
          value={text}
          onChange={setText}
          placeholder="Such as a party, a cold or a short night"
          autoFocus
          multiline
          returnKeyType="default"
          autoCapitalize="sentences"
          maxLength={2000}
          style={styles.box}
        />
        <Button
          label="Save"
          disabled={note === (saved ?? '')}
          onPress={() => {
            save(({ db }) => saveNote(db, day, note || null));
            leave(goBack);
          }}
        />
        {saved !== null && (
          <Button
            look="outlined"
            icon="trash-outline"
            label="Remove this note"
            onPress={() => {
              save(({ db }) => saveNote(db, day, null));
              say('Note removed', () => save(({ db }) => saveNote(db, day, saved)));
              leave(goBack);
            }}
          />
        )}
      </View>
      {question}
    </Page>
  );
}

const styles = StyleSheet.create({
  content: { gap: 16, paddingTop: 8 },
  box: { minHeight: 140, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 10, textAlignVertical: 'top' },
});
