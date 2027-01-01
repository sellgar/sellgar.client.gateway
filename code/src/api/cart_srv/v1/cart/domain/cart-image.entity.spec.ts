import 'reflect-metadata';

import { randomUUID } from 'node:crypto';
import { instanceToPlain, plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { CartImageEntity } from './cart-image.entity';

it('preserves the public Cart image relation and excludes internal File metadata', async () => {
  const uuid = randomUUID();
  const image = plainToInstance(
    CartImageEntity,
    {
      uuid,
      fileName: 'photo.webp',
      source: 's3',
      path: 'images/photo.webp',
      storageKey: 'private/object',
      sourceVersion: 42,
    },
    { excludeExtraneousValues: true },
  );
  expect(await validate(image)).toEqual([]);
  expect(instanceToPlain(image)).toEqual({ uuid, fileName: 'photo.webp', source: 's3', path: 'images/photo.webp' });
});
