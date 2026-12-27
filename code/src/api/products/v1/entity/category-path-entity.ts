export interface CategoryPathEntity {
  categoryUuid: string;
  items: { uuid: string; code: string; name: string }[];
}
