import { requireNativeView } from 'expo';
import type { ComponentType } from 'react';
import type { NativeSyntheticEvent, ViewProps } from 'react-native';

export interface PoseEvent { points: number[]; aspect: number; t: number }
export type PoseProps = ViewProps & { facing: 'front' | 'back'; onPose: (e: Pick<NativeSyntheticEvent<PoseEvent>, 'nativeEvent'>) => void; onFailure: (e: Pick<NativeSyntheticEvent<{ message: string }>, 'nativeEvent'>) => void };
export const NativePose: ComponentType<PoseProps> = requireNativeView<PoseProps>('WakePose');
