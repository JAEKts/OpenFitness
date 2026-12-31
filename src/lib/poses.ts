/** The sides of you that a photo can show. Only the same ones can be compared. */
export const poses = { front: 'Front', side: 'Side', back: 'Back' } as const;
export type Pose = keyof typeof poses;
export const allPoses = Object.keys(poses) as Pose[];
