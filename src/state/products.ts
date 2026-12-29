import Constants from 'expo-constants';
import { useEffect, useState } from 'react';

import type { FoodResult } from '@/db/foods';
import {
  findProduct,
  foodForBarcode,
  keepProduct,
  type ProductRow,
  productSearch,
  toProductResult,
} from '@/db/products';
import { getOnlineLookup } from '@/db/profile';
import { isStoreMade } from '@/lib/barcode';
import { today } from '@/lib/dates';
import { askOpenFoodFacts, type OnlineResult } from '@/lib/open-food-facts';
import { openProducts, useSave } from '@/state/database';

/** Open Food Facts wants to know which app is asking, and where to reach whoever makes it. */
const thisApp = `OpenFitness/${Constants.expoConfig?.version} (https://github.com/JAEKts/OpenFitness)`;

export type ScanResult =
  | { found: 'yes'; id: string }
  | Exclude<OnlineResult, { found: 'yes' }>
  /** It isn't on the built-in list, and looking online is switched off. */
  | { found: 'not offline' }
  /** Nobody can know it: a store made it up for one pack. */
  | { found: 'store-made' };

/** Finds the food behind a barcode: your own, on the built-in list, or online if that's switched on. */
export function useFindBarcode() {
  const save = useSave();
  return async function find(barcode: string, onAskOnline: () => void): Promise<ScanResult> {
    const list = await openProducts();
    const { id, online } = save(({ db }) => ({
      id: foodForBarcode(db, list, barcode, today()),
      online: getOnlineLookup(db),
    }));
    if (id !== null) return { found: 'yes', id };
    if (isStoreMade(barcode)) return { found: 'store-made' };
    if (!online) return { found: 'not offline' };

    onAskOnline();
    const answer = await askOpenFoodFacts(barcode, thisApp);
    if (answer.found !== 'yes') return answer;
    return { found: 'yes', id: save(({ db }) => keepProduct(db, answer.food, today())) };
  };
}

/** Makes a product from the search results ready to log. Returns its id. */
export function useKeepProduct() {
  const save = useSave();
  return async function keep(barcode: string): Promise<string> {
    const list = await openProducts();
    return save(
      ({ db }) => foodForBarcode(db, list, barcode, today()) ?? keepProduct(db, findProduct(list, barcode)!, today()),
    );
  };
}

export type ProductResult = FoodResult & { barcode: string };

/** Packaged food that matches what's typed. Null while it's still looking, and before there's enough to go by. */
export function useProductSearch(text: string, limit: number): ProductResult[] | null {
  const [found, setFound] = useState<{ text: string; results: ProductResult[] } | null>(null);
  const search = text.length < 3 ? null : text;
  useEffect(() => {
    if (search === null) return;
    let isStale = false;
    // The whole list is gone through for this, so it waits for a pause in the typing.
    const timer = setTimeout(async () => {
      const query = productSearch(search, limit);
      const results = await openProducts()
        .then((list) => (query && !isStale ? list.getAllAsync<ProductRow>(query.sql, query.params) : []))
        .then((rows) => rows.map(toProductResult))
        .catch(() => []); // the other foods are still there to pick from
      if (!isStale) setFound({ text: search, results });
    }, 250);
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [search, limit]);
  return found !== null && found.text === search ? found.results : null;
}
