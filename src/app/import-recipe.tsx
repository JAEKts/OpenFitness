import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { NumberBox } from '@/components/number-box';
import { Section } from '@/components/section';
import { Sheet } from '@/components/sheet';
import { TextBox } from '@/components/text-box';
import { Button, CheckRow, Header, LinkRow, Notices, Page, Rule, Txt } from '@/components/ui';
import { type Match, matchIngredient, matchWith, saveMatches } from '@/db/recipe-match';
import { today } from '@/lib/dates';
import { getPage } from '@/lib/get-page';
import { readIngredient } from '@/lib/ingredient';
import { showNumber } from '@/lib/numbers';
import { amountText } from '@/lib/portions';
import { addressIn, type PageRecipe, readPasted, readRecipePage } from '@/lib/recipe-page';
import { useDatabases, useSave } from '@/state/database';

type Line = Match & { isOut: boolean };
type Choice = { id: string; label: string; detail?: string };

/**
 * Makes a recipe of a web page, or of a pasted list of ingredients. `shared` is what came from another app: see
 * shared.tsx. It only fills in the box: any web page can open that, and shouldn't be able to have the app fetch
 * something.
 */
export default function ImportRecipe({ shared }: { shared?: string }) {
  const { db, ref } = useDatabases();
  const save = useSave();
  const [text, setText] = useState(shared ?? '');
  const [isBusy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [address, setAddress] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [servings, setServings] = useState<number | null>(null);
  const [lines, setLines] = useState<Line[] | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const link = addressIn(text);

  async function read() {
    setProblem(null);
    setBusy(true);
    try {
      if (link === null) return show({ name: '', servings: null, ingredients: readPasted(text) }, null);
      const page = await getPage(link);
      if ('problem' in page) return setProblem(page.problem);
      const recipe = readRecipePage(page.text);
      if (recipe) return show(recipe, link);
      setProblem('The app can’t find a recipe on this page. Copy its ingredients and paste them here.');
    } finally {
      setBusy(false);
    }
  }

  function show(recipe: PageRecipe, from: string | null) {
    setAddress(from);
    setName(recipe.name);
    setServings(recipe.servings);
    setLines(
      recipe.ingredients.map((line) => {
        const match = matchIngredient(db, ref, readIngredient(line));
        return { ...match, isOut: match.food === null || match.amount === null };
      }),
    );
  }

  const change = (at: number, next: Partial<Line>) =>
    setLines((all) => all && all.map((line, i) => (i === at ? { ...line, ...next } : line)));

  function finish() {
    const items = lines!.flatMap(({ food, amount, isOut }) =>
      food && amount && !isOut ? { foodId: food.id, amount } : [],
    );
    const recipe = { name: name.trim(), servings: servings!, address };
    const id = save(({ db, ref }) => saveMatches(db, ref, recipe, items, today()));
    router.replace({ pathname: '/recipe/[id]', params: { id } });
  }

  if (lines === null) {
    return (
      <Page header={<Header back title="Recipe from the web" />}>
        <View style={styles.content}>
          <Txt quiet>Paste a link to a recipe. Or its ingredients, each on a line of its own.</Txt>
          <TextBox
            label="Link or ingredients"
            value={text}
            onChange={setText}
            multiline
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.text}
          />
          <Notices>{problem && <Txt>{problem}</Txt>}</Notices>
          <Button
            label={isBusy ? 'Getting it…' : link ? 'Get the recipe' : 'Find the foods'}
            disabled={isBusy || text.trim() === ''}
            onPress={read}
          />
        </View>
      </Page>
    );
  }

  const row = (line: Line, i: number) => (
    <View key={i}>
      <Rule />
      <LinkRow
        label={line.isOut ? line.read.line : `${line.food!.name}, ${howMuch(line)}`}
        detail={line.isOut ? undefined : line.read.line}
        onPress={() => setOpen(i)}
      />
    </View>
  );
  const pick = (want: (line: Line) => boolean) => lines.flatMap((line, i) => (want(line) ? row(line, i) : []));
  const guesses = pick(({ isOut, isSure }) => !isOut && !isSure);
  const found = pick(({ isOut, isSure }) => !isOut && isSure);
  const out = pick(({ isOut }) => isOut);
  const missing = name.trim() === '' ? 'a name' : !servings ? 'how many servings it makes' : null;

  return (
    <Page header={<Header back title="Recipe from the web" />}>
      <View style={styles.content}>
        <TextBox label="Name of the recipe" placeholder="Name" value={name} onChange={setName} />
        <View style={styles.line}>
          <Txt style={styles.grow}>Servings it makes</Txt>
          <NumberBox label="Servings it makes" value={servings} onChange={setServings} style={styles.box} />
        </View>
      </View>
      {guesses.length > 0 && (
        <Section title="Have a look at these">
          <Txt quiet>The food or the amount is a guess.</Txt>
          <View>{guesses}</View>
        </Section>
      )}
      {found.length > 0 && (
        <Section title="Found">
          <View>{found}</View>
        </Section>
      )}
      {out.length > 0 && (
        <Section title="Left out">
          <Txt quiet>They don’t say how much, or there’s nothing like it in the list.</Txt>
          <View>{out}</View>
        </Section>
      )}
      <View style={styles.content}>
        {missing && <Txt quiet>Still to fill in: {missing}.</Txt>}
        <Button
          label="Save the recipe"
          disabled={missing !== null || guesses.length + found.length === 0}
          onPress={finish}
        />
      </View>
      {open !== null && (
        <EditLine
          line={lines[open]!}
          onChange={(next) => change(open, next)}
          onPick={(id) => change(open, { ...matchWith(db, ref, lines[open]!.read, id), isOut: false })}
          onClose={() => setOpen(null)}
        />
      )}
    </Page>
  );
}

function howMuch({ food, amount }: Match): string {
  const portion = food!.portions.find(({ id }) => id === amount!.portionId)?.name ?? null;
  return amountText(portion, amount!.quantity, amount!.amount, food!.unit);
}

type EditProps = {
  line: Line;
  onChange: (next: Partial<Line>) => void;
  onPick: (foodId: string) => void;
  onClose: () => void;
};

/** Another food for a line, or another amount. */
function EditLine({ line, onChange, onPick, onClose }: EditProps) {
  const { read, food, amount, isOut, others } = line;
  const in100 = (kcal: number | null) => (kcal === null ? undefined : `${showNumber(kcal)} kcal in 100 g`);
  // The list stays the same while you pick, so nothing moves under your finger.
  const [choices] = useState<Choice[]>(() => [
    ...(food ? [{ id: food.id, label: food.name, detail: in100(food.per100.kcal) }] : []),
    ...others.slice(0, 5).map(({ id, name, detail, kcal }) => ({
      id,
      label: detail ? `${name}, ${detail.toLowerCase()}` : name,
      detail: in100(kcal),
    })),
  ]);
  const byWeight = (grams: number) => ({ portionId: null, quantity: grams, amount: grams });
  return (
    <Sheet open onClose={onClose} title={read.line}>
      <View>
        {choices.map(({ id, label, detail }) => (
          <CheckRow
            key={id}
            oneOf
            label={label}
            detail={detail}
            checked={food?.id === id && !isOut}
            onChange={() => onPick(id)}
          />
        ))}
      </View>
      {food && (
        <View style={styles.line}>
          <Txt style={styles.grow}>How much, in grams</Txt>
          <NumberBox
            label="How much, in grams"
            value={amount && Math.round(amount.amount * 10) / 10}
            onChange={(grams) =>
              grams !== null && grams > 0 && onChange({ amount: byWeight(grams), isSure: true, isOut: false })
            }
            style={styles.box}
          />
        </View>
      )}
      <Txt quiet>If it’s none of these, leave it out. You can add it to the recipe on the next page.</Txt>
      <Button label="Done" disabled={!isOut && amount === null} onPress={onClose} />
      {!isOut && (
        <Button
          look="outlined"
          label="Leave it out"
          onPress={() => {
            onChange({ isOut: true });
            onClose();
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  content: { gap: 14, paddingTop: 4 },
  text: { minHeight: 140, textAlignVertical: 'top' },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  grow: { flex: 1 },
  box: { width: 104 },
});
