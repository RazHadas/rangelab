# Off-site plan: links and mentions (plan only, nothing posted)

Goal: a handful of relevant links and brand mentions so search engines and answer engines (ChatGPT search, Perplexity,
Google AI Overviews) see RangeLab as a real, cited source. Rule for everything below: **answer the question first,
link second, disclose that you made it**, no link-dropping, follow each community's self-promotion rules.

## 1. Owned channels (do first, zero risk)

- **YouTube** (@RangeLabPoker): in every video description, link the matching topic page as well as the video page
  (pot odds video → `/pot-odds-chart/`, position video → `/poker-positions/` and `/preflop-charts/`, preflop quiz →
  `/poker-quiz/`, c-bet → `/learn-poker/`). Add a channel "Links" entry to `/learn-poker/`. Pin a comment with the chart link.
- **itch.io page**: add "Free charts and guides" links (preflop charts, push/fold charts, pot odds chart).
- **GitHub**: repo "Website" field → the site; README "Guides" line linking the topic pages; topics/tags
  `poker`, `poker-trainer`, `gto`, `preflop-charts`.
- **Show HN** (already prepared): mention the open data and the method page (`/about/#method`), not just the app.

## 2. Answering questions where beginners ask (weekly, 2-3 answers)

- Reddit: r/poker (Beginner Questions threads), r/Poker_Theory, r/learnpoker. Typical questions that match a page:
  "how do I calculate pot odds fast" → table from `/pot-odds-chart/`; "what should I open from the button" →
  `/preflop-charts/btn/`; "what is a 3-bet / how often should the BB defend" → `/3-bet-chart/`; "push/fold at 10bb" →
  `/push-fold-chart/10bb/`. Paste the key numbers in the comment so it stands alone; link as the source.
- Forums: TwoPlusTwo (Beginners' Questions; the "Software/Tools" forum for a single launch post), CardsChat
  (Poker Strategy / Software), PokerStrategy forum (Tools).
- Quora / Stack Exchange-style Q&A: "rule of 2 and 4", "what are outs" questions with the exact table.

## 3. Directories and lists of free poker tools

- "Free poker tools / trainers" roundups and blog lists: ask the author to consider RangeLab (short email with what is
  free and different: solver data, no sign-up, open source).
- Open-source lists: awesome-poker style GitHub lists (PR adding RangeLab under trainers/tools), AlternativeTo
  (alternative to GTO Wizard / PokerTrainer / Upswing Lab), Product Hunt (one launch day), SaaSHub/Free tool lists.
- PWA directories (appsco.pe, PWA store lists) for the installable app.

## 4. Citable assets for answer engines

- Keep the numbers on the topic pages stable and stated plainly (answer boxes, tables). AI answers cite pages that state
  a fact in one sentence ("a half-pot bet needs 25% equity").
- Offer the charts as free embeds or images with a credit link (later): bloggers reuse charts; each reuse is a link.
- Publish the method (`/about/#method`, `docs/DATA_ACCURACY.md`) and link it when people ask "where do these ranges come from?".

## 5. Measure

- Search Console: impressions/clicks per topic page and query; which pages get AI-overview impressions.
- GA4 referrals (reddit.com, youtube.com, news.ycombinator.com, chatgpt.com, perplexity.ai).
- Revisit `docs/seo/keyword-map.md` monthly: build the next candidate pages for queries with impressions but no page.
