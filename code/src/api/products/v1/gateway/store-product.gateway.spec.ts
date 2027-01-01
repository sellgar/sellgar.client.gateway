import { ClientProxy } from '@nestjs/microservices';
import { of } from 'rxjs';

import { StoreProductGateway } from './store-product.gateway';

describe(StoreProductGateway.name, () => {
  const send = jest.fn().mockReturnValue(of({ items: [], meta: { limit: 50, nextToken: null } }));
  const gateway = new StoreProductGateway({ send } as unknown as ClientProxy);
  beforeEach(() => send.mockClear());
  it('passes a validated query for lists and only a UUID for details', async () => {
    const query = {
      categoryUuid: ['be250838-85f9-41fa-b9f3-99aba3590640'],
      search: 'BLUE-S',
      productShowing: true,
      variantShowing: false,
      availableMin: 0,
      availableMax: 0,
    };
    await gateway.findOffersAll(query);
    expect(send).toHaveBeenCalledWith(
      { cmd: 'store.offer.getAll' },
      { query: expect.objectContaining({ categoryUuid: query.categoryUuid, search: query.search }) },
    );
    await gateway.findOfferByUuid('offer');
    expect(send).toHaveBeenCalledWith({ cmd: 'store.offer.getByUuid' }, { uuid: 'offer' });
  });
  it('does not forward administrative visibility or inventory controls', async () => {
    const input = { search: 'BLUE', productShowing: false, availableMin: 0 };
    await gateway.findOffersAll(input);
    const query = send.mock.calls[0][1].query;
    expect(query).not.toHaveProperty('productShowing');
    expect(query).not.toHaveProperty('availableMin');
  });
  it('rejects malformed category UUIDs before sending a request', async () => {
    await expect(
      gateway.findOffersAll({ categoryUuid: ['be250838-85f9-41fa-b9f3-99aba3590640', 'invalid'] }),
    ).rejects.toBeDefined();
    expect(send).not.toHaveBeenCalled();
  });
});
