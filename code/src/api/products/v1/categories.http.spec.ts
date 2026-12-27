import { INestApplication } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import request from 'supertest';

import { CategoriesController } from './categories.controller';
import { CategoriesService } from './categories.service';
import { StoreCategoryGateway } from './gateway/store-category.gateway';

const shopUuid = 'be250838-85f9-41fa-b9f3-99aba3590640';
const rootUuid = '4b4f8ced-78c1-41ed-80cc-901d540a0ba7';
const childUuid = 'be787807-ddd6-48eb-a447-c71f64750364';

describe('Public category tree HTTP contract', () => {
  let app: INestApplication;
  const send = jest.fn();

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [CategoriesController],
      providers: [
        CategoriesService,
        StoreCategoryGateway,
        { provide: 'STORE_COMMAND_SERVICE', useValue: { send } },
        { provide: ConfigService, useValue: new ConfigService({ STOREFRONT_SHOP_UUID: shopUuid }) },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  beforeEach(() => send.mockReset());
  afterAll(async () => app.close());

  it('uses configured shop scope and publishes only display fields at every depth', async () => {
    const child = { uuid: childUuid, code: 'smartfony', name: 'Смартфоны', children: [] };
    send.mockReturnValue(
      of({
        shopUuid,
        nodes: [
          {
            uuid: rootUuid,
            name: 'Электроника',
            code: 'elektronika',
            version: 3,
            description: 'Internal category description',
            shopUuid,
            children: [{ ...child, shopUuid, parentUuid: rootUuid, version: 1 }],
          },
        ],
      }),
    );

    const result = await request(app.getHttpServer()).get('/v1/categories').query({ shopUuid: childUuid }).expect(200);

    expect(send).toHaveBeenCalledWith({ cmd: 'store.category.getTree' }, { shopUuid });
    expect(result.headers['cache-control']).toBe('no-store');
    expect(result.body).toEqual({
      nodes: [{ uuid: rootUuid, name: 'Электроника', code: 'elektronika', children: [child] }],
    });
  });

  it('preserves a valid empty tree', async () => {
    send.mockReturnValue(of({ shopUuid, nodes: [] }));

    const result = await request(app.getHttpServer()).get('/v1/categories').expect(200);

    expect(result.body).toEqual({ nodes: [] });
  });

  it('rejects a tree from another shop', async () => {
    send.mockReturnValue(of({ shopUuid: childUuid, nodes: [] }));

    await request(app.getHttpServer()).get('/v1/categories').expect(502);
  });

  it('rejects invalid nested data instead of returning a partially valid tree', async () => {
    send.mockReturnValue(
      of({
        shopUuid,
        nodes: [
          {
            uuid: rootUuid,
            name: 'Электроника',
            code: 'elektronika',
            children: [{ uuid: 'invalid', name: 'Телефоны', code: 'telefony', children: [] }],
          },
        ],
      }),
    );

    await request(app.getHttpServer()).get('/v1/categories').expect(502);
  });
  it.each([undefined, null, '', 'bad/code', 'Upper', 'a'.repeat(257)])(
    'rejects invalid nested category code %s',
    async (code) => {
      send.mockReturnValue(
        of({
          shopUuid,
          nodes: [
            {
              uuid: rootUuid,
              name: 'Root',
              code: 'root',
              children: [{ uuid: childUuid, name: 'Child', code, children: [] }],
            },
          ],
        }),
      );
      await request(app.getHttpServer()).get('/v1/categories').expect(502);
    },
  );
});
