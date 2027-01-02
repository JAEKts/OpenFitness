import { useState } from 'react';
import { View } from 'react-native';

import { MenuRow, MoveRow } from '@/components/menu-row';
import { Sheet } from '@/components/sheet';
import { Button } from '@/components/ui';
import { type Folder, moveFolder, removeFolder } from '@/db/folders';
import { getPlannedDays } from '@/db/planned-days';
import { openPage } from '@/lib/open-page';
import { useQuery, useSave } from '@/state/database';

type Props = {
  /** Null while it's closed. */
  folder: Folder | null;
  /** How many templates are in it. */
  count: number;
  place: number;
  places: number;
  onClose: () => void;
};

/** What you can do with a folder of templates. */
export function FolderMenu({ folder, count, place, places, onClose }: Props) {
  const save = useSave();
  const [isDeleting, setDeleting] = useState(false);
  const id = folder?.id;
  const isPlanned = useQuery(({ db }) => getPlannedDays(db).some(({ folderId }) => folderId === id), [id]);
  const close = () => {
    setDeleting(false);
    onClose();
  };
  function remove(everything: boolean) {
    if (folder) save(({ db }) => removeFolder(db, folder.id, everything));
    close();
  }

  return (
    <>
      <Sheet open={folder !== null && !isDeleting} onClose={close} title={folder?.name ?? ''}>
        <View>
          <MenuRow
            icon="add"
            label="New template in here"
            onPress={() => {
              close();
              openPage({ pathname: '/name', params: { of: 'new-template', id: folder?.id } });
            }}
          />
          <MenuRow
            icon="create-outline"
            label="Rename"
            onPress={() => {
              close();
              if (folder) openPage({ pathname: '/name', params: { of: 'folder', id: folder.id } });
            }}
          />
          {places > 1 && (
            <MoveRow
              canGoUp={place > 1}
              canGoDown={place < places}
              onMove={(direction) => folder && save(({ db }) => moveFolder(db, folder.id, direction))}
            />
          )}
          <MenuRow
            icon="trash-outline"
            label="Delete folder"
            onPress={() => (count > 0 ? setDeleting(true) : remove(false))}
          />
        </View>
      </Sheet>
      <Sheet
        open={folder !== null && isDeleting}
        onClose={close}
        title={`Delete ${folder?.name}?`}
        text={`Workouts you’ve already done stay in your history either way.${isPlanned ? ' The days of your training week when these take turns get empty.' : ''}`}>
        <Button label="Keep its templates" onPress={() => remove(false)} />
        <Button
          look="tonal"
          icon="trash-outline"
          label={count === 1 ? 'Delete its template too' : `Delete its ${count} templates too`}
          onPress={() => remove(true)}
        />
      </Sheet>
    </>
  );
}
