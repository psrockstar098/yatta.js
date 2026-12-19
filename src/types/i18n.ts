/**
 * Translations without a dependency: nested resources, `{name}`
 * interpolation, plural forms via Intl.PluralRules, locale fallback
 * chains (`fr-CA` → `fr` → fallback) and Accept-Language negotiation.
 *
 *   const i18n = createI18n({
 *     fallbackLocale: "en",
 *     resources: {
 *       en: { hello: "Hello {name}", items: { one: "{count} item", other: "{count} items" } },
 *       fr: { hello: "Bonjour {name}" },
 *     },
 *   });
 *   i18n.t("hello", { name: "Ada" }, "fr-CA"); // Bonjour Ada
 */

export type TranslationValue =
  | string
  | { [pluralCategory: string]: string }
  | { [key: string]: TranslationValue };

export interface I18nOptions {
  resources: Record<string, Record<string, TranslationValue>>;
  fallbackLocale?: string;
}

function lookup(
  resource: Record<string, TranslationValue> | undefined,
  key: string,
): TranslationValue | undefined {
  let node: TranslationValue | undefined = resource?.[key];
  if (node !== undefined) return node;
  let current: unknown = resource;
  for (const part of key.split(".")) {
    if (!current || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current as TranslationValue | undefined;
}

function localeChain(locale: string, fallback: string): string[] {
  const chain: string[] = [];
  let current = locale;
  while (current) {
    chain.push(current);
    const cut = current.lastIndexOf("-");
    if (cut <= 0) break;
    current = current.slice(0, cut);
  }
  if (!chain.includes(fallback)) chain.push(fallback);
  return chain;
}

export function createI18n(options: I18nOptions) {
  const fallback = options.fallbackLocale ?? "en";
  const pluralRules = new Map<string, Intl.PluralRules>();

  function t(
    key: string,
    vars: Record<string, string | number> = {},
    locale: string = fallback,
  ): string {
    for (const candidate of localeChain(locale, fallback)) {
      const value = lookup(options.resources[candidate], key);
      if (value === undefined) continue;
      let template: string | undefined;
      if (typeof value === "string") {
        template = value;
      } else if (typeof vars.count === "number") {
        let rules = pluralRules.get(candidate);
        if (!rules) {
          rules = new Intl.PluralRules(candidate);
          pluralRules.set(candidate, rules);
        }
        const category = rules.select(vars.count);
        const forms = value as Record<string, string>;
        template = forms[category] ?? forms.other;
      }
      if (template !== undefined) {
        return template.replace(/\{(\w+)\}/g, (match, name) =>
          vars[name] === undefined ? match : String(vars[name]),
        );
      }
    }
    return key;
  }

  return {
    t,
    locales: Object.keys(options.resources),
    /** Best available locale for an Accept-Language header. */
    negotiate(acceptLanguage: string | null | undefined): string {
      return negotiateLocale(
        acceptLanguage,
        Object.keys(options.resources),
        fallback,
      );
    },
  };
}

export type I18n = ReturnType<typeof createI18n>;

/** Pick the best match from `available` for an Accept-Language header. */
export function negotiateLocale(
  acceptLanguage: string | null | undefined,
  available: string[],
  fallback = "en",
): string {
  if (!acceptLanguage) return fallback;
  const wanted = acceptLanguage
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = params
        .map((p) => p.trim())
        .find((p) => p.startsWith("q="));
      return { tag: tag!.toLowerCase(), quality: q ? Number(q.slice(2)) : 1 };
    })
    .filter((w) => w.tag && w.quality > 0)
    .sort((a, b) => b.quality - a.quality);

  const byLower = new Map(available.map((a) => [a.toLowerCase(), a]));
  for (const { tag } of wanted) {
    if (tag === "*") return fallback;
    let current = tag;
    while (current) {
      const hit = byLower.get(current);
      if (hit) return hit;
      const cut = current.lastIndexOf("-");
      if (cut <= 0) break;
      current = current.slice(0, cut);
    }
  }
  return fallback;
}
