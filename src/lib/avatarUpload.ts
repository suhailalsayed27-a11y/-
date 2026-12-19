import { supabase } from '@/lib/supabase';

/**
 * ضغط الصورة إلى 200×200 بصيغة WebP ورفعها إلى Supabase Storage
 * وإرجاع الرابط العام الخفيف (publicUrl) لحفظه في جدول profiles
 */
export async function uploadUserAvatar(userId: string, file: File): Promise<string> {
  const maxDim = 200;
  const quality = 0.8;

  const blob = await new Promise<Blob>((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        // قص مركزي مربع 1:1 ثم تصغير إلى 200×200
        const side = Math.min(img.width, img.height);
        const sx = (img.width - side) / 2;
        const sy = (img.height - side) / 2;
        const target = Math.min(side, maxDim);

        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }

        ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
        canvas.toBlob(
          (result) => {
            URL.revokeObjectURL(objectUrl);
            if (result) resolve(result);
            else reject(new Error('Failed to compress image'));
          },
          'image/webp',
          quality
        );
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Failed to load image'));
    };

    img.src = objectUrl;
  });

  const buffer = await blob.arrayBuffer();
  const filePath = `${userId}/avatar-${Date.now()}.webp`;

  // المحاولة الأولى: bucket باسم avatars
  const { error: uploadErr } = await supabase.storage
    .from('avatars')
    .upload(filePath, buffer, {
      contentType: 'image/webp',
      upsert: true,
    });

  if (!uploadErr) {
    const { data } = supabase.storage.from('avatars').getPublicUrl(filePath);
    return data.publicUrl;
  }

  // احتياطي تلقائي: bucket باسم listing-images
  const { error: fallbackErr } = await supabase.storage
    .from('listing-images')
    .upload(filePath, buffer, {
      contentType: 'image/webp',
      upsert: true,
    });

  if (fallbackErr) throw fallbackErr;

  const { data: fallbackData } = supabase.storage
    .from('listing-images')
    .getPublicUrl(filePath);
  return fallbackData.publicUrl;
}