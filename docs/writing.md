# Writing

How the documents and the code's comments are written. The documents say how the game works (docs/stack.md) and how to change it (docs/recipes.md); a comment says only what the code can't.

## Documents
Each document is reference: it says how things are now, never how they came to be.
- **Scope:** How the game works and how to change or extend it. Releases, going public, repository settings and commit habits stay out.
- **Once:** Say each thing in one document only, and point to it from the others. Leave out what a picture, a file name, a type, the compiler or a checker's own message already tells.
- **No History:** No dates, versions or stories of how something came to be, and no personal details.
- **Same Change:** A change to the code updates its documents in the same commit.
- **Plain ASCII:** No typographic quotes, dashes or arrows.

## Style
A section opens with a short paragraph saying what the part does, then bullets for the details, as this one does. Bullets are only for real lists: steps, options, keys. A recipe's steps, a table or a code block can start a section on their own.
- **Sentences:** Whole, fluid sentences, one thought each. A colon comes only before a list, and code names go inline, where they belong in the sentence.
- **Length:** An entry over about 60 words says too much, or is two entries.
- **Labels:** A bullet about one named thing starts with a bold Title Case label, a colon and a capital letter. A rule or a trap stays a plain sentence.
- **Headings:** Title Case, with "&" for "and". A cross-reference uses the heading exactly: docs/recipes.md, section Texts & Languages.
- **Recipes:** Each step is an instruction that starts with a verb.
- **Tables:** Cells start with a capital letter, and so do the Map's descriptions.
- **Short Forms:** Write clipped words out: development, documents, repository, configuration. Units (px, s, MB), game shorthand (hp, L1), acronyms (HUD, CC0), key names and paths such as docs/ stay.
- **Spelling:** American: color, license, center, normalized.

## Comments
A comment is there only for what the code can't show: a reason (a workaround, a Phaser quirk, an order that matters), a unit or a range a name can't carry, or how to run a tool.
- **Short:** One short line of plain English.
- **Never:** Narration, restating a name, or design notes, which belong in the documents.
- When in doubt, leave it out. If a name needs explaining, rename it.
