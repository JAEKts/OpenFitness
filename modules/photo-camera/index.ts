import { requireNativeView, requireOptionalNativeModule } from 'expo';
import type { ComponentType, Ref } from 'react';
import { Platform, type ViewProps } from 'react-native';

type Event<T> = (event: { nativeEvent: T }) => void;
/** Which side of the phone the camera is on. The front is the side with the screen. */
export type Facing = 'front' | 'back';
export type PhotoCameraHandle = {
  /** Takes a picture, and gives back the address of the file it's in. Delete that when you're done with it. */
  take(): Promise<string>;
};
type Props = ViewProps & {
  ref?: Ref<PhotoCameraHandle>;
  facing: Facing;
  /** The camera is on. It says which one, since not every phone has both. */
  onReady: Event<{ facing: Facing; canTurn: boolean }>;
  onProblem: Event<{ message: string }>;
};
type PhotoCameraModule = { shrink(uri: string, longest: number): Promise<Uint8Array> };

// What it reads pictures with came with Android 9.
const canRead = Platform.OS !== 'android' || Number(Platform.Version) >= 28;
const camera = canRead ? requireOptionalNativeModule<PhotoCameraModule>('PhotoCamera') : null;

/** Shows what a camera sees. Null where that doesn't work. Ask for the permission before showing it. */
export const PhotoCamera: ComponentType<Props> | null = camera ? requireNativeView<Props>('PhotoCamera') : null;

/**
 * Reads a picture, and gives it back as a JPEG: upright, at most `longest` dots long, and without the place and
 * time that phones write in it. Null where that doesn't work.
 */
export const shrink: PhotoCameraModule['shrink'] | null = camera && ((uri, longest) => camera.shrink(uri, longest));
