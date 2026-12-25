import { prisma } from '@rapidinho/database';
import { getStorage } from '@rapidinho/services';
import { processAndStoreImage } from '@rapidinho/services/images';

/** Gera as variantes, guarda no bucket e registra o MediaAsset. */
export async function guardarImagem(
  buffer: Buffer,
  context: Parameters<typeof processAndStoreImage>[1],
  uploadedById: string,
) {
  const processed = await processAndStoreImage(buffer, context, getStorage());

  const asset = await prisma.mediaAsset.create({
    data: {
      context,
      originalKey: processed.originalKey,
      thumbKey: processed.thumbKey,
      mediumKey: processed.mediumKey,
      largeKey: processed.largeKey,
      blurDataUrl: processed.blurDataUrl,
      mimeType: processed.mimeType,
      width: processed.width,
      height: processed.height,
      sizeBytes: processed.sizeBytes,
      checksum: processed.checksum,
      isProcessed: true,
      uploadedById,
    },
    select: { id: true },
  });

  return { id: asset.id, mediumKey: processed.mediumKey };
}
