import 'reflect-metadata';

import { randomUUID } from 'node:crypto';
import { instanceToPlain, plainToInstance } from 'class-transformer';

import { OrderItemEntity } from './order-item.entity';

it('passes the frozen image path through the Order allowlist without enriching from the catalog', () => {
  const imagePath = `/images/${randomUUID()}`;
  const item = plainToInstance(
    OrderItemEntity,
    { imagePath, storageKey: 'private/object' },
    { excludeExtraneousValues: true },
  );
  expect(instanceToPlain(item).imagePath).toBe(imagePath);
  expect(instanceToPlain(item)).not.toHaveProperty('storageKey');
});
