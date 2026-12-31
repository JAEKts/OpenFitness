import { useMemo } from 'react';
import { Image, type ImageStyle, type StyleProp, StyleSheet } from 'react-native';

import { getPicture, type Picture } from '@/db/photos';
import { pictureUri } from '@/lib/bytes';
import { useDatabases } from '@/state/database';
import { useTheme } from '@/theme';

type Props = {
  id: string;
  size: keyof Picture;
  /** Shows all of it, also when it isn't as high as the frame. */
  whole?: boolean;
  /** Said by screen readers. Without one they leave it out, for when the button around it says enough. */
  label?: string;
  style?: StyleProp<ImageStyle>;
};

/** A photo from the database, in a frame of the shape that the camera makes. */
export function PhotoImage({ id, size, whole = false, label, style }: Props) {
  const { photos } = useDatabases();
  const theme = useTheme();
  const uri = useMemo(() => {
    const picture = getPicture(photos, id, size);
    return picture ? pictureUri(picture) : null;
  }, [photos, id, size]);
  return (
    <Image
      source={uri === null ? undefined : { uri }}
      resizeMode={whole ? 'contain' : 'cover'}
      accessible={label !== undefined}
      accessibilityRole="image"
      accessibilityLabel={label}
      style={[styles.image, { backgroundColor: theme.field }, style]}
    />
  );
}

const styles = StyleSheet.create({ image: { width: '100%', aspectRatio: 3 / 4, borderRadius: 8 } });
