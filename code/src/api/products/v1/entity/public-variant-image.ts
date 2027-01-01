export interface PublicVariantImage {
  source: 's3' | 'external';
  path: string;

  imageUuid: string;
  fileName: string;
  order: number;
  imageUrl?: string;
}
