import Constants from 'expo-constants';
import { getLocales } from 'expo-localization';
import { useEffect, useState } from 'react';

import type { FoundFoods } from '@/db/food-search';
import type { FoodResult } from '@/db/foods';
import type { NewFood } from '@/db/own-foods';
import {
  findProduct,
  foodForBarcode,
  keepOnline,
  keepProduct,
  type ProductRow,
  productSearch,
  toProductResult,
} from '@/db/products';
import { getOnlineLookup } from '@/db/profile';
import { isStoreMade } from '@/lib/barcode';
import { today } from '@/lib/dates';
import {
  askOpenFoodFacts,
  type OnlineMatch,
  type OnlineResult,
  type OnlineSearch,
  searchOpenFoodFacts,
} from '@/lib/open-food-facts';
import { openProducts, useQuery, useSave } from '@/state/database';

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

export type ProductResult = FoodResult & { code: string };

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

/** What Open Food Facts has by that name. Null when it isn't being asked. */
export type OnlineAnswer = { status: 'asking' } | OnlineSearch;

/** What it said before, so going back to a search doesn't ask again. */
const answered = new Map<string, OnlineMatch[]>();

/**
 * Searches Open Food Facts, unless that's switched off. It waits until the typing is done, or not at all
 * with `atOnce`. `tryAgain` is for when it didn't answer.
 */
export function useOnlineSearch(
  text: string,
  guess: FoundFoods['guess'],
  atOnce: boolean,
): { answer: OnlineAnswer | null; isOn: boolean; tryAgain: () => void } {
  const isOn = useQuery(({ db }) => getOnlineLookup(db), []);
  const [known, setKnown] = useState<{ search: string; answer: OnlineSearch } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const search = isOn && text.length >= 3 ? text.toLowerCase() : null;
  const { food = '', brand = '' } = guess ?? {};
  useEffect(() => {
    if (search === null) return;
    let isStale = false;
    const before = answered.get(search);
    const timer = setTimeout(
      async () => {
        const answer: OnlineSearch =
          before !== undefined
            ? { status: 'found', matches: before }
            : await searchOpenFoodFacts(search, thisApp, { food, brand }, getLocales()[0]?.regionCode);
        if (answer.status === 'found') answered.set(search, answer.matches);
        if (!isStale) setKnown({ search, answer });
      },
      atOnce || before !== undefined ? 0 : 1000,
    );
    return () => {
      isStale = true;
      clearTimeout(timer);
    };
  }, [search, food, brand, atOnce, attempt]);

  const answer = search === null ? null : known?.search === search ? known.answer : ({ status: 'asking' } as const);
  return {
    answer,
    isOn,
    tryAgain: () => {
      setKnown(null);
      setAttempt(attempt + 1);
    },
  };
}

/** Makes a food from the online search ready to log. Returns its id. */
export function useKeepOnline() {
  const save = useSave();
  return (food: NewFood) => save(({ db }) => keepOnline(db, food, today()));
}
