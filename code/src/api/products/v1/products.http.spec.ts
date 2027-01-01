import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Test } from '@nestjs/testing';
import { of } from 'rxjs';
import request from 'supertest';

import { StoreProductGateway } from './gateway/store-product.gateway';
import { OffersController } from './offers.controller';
import { ProductsController } from './products.controller';
import { ProductsService } from './products.service';

describe('Storefront category query HTTP contract', () => {
  let app: INestApplication;
  const categoryUuid = 'be250838-85f9-41fa-b9f3-99aba3590640';
  const shopUuid = 'c5da1f34-cdf6-4c48-8db0-b183b5accbe9';
  const send = jest.fn().mockReturnValue(of({ items: [], meta: { limit: 50, nextToken: null } }));
  const policy = {
    shopUuid,
  };

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [ProductsController, OffersController],
      providers: [
        ProductsService,
        StoreProductGateway,
        { provide: 'STORE_COMMAND_SERVICE', useValue: { send } },
        { provide: ConfigService, useValue: new ConfigService({ STOREFRONT_SHOP_UUID: shopUuid }) },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
    await app.init();
  });

  beforeEach(() => send.mockClear());
  afterAll(async () => app.close());

  it('requests offer details by UUID regardless of list query parameters', async () => {
    const uuid = '4c2d58e1-f486-4f7c-a624-4544694d2e40';
    send.mockReturnValueOnce(
      of({
        offer: {
          uuid,
          shopUuid,
          productUuid: categoryUuid,
          variantUuid: uuid,
          productSnapshot: {
            productUuid: categoryUuid,
            name: 'Product',
            description: null,
            properties: [],
            brand: null,
          },
          variantSnapshot: {
            variantUuid: uuid,
            productUuid: categoryUuid,
            name: 'Variant',
            description: null,
            properties: [],
            images: [],
          },
          records: [],
          priceRange: null,
        },
        siblingOffers: [],
        categories: [],
      }),
    );
    await request(app.getHttpServer())
      .get(`/v1/offers/${uuid}`)
      .query({
        search: 'no match',
        categoryUuid: 'invalid',
        brandCode: 'missing',
        productShowing: false,
        availableMin: 0,
        limit: 1,
        nextToken: 'invalid',
      })
      .expect(200);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith({ cmd: 'store.offer.getByUuid' }, { uuid });
  });

  it('validates a detail UUID before contacting Store', async () => {
    await request(app.getHttpServer()).get('/v1/offers/invalid').expect(400);
    expect(send).not.toHaveBeenCalled();
  });

  it('passes category and search through both DTOs while enforcing storefront scope', async () => {
    const result = await request(app.getHttpServer())
      .get('/v1/products')
      .query({
        categoryUuid,
        brandCode: 'apple',
        search: '  телефон  ',
        shopUuid: categoryUuid,
        productShowing: false,
        availableMin: 0,
      })
      .expect(200);

    expect(send).toHaveBeenCalledWith(
      { cmd: 'store.offer.getAll' },
      { query: expect.objectContaining({ ...policy, categoryUuid, brandCode: 'apple', search: 'телефон' }) },
    );
    expect(send.mock.calls[0][1].query).not.toHaveProperty('productShowing');
    expect(send.mock.calls[0][1].query).not.toHaveProperty('availableMin');
    expect(result.body).toEqual({ items: [], meta: { limit: 50, nextToken: null } });
  });

  it('preserves the unfiltered contract when categoryUuid is omitted', async () => {
    await request(app.getHttpServer()).get('/v1/products').expect(200);

    expect(send).toHaveBeenCalledWith({ cmd: 'store.offer.getAll' }, { query: expect.objectContaining(policy) });
    expect(send.mock.calls[0][1].query.categoryUuid).toBeUndefined();
    expect(send.mock.calls[0][1].query.productStatus).toBeUndefined();
    expect(send.mock.calls[0][1].query.variantStatus).toBeUndefined();
  });

  it('passes several categories as an array without changing the storefront policy', async () => {
    await request(app.getHttpServer())
      .get(`/v1/products?categoryUuid=${categoryUuid}&categoryUuid=${shopUuid}`)
      .expect(200);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'store.offer.getAll' },
      { query: expect.objectContaining({ ...policy, categoryUuid: [categoryUuid, shopUuid] }) },
    );
  });

  it.each(['', 'invalid', `${categoryUuid}&categoryUuid=invalid`])(
    'rejects malformed categories before contacting Store: %s',
    async (value) => {
      await request(app.getHttpServer()).get(`/v1/products?categoryUuid=${value}`).expect(400);
      expect(send).not.toHaveBeenCalled();
    },
  );

  it('passes several brands to Store alongside category and storefront scope', async () => {
    await request(app.getHttpServer())
      .get('/v1/products')
      .query({ brandCode: ['apple', 'samsung'], categoryUuid })
      .expect(200);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'store.offer.getAll' },
      {
        query: expect.objectContaining({ ...policy, categoryUuid, brandCode: ['apple', 'samsung'] }),
      },
    );
  });

  it.each(['', 'a'.repeat(257)])('rejects invalid brand codes before Store: %s', async (brandCode) => {
    await request(app.getHttpServer()).get('/v1/products').query({ brandCode }).expect(400);
    expect(send).not.toHaveBeenCalled();
  });
});
