import * as ImageManipulator from 'expo-image-manipulator';

// Client-side resize <=960px and JPEG re-encode to strip all EXIF GPS/device metadata.
export async function compressAndStripExif(uri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    uri,
    [{ resize: { width: 960 } }],
    {
      compress: 0.72,
      format: ImageManipulator.SaveFormat.JPEG,
      base64: true,
    },
  );
  if (!result.base64) throw new Error('图片处理失败，请重试或换一张清晰照片。');
  return result.base64;
}
