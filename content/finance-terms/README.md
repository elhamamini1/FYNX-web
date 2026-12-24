One entry per meaning. Header: `# slug | Title | names on the map`, then five lines in this order:
definition, how it works, why it matters, example, watch out for.
Names: a plain name covers every place on the map with that name; `@part.of.id` covers one place and wins over a plain name.
A slug that already matches the name needs no third field. Run `npm run build:map`; it stops if a name has no page.
