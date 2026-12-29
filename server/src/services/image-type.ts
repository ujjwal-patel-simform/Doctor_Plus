/** The first bytes of each kind of image accepted. */
const SIGNATURES = [
  ['image/png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])],
  ['image/jpeg', Buffer.from([0xff, 0xd8, 0xff])],
] as const;

/** Undefined when the content is neither a PNG nor a JPEG. */
export const imageType = (content: Buffer) =>
  SIGNATURES.find(([, start]) => content.subarray(0, start.length).equals(start))?.[0];
