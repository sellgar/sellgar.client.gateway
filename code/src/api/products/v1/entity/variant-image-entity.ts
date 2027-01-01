export interface VariantImageEntity {
  source: 's3' | 'external';
  path: string;

  imageUuid: string;
  fileName: string;
  sortOrder: number;
}
